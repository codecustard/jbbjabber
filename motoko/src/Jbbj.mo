import Array "mo:core/Array";
import Char "mo:core/Char";
import Float "mo:core/Float";
import Int "mo:core/Int";
import List "mo:core/List";
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Int64 "mo:core/Int64";
import Nat32 "mo:core/Nat32";
import Nat64 "mo:core/Nat64";
import Nat8 "mo:core/Nat8";
import Order "mo:core/Order";
import Text "mo:core/Text";
import Blob "mo:core/Blob";
import VarArray "mo:core/VarArray";
import Ast "Ast";
import Check "Check";
import Lexer "Lexer";
import Numbers "Numbers";
import Parser "Parser";

/// JBBJabber: a tree-walking interpreter. Slow on purpose. The same language as js/jbbj.js,
/// with the same answers and errors.
module {
  public type Value = Ast.Value;
  type Env = Ast.Env;
  type File = Ast.File;
  type Line = Ast.Line;

  /// trail: the calls that led to an error, innermost first, and the line each is on.
  public type Outcome = { output : Text; error : ?Text; trail : [(Text, Text)]; steps : Nat };
  /// modules: what `fork "name"` can find, as (name, code).
  /// natives: extra builtins from wherever this runs. Modules only get them with `trust`.
  /// seed: for coinflip and random.
  public type Host = { modules : [(Text, Text)]; natives : [Ast.Native]; seed : Int };

  type Flow = { #next; #cashout : (Value, Line); #paperhands; #btfd; #fault };

  let maxSource = 1_000_000; // chars
  let maxText = 1_000_000; // chars in one string
  let maxKey = 1_000; // chars in a bag key
  let maxOutput = 200_000; // chars shilled per run
  let maxDepth = 1_500; // nested evals; keeps us off the Wasm stack limit
  let maxCalls = 2_000;
  let maxPacked = 16_777_216; // numbers in a packed list
  let maxInside = 200; // lists inside lists, for == and copy
  let maxNum : Int = 0x1_0000000000000000_0000000000000000_0000000000000000_0000000000000000; // 2^256
  let maxWhole = 9_007_199_254_740_991; // for a hinted `whole`

  /// Runs `src`. `input` is what the program gets from `input()`.
  /// `liquidity` caps the steps, so infinite loops end with an error.
  /// `broke` is polled now and then and stops the run when true: the canister
  /// uses it to bail out before the real instruction limit.
  /// Never traps on bad programs: errors come back in `error`.
  public func run(src : Text, input : Text, liquidity : Nat, broke : () -> Bool) : Outcome {
    runWith(src, input, liquidity, broke, { modules = []; natives = []; seed = 1 });
  };
  public func runWith(src : Text, input : Text, liquidity : Nat, broke : () -> Bool, host : Host) : Outcome {
    func no(e : Text) : Outcome { { output = ""; error = ?e; trail = []; steps = 0 } };
    if (src.size() > maxSource) return no "bad tokenomics: whitepaper too long";
    let ids = { var n = 0 };
    let toks = switch (Lexer.lex(src, "")) { case (#ok t) t; case (#err e) return no e };
    let prog = switch (Parser.parse(toks, ids)) { case (#ok p) p; case (#err e) return no e };
    exec(prog, input, liquidity, broke, host, ids);
  };

  func typeOf(v : Value) : Text {
    switch v {
      case (#num _ or #dec _) "num";
      case (#str _) "str";
      case (#bool _) "bool";
      case (#rekt) "rekt";
      case (#list _) "list";
      case (#bag _) "bag";
      case (#wholes _) "wholes";
      case (#decimals _) "decimals";
      case (#bytes _) "bytes";
      case (#coin c) c.kind.name;
      case (#fork _) "fork";
      case (#jb _ or #native _) "jb";
    };
  };
  func wanted(w : Ast.Want) : Text {
    switch w {
      case (#whole) "a whole number";
      case (#decimal) "a decimal";
      case (#num) "a num";
      case (#str) "a str";
      case (#bool) "bullish or bearish";
      case (#list) "a list";
      case (#bag) "a bag";
      case (#wholes) "a wholes list";
      case (#decimals) "a decimals list";
      case (#bytes) "a bytes list";
      case (#coin k) "a " # k.name;
    };
  };

  func exec(prog : [Ast.Stmt], input : Text, liquidity : Nat, broke : () -> Bool, host : Host, ids : { var n : Nat }) : Outcome {
    let out = List.empty<Text>();
    var outSize = 0;
    var steps = 0;
    var depth = 0;
    var ticks = 0;
    var error : ?(Text, Line) = null;
    var trail : [(Text, Line)] = [];
    let calls = List.empty<(Text, Line)>(); // the ones we're in, outermost first
    var drained = false; // out of liquidity: the one error degen can't catch
    var roll = Numbers.dice(host.seed);
    let natives = Map.empty<Text, Ast.Native>();
    let nowhere : Line = { n = 0; file = "" };

    // ---- faults: set `error`, return null, unwind ----

    func fail<T>(msg : Text, line : Line) : ?T {
      switch error {
        case null { error := ?(msg # Check.at line, line); trail := Array.reverse(List.toArray calls) };
        case _ {};
      };
      null;
    };
    func rug<T>(msg : Text, line : Line) : ?T { fail("rugged: " # msg, line) };
    func dry<T>(line : Line) : ?T { steps := liquidity; drained := true; fail("out of liquidity", line) };
    func charge(n : Nat, line : Line) : ?() {
      steps += n;
      ticks += 1 + n / 8; // so big jobs get checked on sooner
      if (ticks >= 64) {
        ticks := 0;
        if (broke()) return dry line;
      };
      if (steps > liquidity) dry line else ?();
    };

    // ---- values ----

    func id() : Nat { ids.n += 1; ids.n };
    func text(t : Text) : Value { #str(t, t.size()) };
    func newList(xs : List.List<Value>) : Value { #list { id = id(); xs } };

    // Bounded, so self-containing lists and huge structures can't hang it.
    func show(v : Value) : Text {
      var budget = 2_000;
      func go(v : Value, nested : Bool, d : Nat) : Text {
        if (budget == 0) return "...";
        budget -= 1;
        func several<T>(all : { next : () -> ?T }, open : Text, close : Text, one : T -> Text) : Text {
          if (d >= 8) return open # "..." # close;
          var s = open;
          var first = true;
          label each for (x in all) {
            if (not first) s #= ", ";
            first := false;
            s #= one x;
            if (budget == 0) break each;
          };
          s # close;
        };
        switch v {
          case (#num n) Int.toText n;
          case (#dec x) Numbers.toText x;
          case (#str(s, n)) {
            if (not nested) return s;
            if (n > budget) { budget := 0; return "\"...\"" };
            budget -= n;
            "\"" # s # "\"";
          };
          case (#bool b) if b "bullish" else "bearish";
          case (#rekt) "rekt";
          case (#jb f) "<jb " # f.def.name # ">";
          case (#native f) "<jb " # f.name # ">";
          case (#fork f) "<fork " # f.name # ">";
          case (#list { xs }) several<Value>(List.values xs, "[", "]", func x = go(x, true, d + 1));
          case (#wholes { a }) several<Int>(a.values(), "[", "]", func x = go(#num x, true, d + 1));
          case (#decimals { a }) several<Float>(a.values(), "[", "]", func x = go(#dec x, true, d + 1));
          case (#bytes { a }) several<Nat8>(a.values(), "[", "]", func x = go(#num(Nat8.toNat x), true, d + 1));
          case (#bag { m }) several<(Text, Value)>(Map.entries m, "{", "}", func((k, x)) = k # ": " # go(x, true, d + 1));
          case (#coin c) several<Nat>(c.v.keys(), c.kind.name # "{", "}", func i = c.kind.fields[i] # ": " # go(c.v[i], true, d + 1));
        };
      };
      go(v, false, 0);
    };

    func mkText(t : Text, n : Nat, line : Line) : ?Value {
      if (n > maxText) rug("string too long", line) else ?#str(t, n);
    };
    func mkNum(n : Int, line : Line) : ?Value {
      if (n > maxNum or n < -maxNum) rug("number too bullish", line) else ?#num n;
    };
    func mkDec(x : Float, line : Line) : ?Value {
      if (Numbers.isFinite x) ?#dec x else rug("number too bullish", line);
    };
    func asNum(v : Value, what : Text, line : Line) : ?Value {
      switch v {
        case (#num _ or #dec _) ?v;
        case _ rug(what # " needs a num, got " # typeOf v, line);
      };
    };
    func asDec(v : Value, what : Text, line : Line) : ?Float {
      switch v {
        case (#num n) ?Numbers.fromInt n;
        case (#dec x) ?x;
        case _ rug(what # " needs a num, got " # typeOf v, line);
      };
    };
    func asWhole(v : Value, what : Text, line : Line) : ?Int {
      switch v {
        case (#num n) ?n;
        case (#dec _) rug(what # " needs a whole number, got " # show v, line);
        case _ rug(what # " needs a num, got " # typeOf v, line);
      };
    };
    func asText(v : Value, what : Text, line : Line) : ?Text {
      switch v {
        case (#str(s, _)) ?s;
        case _ rug(what # " needs a str, got " # typeOf v, line);
      };
    };
    func asBool(v : Value, what : Text, line : Line) : ?Bool {
      switch v {
        case (#bool b) ?b;
        case _ rug(what # " needs bullish or bearish, got " # typeOf v, line);
      };
    };
    func asList(v : Value, what : Text, line : Line) : ?List.List<Value> {
      switch v {
        case (#list { xs }) ?xs;
        case _ rug(what # " needs a list, got " # typeOf v, line);
      };
    };
    func asBag(v : Value, what : Text, line : Line) : ?Map.Map<Text, Value> {
      switch v {
        case (#bag { m }) ?m;
        case _ rug(what # " needs a bag, got " # typeOf v, line);
      };
    };
    func asKey(v : Value, line : Line) : ?Text {
      switch v {
        case (#str(s, n)) if (n > maxKey) rug("bag key too long", line) else ?s;
        case _ rug("bag key needs a str, got " # typeOf v, line);
      };
    };
    func position(v : Value, size : Nat, line : Line) : ?Nat {
      do ? {
        let i = asWhole(v, "index", line)!;
        if (i < 0 or i >= size) {
          return rug("index " # Int.toText(i) # " but there's only " # Nat.toText(size), line);
        };
        Int.abs i;
      };
    };
    func field(kind : Ast.Kind, name : Text) : ?Nat {
      Array.indexOf(kind.fields, Text.equal, name);
    };
    func noField<T>(kind : Ast.Kind, k : Text, line : Line) : ?T {
      rug(kind.name # " has no '" # k # "'" # Check.suggest(k, kind.fields), line);
    };
    // Checks a value against a hint. A whole number becomes a decimal if that's what's
    // wanted. who says what needs it, like "f needs a to be".
    func fit(v : Value, want : ?Ast.Want, who : Text, line : Line) : ?Value {
      switch (want, v) {
        case (null, _) return ?v;
        case (?#decimal, #num n) return ?#dec(Numbers.fromInt n);
        case (?#decimal, #dec _) return ?v;
        case (?#whole, #num n) if (Int.abs n <= maxWhole) return ?v;
        case (?#num, #num _ or #dec _) return ?v;
        case (?#str, #str _) return ?v;
        case (?#bool, #bool _) return ?v;
        case (?#list, #list _) return ?v;
        case (?#bag, #bag _) return ?v;
        case (?#wholes, #wholes _) return ?v;
        case (?#decimals, #decimals _) return ?v;
        case (?#bytes, #bytes _) return ?v;
        case (?#coin k, #coin c) if (c.kind.id == k.id) return ?v;
        case _ {};
      };
      let ?w = want else return ?v;
      let got = switch (w, v) { case (#whole, #num _ or #dec _) show v; case _ typeOf v };
      rug(who # " " # wanted w # ", got " # got, line);
    };
    func within(v : Value, line : Line) : ?Value {
      switch v { case (#num n) if (Int.abs n > maxWhole) return rug("number too bullish for a whole", line); case _ {} };
      ?v;
    };

    // ---- operators ----

    func compare(a : Value, b : Value) : Order.Order {
      switch (a, b) {
        case (#num x, #num y) Int.compare(x, y);
        case (#dec x, #dec y) Float.compare(x, y);
        case (#num x, #dec y) Numbers.compare(x, y);
        case (#dec x, #num y) switch (Numbers.compare(y, x)) { case (#less) #greater; case (#greater) #less; case e e };
        case (#str(x, _), #str(y, _)) Text.compare(x, y);
        case _ #equal;
      };
    };
    // A whole number is as many bits as it needs, with a negative one's going on forever as
    // ones. Small ones fit in the 64 bits the machine has. Bigger ones get 320, a piece at a time.
    func bitwise(op : Ast.Op, x : Int, y : Int) : Int {
      let few : Int = 4_611_686_018_427_387_904;
      if (x < few and y < few and x > -few and y > -few) {
        let p = Int64.fromInt x;
        let q = Int64.fromInt y;
        return Int64.toInt(switch op { case (#band) p & q; case (#bor) p | q; case _ p ^ q });
      };
      let all : Nat = 2 ** 320;
      func bitsOf(n : Int) : Nat { if (n < 0) Int.abs(n + all) else Int.abs n };
      var p = bitsOf x;
      var q = bitsOf y;
      var n = 0;
      var place = 1;
      for (_ in Nat.range(0, 5)) {
        let c = Nat64.fromNat(p % 18_446_744_073_709_551_616);
        let d = Nat64.fromNat(q % 18_446_744_073_709_551_616);
        n += place * Nat64.toNat(switch op { case (#band) c & d; case (#bor) c | d; case _ c ^ d });
        p /= 18_446_744_073_709_551_616;
        q /= 18_446_744_073_709_551_616;
        place *= 18_446_744_073_709_551_616;
      };
      if (n >= all / 2) (n : Int) - all else n;
    };
    func isShift(op : Ast.Op) : Bool { op == #shl or op == #shr };
    // The same as binary when a hint says the answer stays a whole number that fits.
    func hinted(op : Ast.Op, a : Value, b : Value, line : Line) : ?Value {
      switch (op, a, b) {
        case (#shl, #num x, #num y) if (x != 0 and y > 53 and y <= 256) return rug("number too bullish for a whole", line);
        case _ {};
      };
      do ? { within(binary(op, a, b, line)!, line)! };
    };
    func arith(op : Ast.Op, a : Value, b : Value, line : Line) : ?Value {
      switch (op, a, b) {
        case (#band or #bor or #bxor or #shl or #shr, _, _) {
          for (v in [a, b].values()) switch v { case (#dec _) return rug("& | ^ ~ << and >> only work on whole numbers, got " # show v, line); case _ {} };
          let (#num x, #num y) = (a, b) else return null;
          if (isShift op and (y < 0 or y > 256)) return rug("can only shift by 0 to 256, got " # show b, line);
          return switch op {
            case (#shl) mkNum(x * 2 ** Int.abs y, line);
            case (#shr) { let by = 2 ** Int.abs y; ?#num(if (x < 0) -((-x - 1) / by) - 1 else x / by) };
            case _ mkNum(bitwise(op, x, y), line);
          };
        };
        case (#whole, #dec _, _) return rug("// only divides whole numbers, got " # show a # ". Use / for decimals", line);
        case (#whole, _, #dec _) return rug("// only divides whole numbers, got " # show b # ". Use / for decimals", line);
        case (#div or #whole or #mod, _, #num 0) return rug("divided by zero", line);
        case (#div or #mod, _, #dec y) if (y == 0.0) return rug("divided by zero", line);
        case (#add, #num x, #num y) return mkNum(x + y, line);
        case (#sub, #num x, #num y) return mkNum(x - y, line);
        case (#mul, #num x, #num y) return mkNum(x * y, line);
        case (#whole, #num x, #num y) return ?#num(x / y);
        case (#mod, #num x, #num y) return ?#num(x % y);
        case _ {};
      };
      do ? {
        let x = asDec(a, "", line)!;
        let y = asDec(b, "", line)!;
        mkDec(switch op { case (#add) x + y; case (#sub) x - y; case (#mul) x * y; case (#mod) x % y; case _ x / y }, line)!;
      };
    };
    func binary(op : Ast.Op, a : Value, b : Value, line : Line) : ?Value {
      func ordered() : ?Value {
        let c = compare(a, b);
        ?#bool(switch op { case (#lt) c == #less; case (#le) c != #greater; case (#gt) c == #greater; case _ c != #less });
      };
      switch (op, a, b) {
        case (#eq, _, _) do ? { #bool(equal(a, b, line, 0)!) };
        case (#ne, _, _) do ? { #bool(not equal(a, b, line, 0)!) };
        case (#lt or #le or #gt or #ge, #num _ or #dec _, #num _ or #dec _) ordered();
        case (#lt or #le or #gt or #ge, #str(_, n), #str _) do ? { charge(n / 8, line)!; ordered()! };
        case (#add or #sub or #mul or #div or #whole or #mod or #band or #bor or #bxor or #shl or #shr, #num _ or #dec _, #num _ or #dec _) arith(op, a, b, line);
        case (#add, #str(x, n), #str(y, m)) mkText(x # y, n + m, line);
        case (#add, #str(x, n), _) {
          let y = show b;
          do ? { charge(y.size() / 8, line)!; mkText(x # y, n + y.size(), line)! };
        };
        case (#add, _, #str(y, m)) {
          let x = show a;
          do ? { charge(x.size() / 8, line)!; mkText(x # y, x.size() + m, line)! };
        };
        case _ rug("can't do that with " # typeOf a # " and " # typeOf b, line);
      };
    };

    // What tells two lists, bags, coins or functions apart.
    func which(v : Value) : ?Nat {
      switch v { case (#list { id } or #bag { id } or #wholes { id } or #decimals { id } or #bytes { id } or #coin { id } or #jb { id }) ?id; case _ null };
    };
    func equal(a : Value, b : Value, line : Line, deep : Nat) : ?Bool {
      switch (a, b) {
        case (#num x, #num y) return ?(x == y);
        case (#num x, #dec y) return ?(Numbers.fromInt x == y);
        case (#dec x, #num y) return ?(x == Numbers.fromInt y);
        case (#dec x, #dec y) return ?(x == y);
        case (#str(x, n), #str(y, m)) return if (n != m) ?false else do ? { charge(n / 8, line)!; x == y };
        case (#bool x, #bool y) return ?(x == y);
        case (#rekt, #rekt) return ?true;
        case (#fork x, #fork y) return ?(x.name == y.name);
        case (#jb _ or #native _, #jb _ or #native _) return rug("can't compare a jb with ==, use same(a, b)", line);
        case _ if (typeOf a != typeOf b) return ?false;
      };
      // Lists, bags and minted things are equal if everything in them is.
      if (which a == which b) return ?true;
      if (deep >= maxInside) return rug("too many lists inside lists to compare", line);
      do ? {
        switch (a, b) {
          case (#list { xs }, #list { xs = ys }) {
            if (List.size xs != List.size ys) return ?false;
            charge(List.size xs, line)!;
            var i = 0;
            while (i < List.size xs) { if (not equal(List.at(xs, i), List.at(ys, i), line, deep + 1)!) return ?false; i += 1 };
            true;
          };
          case (#bag { m }, #bag { m = n }) {
            if (Map.size m != Map.size n) return ?false;
            charge(Map.size m, line)!;
            for ((k, x) in Map.entries m) switch (Map.get(n, Text.compare, k)) {
              case (?y) if (not equal(x, y, line, deep + 1)!) return ?false;
              case null return ?false;
            };
            true;
          };
          case (#coin c, #coin d) {
            if (c.kind.id != d.kind.id) return ?false;
            charge(c.v.size(), line)!;
            for (i in c.v.keys()) if (not equal(c.v[i], d.v[i], line, deep + 1)!) return ?false;
            true;
          };
          case (#wholes { a }, #wholes { a = b }) {
            if (a.size() != b.size()) return ?false;
            charge(a.size(), line)!;
            for (i in a.keys()) if (a[i] != b[i]) return ?false;
            true;
          };
          case (#decimals { a }, #decimals { a = b }) {
            if (a.size() != b.size()) return ?false;
            charge(a.size(), line)!;
            for (i in a.keys()) if (a[i] != b[i]) return ?false;
            true;
          };
          case (#bytes { a }, #bytes { a = b }) {
            if (a.size() != b.size()) return ?false;
            charge(a.size(), line)!;
            for (i in a.keys()) if (a[i] != b[i]) return ?false;
            true;
          };
          case _ false;
        };
      };
    };

    // ---- variables ----

    func findLocal(env : Env, name : Text) : Env {
      var e = env;
      loop {
        switch e {
          case null return null;
          case (?s) { if (s.name == name) return e; e := s.next };
        };
      };
    };
    func global(f : File, name : Text) : ?Ast.Global { Map.get(f.globals, Text.compare, name) };
    func isHost(name : Text) : Bool { for (n in host.natives.values()) if (n.name == name) return true; false };
    func lookup(env : Env, file : File, name : Text, line : Line) : ?Value {
      switch (findLocal(env, name)) { case (?s) return ?s.v; case null {} };
      switch (global(file, name)) { case (?g) return ?g.v; case null {} };
      for (m in List.values(file.direct)) if (Check.has(m.launched, name)) switch (global(m, name)) { case (?g) return ?g.v; case null {} };
      let hidden = Check.late name and (Check.has(file.own, name) or List.any<Ast.File>(file.direct, func m = Check.has(m.launched, name)));
      let ?n = if hidden null else Map.get(natives, Text.compare, name) else return rug("'" # name # "' was never real", line);
      switch (file.rights) {
        case (?r) if (isHost name and not Check.has(r, name)) return rug(file.name # " isn't trusted with " # name, line);
        case null {};
      };
      ?#native n;
    };
    func theirs<T>(name : Text, owner : Text, line : Line) : ?T { rug("'" # name # "' belongs to " # owner # ", so you can't rotate it", line) };
    // The variable that `rotate name` changes.
    func ownSlot(env : Env, file : File, name : Text, line : Line) : ?Ast.Global {
      switch (findLocal(env, name)) { case (?s) return ?s; case null {} };
      if (Map.containsKey(file.aliases, Text.compare, name)) return rug("'" # name # "' is a fork, so you can't rotate it", line);
      switch (global(file, name)) { case (?g) return ?g; case null {} };
      for (m in List.values(file.direct)) if (Check.has(m.launched, name) and Map.containsKey(m.globals, Text.compare, name)) return theirs(name, m.name, line);
      rug("can't rotate '" # name # "', you never went allin", line);
    };

    // ---- eval ----

    func eval(x : Ast.Expr, env : Env, file : File) : ?Value {
      let line = x.line;
      steps += 1;
      if (steps > liquidity) return dry line;
      switch (x.e) {
        case (#lit v) return ?v;
        case (#name n) return lookup(env, file, n, line);
        case _ {};
      };
      if (depth >= maxDepth) return fail("overleveraged: too much recursion", line);
      switch (charge(0, line)) { case null return null; case _ {} };
      depth += 1;
      let r = compound(x, env, file);
      depth -= 1;
      r;
    };

    func compound(x : Ast.Expr, env : Env, file : File) : ?Value {
      let line = x.line;
      do ? {
        switch (x.e) {
          case (#bin(op, a, b)) {
            let l = eval(a, env, file)!;
            let r = eval(b, env, file)!;
            switch (x.t) { case (#whole) hinted(op, l, r, line)!; case _ binary(op, l, r, line)! };
          };
          case (#call(f, args)) {
            let fv = eval(f, env, file)!;
            call(fv, evalAll(args, env, file)!, line)!;
          };
          case (#index(a, i)) {
            let av = eval(a, env, file)!;
            index(av, eval(i, env, file)!, line)!;
          };
          case (#and_(a, b)) {
            #bool(asBool(eval(a, env, file)!, "and", line)! and asBool(eval(b, env, file)!, "and", line)!);
          };
          case (#or_(a, b)) {
            #bool(asBool(eval(a, env, file)!, "or", line)! or asBool(eval(b, env, file)!, "or", line)!);
          };
          case (#not_ a) #bool(not asBool(eval(a, env, file)!, "not", line)!);
          case (#neg a) switch (asNum(eval(a, env, file)!, "minus", line)!) { case (#num n) #num(-n); case (#dec x) #dec(-x); case v v };
          case (#list xs) newList(List.fromArray(evalAll(xs, env, file)!));
          case (#bag kvs) {
            let m = Map.empty<Text, Value>();
            for ((k, v) in kvs.values()) {
              let key = asKey(eval(k, env, file)!, line)!;
              Map.add(m, Text.compare, key, eval(v, env, file)!);
            };
            #bag { id = id(); m };
          };
          case (#jb def) #jb { id = id(); def; env; file };
          case (#lit v) v;
          case (#name _) #rekt; // handled in eval
        };
      };
    };

    func evalAll(xs : [Ast.Expr], env : Env, file : File) : ?[Value] {
      let vs = List.empty<Value>();
      for (x in xs.values()) {
        switch (eval(x, env, file)) {
          case (?v) List.add(vs, v);
          case null return null;
        };
      };
      ?List.toArray(vs);
    };

    func index(a : Value, i : Value, line : Line) : ?Value {
      do ? {
        switch a {
          case (#list { xs }) List.at(xs, position(i, List.size xs, line)!);
          case (#wholes { a }) #num(a[position(i, a.size(), line)!]);
          case (#decimals { a }) #dec(a[position(i, a.size(), line)!]);
          case (#bytes { a }) #num(Nat8.toNat(a[position(i, a.size(), line)!]));
          case (#bag { m }) switch (Map.get(m, Text.compare, asKey(i, line)!)) { case (?v) v; case null #rekt };
          case (#coin c) { let k = asKey(i, line)!; switch (field(c.kind, k)) { case (?at) c.v[at]; case null noField<Value>(c.kind, k, line)! } };
          case (#fork m) {
            let k = asKey(i, line)!;
            if (not Check.has(m.launched, k)) return rug(m.name # " didn't launch '" # k # "'" # Check.suggest(k, List.toArray(m.launches)), line);
            switch (global(m, k)) { case (?g) g.v; case null rug<Value>(m.name # " hasn't launched '" # k # "' yet", line)! };
          };
          case (#str(s, n)) {
            // Text isn't random access: use chars() in loops.
            let at = position(i, n, line)!;
            charge(at / 8, line)!;
            var k = 0;
            for (c in s.chars()) {
              if (k == at) return ?#str(Char.toText c, 1);
              k += 1;
            };
            #rekt;
          };
          case _ switch i {
            case (#str(k, _)) rug<Value>("can't get '" # start(k, 40) # "' from a " # typeOf a, line)!;
            case _ rug<Value>("can't index a " # typeOf a, line)!;
          };
        };
      };
    };
    func start(s : Text, n : Nat) : Text {
      var r = "";
      var i = 0;
      for (c in s.chars()) { if (i >= n) return r; r #= Char.toText c; i += 1 };
      r;
    };

    func call(f : Value, args : [Value], line : Line) : ?Value {
      func arity(name : Text, least : Nat, most : Nat) : ?() {
        if (args.size() >= least and args.size() <= most) ?() else rug(
          name # " takes " # (if (least == most) "" else Nat.toText least # " to ") # Nat.toText most # " args, got " # Nat.toText(args.size()),
          line,
        );
      };
      switch f {
        case (#native n) do ? { arity(n.name, if (n.name == "min" or n.name == "max") 1 else n.arity, n.arity)!; n.run(args, line)! };
        case (#jb { def; env; file }) {
          switch (arity(def.name, def.least, def.params.size())) { case null return null; case _ {} };
          if (List.size calls >= maxCalls) return fail("overleveraged: too much recursion", line);
          List.add(calls, (def.name, line));
          let r = enter(def, env, file, args, line);
          ignore List.removeLast calls;
          r;
        };
        case _ rug("can't call a " # typeOf f, line);
      };
    };
    func enter(def : Ast.Def, start : Env, file : File, args : [Value], line : Line) : ?Value {
      do ? {
        var env = start;
        let vars = def.vars!;
        let made = List.empty<Value>();
        for (i in def.params.keys()) {
          let given = if (i < args.size()) args[i] else switch (def.defaults[i]) { case (?d) eval(d, env, file)!; case null #rekt };
          let hint = vars[i].hint;
          let v = fit(given, hint, def.name # " needs " # def.params[i] # " to be", line)!;
          env := ?{ name = def.params[i]; var v; hint; next = env };
          if (isSome(def.mint_)) List.add(made, v);
        };
        switch (def.mint_) {
          case (?kind) return ?#coin { id = id(); kind; v = List.toVarArray made };
          case null {};
        };
        func needs() : Text { def.name # " needs to cashout" };
        switch (block(def.body, env, file, false)) {
          case (#cashout(v, l)) fit(v, def.gives, needs(), l)!;
          case (#fault) null!;
          case (#next) fit(#rekt, def.gives, needs(), def.line)!;
          case (#paperhands or #btfd) rug<Value>("paperhands/btfd outside a loop", line)!;
        };
      };
    };
    func isSome(x : ?Any) : Bool { switch x { case null false; case _ true } };

    // ---- statements ----

    func declare(file : File, name : Text, v : Value, hint : ?Ast.Want) { Map.add(file.globals, Text.compare, name, { var v; hint }) };

    // Puts something in a list, bag or minted thing.
    func put(a : Value, i : Value, updated : Value -> ?Value, line : Line) : ?() {
      do ? {
        switch a {
          case (#list { xs }) {
            let at = position(i, List.size xs, line)!;
            List.put(xs, at, updated(List.at(xs, at))!);
          };
          case (#wholes { a }) {
            let at = position(i, a.size(), line)!;
            a[at] := asSmall(updated(#num(a[at]))!, line)!;
          };
          case (#decimals { a }) {
            let at = position(i, a.size(), line)!;
            a[at] := asDec(updated(#dec(a[at]))!, "a decimals list", line)!;
          };
          case (#bytes { a }) {
            let at = position(i, a.size(), line)!;
            a[at] := asByte(updated(#num(Nat8.toNat(a[at])))!, line)!;
          };
          case (#bag { m }) {
            let k = asKey(i, line)!;
            let old = switch (Map.get(m, Text.compare, k)) { case (?v) v; case null #rekt };
            Map.add(m, Text.compare, k, updated(old)!);
          };
          case (#coin c) {
            let k = asKey(i, line)!;
            let at = switch (field(c.kind, k)) { case (?at) at; case null noField<Nat>(c.kind, k, line)! };
            c.v[at] := fit(updated(c.v[at])!, c.kind.wants[at], c.kind.name # "." # k # " needs to be", line)!;
          };
          case (#fork m) theirs<()>(asKey(i, line)!, m.name, line)!;
          case _ rug("can't rotate inside a " # typeOf a, line)!;
        };
      };
    };
    func asByte(v : Value, line : Line) : ?Nat8 {
      do ? {
        let n = asWhole(v, "a bytes list", line)!;
        if (n < 0 or n > 255) return rug(Int.toText n # " doesn't fit in a bytes list", line);
        Nat8.fromNat(Int.abs n);
      };
    };
    func asSmall(v : Value, line : Line) : ?Int {
      do ? {
        let n = asWhole(v, "a wholes list", line)!;
        if (n < -2_147_483_648 or n > 2_147_483_647) return rug(Int.toText n # " doesn't fit in a wholes list", line);
        n;
      };
    };

    func block(stmts : [Ast.Stmt], start : Env, file : File, top : Bool) : Flow {
      if (depth >= maxDepth) {
        ignore fail<()>("overleveraged: too much recursion", if (stmts.size() > 0) stmts[0].line else nowhere);
        return #fault;
      };
      depth += 1;
      var env = start;

      func bind(name : Text, v : Value, hint : ?Ast.Want) {
        if top declare(file, name, v, hint) else env := ?{ name; var v; hint; next = env };
      };

      for (st in stmts.values()) {
        let line = st.line;
        let flow : ?Flow = do ? {
          charge(1, line)!;
          switch (st.s) {
            case (#expr e) { ignore eval(e, env, file)!; #next };
            case (#allin a) {
              let hint = switch (st.v) { case (?v) v.hint; case null null };
              bind(a.name, fit(eval(a.x, env, file)!, hint, a.name # " needs to be", line)!, hint);
              #next;
            };
            case (#rotate(name, op, e)) {
              let slot = ownSlot(env, file, name, line)!;
              let old = slot.v;
              let v = eval(e, env, file)!;
              let now = switch op {
                case null v;
                case (?o) { switch (st.t) { case (#whole) hinted(o, old, v, line)!; case _ binary(o, old, v, line)! } };
              };
              slot.v := fit(now, slot.hint, name # " needs to be", line)!;
              #next;
            };
            case (#rotateAt(a, i, op, e)) {
              let av = eval(a, env, file)!;
              let iv = eval(i, env, file)!;
              let rhs = eval(e, env, file)!;
              put(av, iv, func(old : Value) : ?Value = switch op { case null ?rhs; case (?o) binary(o, old, rhs, line) }, line)!;
              #next;
            };
            case (#ape(cond, yes, no)) {
              if (asBool(eval(cond, env, file)!, "ape", line)!) block(yes, env, file, false) else block(no, env, file, false);
            };
            case (#hodl(cond, body)) {
              label go : Flow {
                while (asBool(eval(cond, env, file)!, "hodl", line)!) {
                  switch (block(body, env, file, false)) {
                    case (#next or #btfd) {};
                    case (#paperhands) break go(#next);
                    case f break go f;
                  };
                };
                #next;
              };
            };
            case (#airdrop(name, e, body)) airdrop(name, eval(e, env, file)!, body, env, file, line)!;
            case (#degen(body, name, rescue)) {
              let level = depth;
              switch (block(body, env, file, false)) {
                case (#fault) {
                  if (drained) null! else {
                    let why = switch error { case (?(t, _)) t; case null "" };
                    error := null;
                    depth := level;
                    block(rescue, ?{ name; var v = text why; hint = null; next = env }, file, false);
                  };
                };
                case f f;
              };
            };
            case (#cashout null) #cashout(#rekt, line);
            case (#cashout(?e)) #cashout(eval(e, env, file)!, line);
            case (#shill e) {
              let t = show(eval(e, env, file)!);
              outSize += t.size() + 1;
              if (outSize > maxOutput) rug("shilled too much", line)!;
              List.add(out, t);
              #next;
            };
            case (#dyor(cond, msg)) {
              if (not asBool(eval(cond, env, file)!, "dyor", line)!) {
                let why = switch msg {
                  case null "";
                  case (?m) ": " # show(eval(m, env, file)!);
                };
                fail("dyor failed" # why, line)!;
              };
              #next;
            };
            case (#def def or #mint def) {
              // Bind first, then fill in, so the function can see itself.
              bind(def.name, #rekt, null);
              let f : Value = #jb { id = id(); def; env; file };
              if top declare(file, def.name, f, null) else switch env { case (?slot) slot.v := f; case null {} };
              #next;
            };
            case (#fork f) {
              let ?(_, m) = List.find<(Ast.Stmt, File)>(file.forks, func((_, m)) = m.name == f.name) else null!;
              if (not m.ran) {
                m.ran := true;
                if (List.size calls >= maxCalls) fail<()>("overleveraged: too much recursion", line)!;
                List.add(calls, ("fork " # m.name, line));
                let r = block(m.ast, null, m, true);
                ignore List.removeLast calls;
                switch r { case (#fault) null!; case _ {} };
              };
              switch (f.as_) { case (?a) bind(a, #fork m, null); case null {} };
              #next;
            };
            case (#paperhands) #paperhands;
            case (#btfd) #btfd;
          };
        };
        switch flow {
          case (?#next) {};
          case (?f) { depth -= 1; return f };
          case null { depth -= 1; return #fault };
        };
      };
      depth -= 1;
      #next;
    };

    func airdrop(name : Text, over : Value, body : [Ast.Stmt], env : Env, file : File, line : Line) : ?Flow {
      // Returns true to keep looping, false on paperhands.
      var last : Flow = #next;
      func give(v : Value) : Bool {
        switch (charge(1, line)) { case null { last := #fault; return false }; case _ {} };
        switch (block(body, ?{ name; var v; hint = null; next = env }, file, false)) {
          case (#next or #btfd) true;
          case (#paperhands) false;
          case f { last := f; false };
        };
      };
      switch over {
        case (#num n) {
          var i : Int = 0;
          while (i < n and give(#num i)) i += 1;
        };
        case (#dec _) return do ? { ignore asWhole(over, "airdrop", line)!; #next };
        case (#list { xs }) {
          var i = 0;
          while (i < List.size xs and give(List.at(xs, i))) i += 1;
        };
        case (#wholes { a }) { var i = 0; while (i < a.size() and give(#num(a[i]))) i += 1 };
        case (#bytes { a }) { var i = 0; while (i < a.size() and give(#num(Nat8.toNat(a[i])))) i += 1 };
        case (#decimals { a }) { var i = 0; while (i < a.size() and give(#dec(a[i]))) i += 1 };
        case (#bag { m }) {
          // Snapshot the keys, so the body may change the bag.
          switch (charge(Map.size m, line)) { case null return null; case _ {} };
          let ks = List.fromIter<Text>(Map.keys m);
          label go for (k in List.values ks) if (not give(text k)) break go;
        };
        case (#coin c) { label go for (k in c.kind.fields.values()) if (not give(text k)) break go };
        case (#str(s, _)) { label go for (c in s.chars()) if (not give(#str(Char.toText c, 1))) break go };
        case v return rug("can't airdrop to a " # typeOf v, line);
      };
      ?last;
    };

    // ---- builtins ----

    let builtins = List.empty<Text>(); // in the order they're made, for suggestions
    func native(name : Text, arity : Nat, run : ([Value], Line) -> ?Value) {
      if (not Map.containsKey(natives, Text.compare, name)) List.add(builtins, name);
      Map.add(natives, Text.compare, name, { name; arity; run });
    };
    let inputValue = text input;

    native("input", 0, func(_, _) = ?inputValue);
    native("cycles", 0, func(_, _) = ?#num steps);
    native("type", 1, func(a, _) = ?text(typeOf(a[0])));
    native("str", 1, func(a, l) = do ? {
      let s = show(a[0]);
      charge(s.size() / 8, l)!;
      text s;
    });
    native("num", 1, func(a, l) = do ? {
      switch (a[0]) {
        case (#num _ or #dec _) a[0];
        case v {
          let s = asText(v, "num", l)!;
          charge(s.size() / 8, l)!;
          switch (Numbers.fromText s) {
            case (?#num n) mkNum(n, l)!;
            case (?#dec x) mkDec(x, l)!;
            case (?#big) rug<Value>("number too bullish", l)!;
            case null #rekt;
          };
        };
      };
    });
    native("len", 1, func(a, l) = switch (a[0]) {
      case (#str(_, n)) ?#num n;
      case (#list { xs }) ?#num(List.size xs);
      case (#wholes { a }) ?#num(a.size());
      case (#bytes { a }) ?#num(a.size());
      case (#decimals { a }) ?#num(a.size());
      case (#bag { m }) ?#num(Map.size m);
      case v rug("len needs a str, list or bag, got " # typeOf v, l);
    });
    native("push", 2, func(a, l) = do ? {
      List.add(asList(a[0], "push", l)!, a[1]);
      a[0];
    });
    native("pop", 1, func(a, l) = do ? {
      switch (List.removeLast(asList(a[0], "pop", l)!)) {
        case (?v) v;
        case null #rekt;
      };
    });
    native("chars", 1, func(a, l) = do ? {
      let s = asText(a[0], "chars", l)!;
      charge(s.size(), l)!;
      let xs = List.empty<Value>();
      for (c in s.chars()) List.add(xs, #str(Char.toText c, 1));
      newList xs;
    });
    native("join", 2, func(a, l) = do ? {
      let xs = asList(a[0], "join", l)!;
      let sep = asText(a[1], "join", l)!;
      let gap = sep.size();
      charge(List.size xs, l)!;
      var s = "";
      var n = 0;
      var first = true;
      for (x in List.values xs) {
        if (not first) { s #= sep; n += gap };
        first := false;
        let t = show x;
        charge(t.size() / 8, l)!;
        s #= t;
        n += t.size();
        if (n > maxText) return rug("string too long", l);
      };
      #str(s, n);
    });
    func clamp(v : Int, n : Nat) : Nat { if (v < 0) 0 else if (v > n) n else Int.abs v };
    native("slice", 3, func(a, l) = do ? {
      let from = asWhole(a[1], "slice", l)!;
      let to = asWhole(a[2], "slice", l)!;
      func cut(n : Nat) : ?(Nat, Nat) {
        let lo = clamp(from, n);
        let hi = Nat.max(lo, clamp(to, n));
        do ? { charge(hi - lo, l)!; (lo, hi) };
      };
      switch (a[0]) {
        case (#list { xs }) {
          let (lo, hi) = cut(List.size xs)!;
          newList(List.tabulate<Value>(hi - lo, func i = List.at(xs, lo + i)));
        };
        case (#wholes { a }) { let (lo, hi) = cut(a.size())!; #wholes { id = id(); a = VarArray.tabulate<Int>(hi - lo, func i = a[lo + i]) } };
        case (#bytes { a }) { let (lo, hi) = cut(a.size())!; #bytes { id = id(); a = VarArray.tabulate<Nat8>(hi - lo, func i = a[lo + i]) } };
        case (#decimals { a }) { let (lo, hi) = cut(a.size())!; #decimals { id = id(); a = VarArray.tabulate<Float>(hi - lo, func i = a[lo + i]) } };
        case (#str(s, n)) {
          let lo = clamp(from, n);
          let hi = clamp(to, n);
          charge(hi, l)!;
          var i = 0;
          var r = "";
          label scan for (c in s.chars()) {
            if (i >= hi) break scan;
            if (i >= lo) r #= Char.toText c;
            i += 1;
          };
          #str(r, if (hi > lo) hi - lo else 0);
        };
        case v rug<Value>("slice needs a str or list, got " # typeOf v, l)!;
      };
    });
    native("upper", 1, func(a, l) = do ? {
      let s = asText(a[0], "upper", l)!;
      charge(s.size() / 8, l)!;
      text(Text.toUpper s);
    });
    native("lower", 1, func(a, l) = do ? {
      let s = asText(a[0], "lower", l)!;
      charge(s.size() / 8, l)!;
      text(Text.toLower s);
    });
    native("split", 2, func(a, l) = do ? {
      let s = asText(a[0], "split", l)!;
      let sep = asText(a[1], "split", l)!;
      if (sep == "") return rug("split needs a separator", l);
      charge(s.size() * (sep.size() + 1) / 2, l)!;
      let xs = List.empty<Value>();
      for (part in Text.split(s, #text sep)) List.add(xs, text part);
      if (List.isEmpty xs) List.add(xs, text ""); // splitting ""
      newList xs;
    });
    // Position of the first match, or rekt.
    native("find", 2, func(a, l) = do ? {
      switch (a[0]) {
        case (#list { xs }) {
          charge(List.size xs, l)!;
          var i = 0;
          while (i < List.size xs) {
            let x = List.at(xs, i);
            if (typeOf x == typeOf(a[1]) and equal(x, a[1], l, 0)!) return ?#num i;
            i += 1;
          };
          return ?#rekt;
        };
        case _ {};
      };
      let s = asText(a[0], "find", l)!;
      let sub = asText(a[1], "find", l)!;
      if (sub == "") return ?#num 0;
      charge(s.size() * (sub.size() + 1) / 2, l)!;
      switch (Text.split(s, #text sub).next()) {
        case (?before) {
          let n = before.size();
          if (n == s.size()) #rekt else #num n;
        };
        case null #rekt;
      };
    });
    native("ord", 1, func(a, l) = do ? {
      switch (asText(a[0], "ord", l)!.chars().next()) {
        case (?c) #num(Nat32.toNat(Char.toNat32 c));
        case null #rekt;
      };
    });
    native("chr", 1, func(a, l) = do ? {
      let n = asWhole(a[0], "chr", l)!;
      if (n < 0 or n > 0x10FFFF or (n >= 0xD800 and n <= 0xDFFF)) {
        return rug("no such character", l);
      };
      #str(Char.toText(Nat32.toChar(Nat.toNat32(Int.abs n))), 1);
    });
    native("bag", 0, func(_, _) = ?#bag { id = id(); m = Map.empty<Text, Value>() });
    native("has", 2, func(a, l) = do ? {
      switch (a[0]) {
        case (#coin c) #bool(isSome(field(c.kind, asKey(a[1], l)!)));
        case v { let m = asBag(v, "has", l)!; #bool(Map.containsKey(m, Text.compare, asKey(a[1], l)!)) };
      };
    });
    // The very same list, bag, coin or function. For anything else it's ==.
    native("same", 2, func(a, l) = switch (which(a[0]), which(a[1]), a[0], a[1]) {
      case (?x, ?y, _, _) ?#bool(x == y);
      case (null, null, #native x, #native y) ?#bool(x.name == y.name);
      case (null, null, x, y) if (typeOf x == typeOf y) do ? { #bool(equal(x, y, l, 0)!) } else ?#bool false;
      case _ ?#bool false;
    });
    native("dump", 2, func(a, l) = do ? {
      let m = asBag(a[0], "dump", l)!;
      Map.remove(m, Text.compare, asKey(a[1], l)!);
      a[0];
    });
    native("keys", 1, func(a, l) = do ? {
      switch (a[0]) {
        case (#coin c) newList(List.fromArray(Array.map<Text, Value>(c.kind.fields, text)));
        case v {
          let m = asBag(v, "keys", l)!;
          charge(Map.size m, l)!;
          newList(List.map<Text, Value>(List.fromIter<Text>(Map.keys m), text));
        };
      };
    });

    // New lists in order, smallest first. Equal ones stay as they were.
    func log2(n : Nat) : Nat { var k = 0; while (2 ** k < n) k += 1; k };
    func ordered(xs : [Value], keys : [Value], name : Text, l : Line) : ?Value {
      let t = if (keys.size() == 0) "num" else typeOf(keys[0]);
      if (t != "num" and t != "str") return rug(name # " needs nums or strs, got " # t, l);
      for (k in keys.values()) if (typeOf k != t) return rug(name # " can't mix " # t # " and " # typeOf k, l);
      do ? {
        charge(xs.size() * log2(xs.size() + 1), l)!;
        if (t == "str") {
          var n = 0;
          for (k in keys.values()) switch k { case (#str(_, m)) n += m; case _ {} };
          charge(n / 8, l)!;
        };
        let order = Array.sort<Nat>(Array.tabulate<Nat>(keys.size(), func i = i), func(i, j) = switch (compare(keys[i], keys[j])) { case (#equal) Nat.compare(i, j); case c c });
        newList(List.fromArray(Array.map<Nat, Value>(order, func i = xs[i])));
      };
    };
    native("sort", 1, func(a, l) = do ? {
      switch (a[0]) {
        case (#wholes { a }) { charge(a.size() * log2(a.size() + 1), l)!; #wholes { id = id(); a = VarArray.sort(a, Int.compare) } };
        case (#bytes { a }) { charge(a.size() * log2(a.size() + 1), l)!; #bytes { id = id(); a = VarArray.sort(a, Nat8.compare) } };
        case (#decimals { a }) { charge(a.size() * log2(a.size() + 1), l)!; #decimals { id = id(); a = VarArray.sort(a, Float.compare) } };
        case v { let xs = List.toArray(asList(v, "sort", l)!); ordered(xs, xs, "sort", l)! };
      };
    });
    func isJb(v : Value) : Bool { switch v { case (#jb _ or #native _) true; case _ false } };
    native("sort_by", 2, func(a, l) = do ? {
      let xs = List.toArray(asList(a[0], "sort_by", l)!);
      if (not isJb(a[1])) return rug("sort_by needs a jb, got " # typeOf(a[1]), l);
      let keys = List.empty<Value>();
      for (x in xs.values()) List.add(keys, call(a[1], [x], l)!);
      ordered(xs, List.toArray keys, "sort_by", l)!;
    });
    // New lists: every item put through f, or only the ones f says bullish to.
    func each(name : Text, use : (List.List<Value>, Value, Value, Line) -> ?()) {
      native(name, 2, func(a, l) = do ? {
        let xs : [Value] = switch (a[0]) {
          case (#wholes { a }) Array.tabulate<Value>(a.size(), func i = #num(a[i]));
          case (#bytes { a }) Array.tabulate<Value>(a.size(), func i = #num(Nat8.toNat(a[i])));
          case (#decimals { a }) Array.tabulate<Value>(a.size(), func i = #dec(a[i]));
          case v List.toArray(asList(v, name, l)!);
        };
        if (not isJb(a[1])) return rug(name # " needs a jb, got " # typeOf(a[1]), l);
        charge(xs.size(), l)!;
        let made = List.empty<Value>();
        for (x in xs.values()) use(made, x, call(a[1], [x], l)!, l)!;
        newList made;
      });
    };
    each("map", func(made, _, r, _) { List.add(made, r); ?() });
    each("filter", func(made, x, r, l) = do ? { if (asBool(r, "filter", l)!) List.add(made, x) });
    native("reverse", 1, func(a, l) = do ? {
      func back(n : Nat, i : Nat) : Nat { n - 1 - i };
      switch (a[0]) {
        case (#wholes { a }) { let n = a.size(); charge(n, l)!; #wholes { id = id(); a = VarArray.tabulate<Int>(n, func i = a[back(n, i)]) } };
        case (#bytes { a }) { let n = a.size(); charge(n, l)!; #bytes { id = id(); a = VarArray.tabulate<Nat8>(n, func i = a[back(n, i)]) } };
        case (#decimals { a }) { let n = a.size(); charge(n, l)!; #decimals { id = id(); a = VarArray.tabulate<Float>(n, func i = a[back(n, i)]) } };
        case v {
          let xs = asList(v, "reverse", l)!;
          let n = List.size xs;
          charge(n, l)!;
          newList(List.tabulate<Value>(n, func i = List.at(xs, back(n, i))));
        };
      };
    });
    // Copies everything inside too. What was shared, or went in a circle, still does.
    native("copy", 1, func(a, l) {
      let done = Map.empty<Nat, Value>();
      func go(x : Value, deep : Nat) : ?Value {
        let key = switch (x, which x) { case (#jb _, _) return ?x; case (_, null) return ?x; case (_, ?k) k };
        switch (Map.get(done, Nat.compare, key)) { case (?made) return ?made; case null {} };
        if (deep >= maxInside) return rug("too many lists inside lists to copy", l);
        func keep(v : Value) : Value { Map.add(done, Nat.compare, key, v); v };
        do ? {
          switch x {
            case (#list { xs }) {
              charge(List.size xs, l)!;
              let to = List.empty<Value>();
              let made = keep(newList to);
              for (y in List.values xs) List.add(to, go(y, deep + 1)!);
              made;
            };
            case (#bag { m }) {
              charge(Map.size m, l)!;
              let to = Map.empty<Text, Value>();
              let made = keep(#bag { id = id(); m = to });
              for ((k, y) in Map.entries m) Map.add(to, Text.compare, k, go(y, deep + 1)!);
              made;
            };
            case (#coin c) {
              charge(c.v.size(), l)!;
              let to = VarArray.repeat<Value>(#rekt, c.v.size());
              let made = keep(#coin { id = id(); kind = c.kind; v = to });
              for (i in c.v.keys()) to[i] := go(c.v[i], deep + 1)!;
              made;
            };
            case (#wholes { a }) { charge(a.size(), l)!; keep(#wholes { id = id(); a = VarArray.clone a }) };
            case (#bytes { a }) { charge(a.size(), l)!; keep(#bytes { id = id(); a = VarArray.clone a }) };
            case (#decimals { a }) { charge(a.size(), l)!; keep(#decimals { id = id(); a = VarArray.clone a }) };
            case _ x;
          };
        };
      };
      go(a[0], 0);
    });
    // Text with a set number of digits after the point: fixed(3.14159, 2) is "3.14".
    native("fixed", 2, func(a, l) = do ? {
      let v = asNum(a[0], "fixed", l)!;
      let places = asWhole(a[1], "fixed", l)!;
      if (places < 0 or places > 20) return rug("fixed needs 0 to 20 places", l);
      let n = Int.abs places;
      text(switch v {
        case (#dec x) Numbers.fixed(x, n);
        case (#num x) { var s = Int.toText x; if (n > 0) s #= "."; for (_ in Nat.range(0, n)) s #= "0"; s };
        case _ "";
      });
    });

    func math(name : Text, f : Float -> ?Float) {
      native(name, 1, func(a, l) = do ? {
        switch (f(asDec(a[0], name, l)!)) { case (?x) mkDec(x, l)!; case null rug<Value>("no " # name # " for " # show(a[0]), l)! };
      });
    };
    math("sin", func x = ?Numbers.sin x);
    math("cos", func x = ?Numbers.cos x);
    math("sqrt", func x = if (x < 0.0) null else ?Float.sqrt x);
    math("exp", func x = ?Numbers.exp x);
    math("log", Numbers.log);
    native("atan2", 2, func(a, l) = do ? { let y = asDec(a[0], "atan2", l)!; mkDec(Numbers.atan2(y, asDec(a[1], "atan2", l)!), l)! });
    func whole(name : Text, f : Float -> Int) {
      native(name, 1, func(a, l) = do ? { switch (asNum(a[0], name, l)!) { case (#dec x) #num(f x); case v v } });
    };
    whole("floor", func x = Numbers.toInt(Float.floor x));
    whole("round", Numbers.round);
    native("abs", 1, func(a, l) = do ? { switch (asNum(a[0], "abs", l)!) { case (#num n) #num(Int.abs n); case (#dec x) #dec(Float.abs x); case v v } });
    // Everything in a list, packed or not.
    func numbers(name : Text, v : Value, l : Line) : ?[Value] {
      do ? {
        switch v {
          case (#list { xs }) { charge(List.size xs, l)!; List.toArray xs };
          case (#wholes { a }) { charge(a.size(), l)!; Array.tabulate<Value>(a.size(), func i = #num(a[i])) };
          case (#bytes { a }) { charge(a.size(), l)!; Array.tabulate<Value>(a.size(), func i = #num(Nat8.toNat(a[i]))) };
          case (#decimals { a }) { charge(a.size(), l)!; Array.tabulate<Value>(a.size(), func i = #dec(a[i])) };
          case _ rug<[Value]>(name # " needs a list, got " # typeOf v, l)!;
        };
      };
    };
    // -0.0 is below 0.0 here, though they count as equal.
    func pick(name : Text, other : Order.Order, both : (Float, Float) -> Float) {
      func two(p : Value, q : Value, l : Line) : ?Value {
        do ? {
          let x = asNum(p, name, l)!;
          let y = asNum(q, name, l)!;
          if (compare(x, y) == other) y else switch (x, y) { case (#dec p, #dec q) #dec(both(p, q)); case _ x };
        };
      };
      native(name, 2, func(a, l) = do ? {
        if (a.size() == 2) return two(a[0], a[1], l);
        let xs = numbers(name, a[0], l)!;
        if (xs.size() == 0) return rug(name # " needs something in the list", l);
        var best = asNum(xs[0], name, l)!;
        for (i in xs.keys()) if (i > 0) best := two(best, xs[i], l)!;
        best;
      });
    };
    pick("min", #greater, Float.min);
    pick("max", #less, Float.max);
    native("sum", 1, func(a, l) = do ? {
      let xs = numbers("sum", a[0], l)!;
      var total : Value = switch (a[0]) { case (#decimals _) #dec 0.0; case _ #num 0 };
      for (x in xs.values()) total := binary(#add, total, asNum(x, "sum", l)!, l)!;
      total;
    });
    native("all", 1, func(a, l) = do ? { for (x in numbers("all", a[0], l)!.values()) if (not asBool(x, "all", l)!) return ?#bool false; #bool true });
    native("any", 1, func(a, l) = do ? { for (x in numbers("any", a[0], l)!.values()) if (asBool(x, "any", l)!) return ?#bool true; #bool false });

    // Packed lists: a fixed length, numbers only. From a length, or from a list.
    func packed(name : Text, zeros : Nat -> Value, from : [Value] -> ?(Value)) {
      native(name, 1, func(a, l) = do ? {
        switch (a[0]) {
          case (#num _ or #dec _) {
            let n = asWhole(a[0], name, l)!;
            if (n < 0 or n > maxPacked) return rug(name # " needs a length from 0 to 16777216", l);
            charge(Int.abs n / 8, l)!;
            zeros(Int.abs n);
          };
          case (#list { xs }) { charge(List.size xs, l)!; packLine := l; from(List.toArray xs)! };
          case (#wholes { a }) { charge(a.size(), l)!; packLine := l; from(Array.tabulate<Value>(a.size(), func i = #num(a[i])))! };
          case (#bytes { a }) { charge(a.size(), l)!; packLine := l; from(Array.tabulate<Value>(a.size(), func i = #num(Nat8.toNat(a[i]))))! };
          case (#decimals { a }) { charge(a.size(), l)!; packLine := l; from(Array.tabulate<Value>(a.size(), func i = #dec(a[i])))! };
          case (#str(s, _)) if (name == "bytes") {
            // text, as UTF-8
            let all = Blob.toArray(Text.encodeUtf8 s);
            charge(all.size(), l)!;
            #bytes { id = id(); a = VarArray.tabulate<Nat8>(all.size(), func i = all[i]) };
          } else rug<Value>(name # " needs a length or a list, got str", l)!;
          case v rug<Value>(name # " needs a length" # (if (name == "bytes") ", a list or a str" else " or a list") # ", got " # typeOf v, l)!;
        };
      });
    };
    var packLine = nowhere;
    packed(
      "wholes",
      func n = #wholes { id = id(); a = VarArray.repeat<Int>(0, n) },
      func(xs) = do ? { let a = VarArray.repeat<Int>(0, xs.size()); for (i in xs.keys()) a[i] := asSmall(xs[i], packLine)!; #wholes { id = id(); a } },
    );
    packed(
      "decimals",
      func n = #decimals { id = id(); a = VarArray.repeat<Float>(0.0, n) },
      func(xs) = do ? { let a = VarArray.repeat<Float>(0.0, xs.size()); for (i in xs.keys()) a[i] := asDec(xs[i], "a decimals list", packLine)!; #decimals { id = id(); a } },
    );

    packed(
      "bytes",
      func n = #bytes { id = id(); a = VarArray.repeat<Nat8>(0, n) },
      func(xs) = do ? { let a = VarArray.repeat<Nat8>(0, xs.size()); for (i in xs.keys()) a[i] := asByte(xs[i], packLine)!; #bytes { id = id(); a } },
    );

    // A whole number from lo to hi, both included.
    native("coinflip", 2, func(a, l) = do ? {
      let lo = asWhole(a[0], "coinflip", l)!;
      let hi = asWhole(a[1], "coinflip", l)!;
      if (lo > hi) return rug("coinflip needs the small number first", l);
      if (Int.abs lo > maxWhole or Int.abs hi > maxWhole or hi - lo >= maxWhole) return rug("coinflip can't go that far", l);
      #num(lo + roll(Int.abs(hi - lo) + 1));
    });
    // A decimal from lo up to, but not including, hi.
    native("random", 2, func(a, l) = do ? {
      let lo = asDec(a[0], "random", l)!;
      let hi = asDec(a[1], "random", l)!;
      if (lo > hi) return rug("random needs the small number first", l);
      mkDec(lo + (hi - lo) * (Nat.toFloat(roll(maxWhole + 1)) / 9_007_199_254_740_992.0), l)!;
    });
    // From here on, coinflip and random give the same numbers for the same seed.
    native("seed", 1, func(a, l) = do ? { roll := Numbers.dice(asWhole(a[0], "seed", l)!); #rekt });
    // A color is a whole number, 0xRRGGBB. These use 0.0 to 1.0 for each part.
    native("rgb", 3, func(a, l) = do ? {
      var n : Int = 0;
      for (p in a.values()) n := n * 256 + Numbers.round(Float.max(0.0, Float.min(asDec(p, "rgb", l)!, 1.0)) * 255.0);
      #num n;
    });
    for ((name, by) in [("red", 65_536.0), ("green", 256.0), ("blue", 1.0)].values()) {
      native(name, 1, func(a, l) = do ? { #dec(Float.floor(Numbers.fromInt(asWhole(a[0], name, l)!) / by) % 256.0 / 255.0) });
    };
    for (n in host.natives.values()) { if (not Map.containsKey(natives, Text.compare, n.name)) List.add(builtins, n.name); Map.add(natives, Text.compare, n.name, n) };

    // ---- go ----

    let hosts = Array.map<Ast.Native, Text>(host.natives, func n = n.name);
    let arities = func(n : Text) : ?Nat = switch (Map.get(natives, Text.compare, n)) { case (?n) ?n.arity; case null null };
    let main = switch (Check.check(prog, host.modules, hosts, arities, List.toArray builtins, ids)) {
      case (#ok f) f;
      case (#err e) return { output = ""; error = ?e; trail = []; steps = 0 };
    };
    switch (block(prog, null, main, true)) {
      case (#paperhands or #btfd) error := ?("rugged: paperhands/btfd outside a loop", nowhere);
      case (#cashout(#rekt, _)) {};
      case (#cashout(v, _)) List.add(out, "sold at " # show v # ". then it pumped.");
      case _ {};
    };
    // An error inside a module also names the line of yours that led to it.
    let said = switch error {
      case null null;
      case (?(msg, line)) {
        let yours = if (line.file == "") null else Array.find<(Text, Line)>(trail, func((_, l)) = l.file == "");
        switch yours { case (?(_, l)) ?((switch (Text.stripEnd(msg, #text ")")) { case (?m) m; case null msg }) # ", from your line " # Nat.toText(l.n) # ")"); case null ?msg };
      };
    };
    {
      output = Text.join(List.values out, "\n");
      error = said;
      trail = switch said { case null []; case _ Array.map<(Text, Line), (Text, Text)>(trail, func((n, l)) = (n, Check.place l)) };
      steps;
    };
  };
};
