import Char "mo:core/Char";
import Int "mo:core/Int";
import List "mo:core/List";
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Nat32 "mo:core/Nat32";
import Text "mo:core/Text";
import Ast "Ast";
import Lexer "Lexer";
import Parser "Parser";

/// jbbj: a tree-walking interpreter. Slow on purpose.
module {
  type Value = Ast.Value;
  type Env = Ast.Env;

  public type Outcome = { output : Text; error : ?Text; steps : Nat };

  type Flow = { #next; #cashout : Value; #paperhands; #btfd; #fault };

  let maxSource = 100_000; // chars
  let maxText = 1_000_000; // chars in one string
  let maxKey = 1_000; // chars in a bag key
  let maxOutput = 200_000; // chars shilled per run
  let maxDepth = 1_500; // nested evals; keeps us off the Wasm stack limit
  let maxNum : Int = 0x1_0000000000000000_0000000000000000_0000000000000000_0000000000000000; // 2^256

  /// Runs `src`. `input` is what the program gets from `input()`.
  /// `liquidity` caps the steps, so infinite loops end with an error.
  /// `broke` is polled now and then and stops the run when true: the canister
  /// uses it to bail out before the real instruction limit.
  /// Never traps on bad programs: errors come back in `error`.
  public func run(src : Text, input : Text, liquidity : Nat, broke : () -> Bool) : Outcome {
    if (src.size() > maxSource) {
      return { output = ""; error = ?"bad tokenomics: whitepaper too long"; steps = 0 };
    };
    let toks = switch (Lexer.lex src) {
      case (#ok t) t;
      case (#err e) return { output = ""; error = ?e; steps = 0 };
    };
    let prog = switch (Parser.parse toks) {
      case (#ok p) p;
      case (#err e) return { output = ""; error = ?e; steps = 0 };
    };
    exec(prog, input, liquidity, broke);
  };

  func typeOf(v : Value) : Text {
    switch v {
      case (#num _) "num";
      case (#str _) "str";
      case (#bool _) "bool";
      case (#rekt) "rekt";
      case (#list _) "list";
      case (#bag _) "bag";
      case (#jb _ or #native _) "jb";
    };
  };

  func exec(prog : [Ast.Stmt], input : Text, liquidity : Nat, broke : () -> Bool) : Outcome {
    let out = List.empty<Text>();
    var outSize = 0;
    var steps = 0;
    var depth = 0;
    var ticks = 0;
    var error : ?Text = null;
    var drained = false; // out of liquidity: the one error degen can't catch
    let globals = Map.empty<Text, { var v : Value }>();
    let natives = Map.empty<Text, Value>();

    // ---- faults: set `error`, return null, unwind ----

    func fail<T>(msg : Text, line : Nat) : ?T {
      if (error == null) error := ?(msg # " (line " # Nat.toText(line) # ")");
      null;
    };
    func rug<T>(msg : Text, line : Nat) : ?T { fail("rugged: " # msg, line) };
    func charge(n : Nat, line : Nat) : ?() {
      steps += n;
      ticks += 1;
      if (ticks >= 64) {
        ticks := 0;
        if (broke()) { drained := true; return fail("out of liquidity", line) };
      };
      if (steps > liquidity) {
        steps := liquidity;
        drained := true;
        fail("out of liquidity", line);
      } else ?();
    };

    // ---- values ----

    func text(t : Text) : Value { #str(t, t.size()) };

    // Bounded, so self-containing lists and huge structures can't hang it.
    func show(v : Value) : Text {
      var budget = 2_000;
      func go(v : Value, nested : Bool, d : Nat) : Text {
        if (budget == 0) return "...";
        budget -= 1;
        switch v {
          case (#num n) Int.toText n;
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
          case (#list xs) {
            if (d >= 8) return "[...]";
            var s = "[";
            var first = true;
            label each for (x in List.values(xs)) {
              if (not first) s #= ", ";
              first := false;
              s #= go(x, true, d + 1);
              if (budget == 0) break each;
            };
            s # "]";
          };
          case (#bag m) {
            if (d >= 8) return "{...}";
            var s = "{";
            var first = true;
            label each for ((k, x) in Map.entries(m)) {
              if (not first) s #= ", ";
              first := false;
              s #= k # ": " # go(x, true, d + 1);
              if (budget == 0) break each;
            };
            s # "}";
          };
        };
      };
      go(v, false, 0);
    };

    func mkText(t : Text, n : Nat, line : Nat) : ?Value {
      if (n > maxText) rug("string too long", line) else ?#str(t, n);
    };
    func mkNum(n : Int, line : Nat) : ?Value {
      if (n > maxNum or n < -maxNum) rug("number too bullish", line) else ?#num n;
    };
    func asNum(v : Value, what : Text, line : Nat) : ?Int {
      switch v {
        case (#num n) ?n;
        case _ rug(what # " needs a num, got " # typeOf v, line);
      };
    };
    func asText(v : Value, what : Text, line : Nat) : ?Text {
      switch v {
        case (#str(s, _)) ?s;
        case _ rug(what # " needs a str, got " # typeOf v, line);
      };
    };
    func asBool(v : Value, what : Text, line : Nat) : ?Bool {
      switch v {
        case (#bool b) ?b;
        case _ rug(what # " needs bullish or bearish, got " # typeOf v, line);
      };
    };
    func asList(v : Value, what : Text, line : Nat) : ?List.List<Value> {
      switch v {
        case (#list xs) ?xs;
        case _ rug(what # " needs a list, got " # typeOf v, line);
      };
    };
    func asBag(v : Value, what : Text, line : Nat) : ?Map.Map<Text, Value> {
      switch v {
        case (#bag m) ?m;
        case _ rug(what # " needs a bag, got " # typeOf v, line);
      };
    };
    func asKey(v : Value, line : Nat) : ?Text {
      switch v {
        case (#str(s, n)) if (n > maxKey) rug("bag key too long", line) else ?s;
        case _ rug("bag key needs a str, got " # typeOf v, line);
      };
    };
    func position(v : Value, size : Nat, line : Nat) : ?Nat {
      do ? {
        let i = asNum(v, "index", line)!;
        if (i < 0 or i >= size) {
          return rug("index " # Int.toText(i) # " but there's only " # Nat.toText(size), line);
        };
        Int.abs i;
      };
    };

    // ---- operators ----

    func binary(op : Ast.Op, a : Value, b : Value, line : Nat) : ?Value {
      switch (op, a, b) {
        case (#add, #num x, #num y) mkNum(x + y, line);
        case (#sub, #num x, #num y) mkNum(x - y, line);
        case (#mul, #num x, #num y) mkNum(x * y, line);
        case (#div, #num x, #num y) {
          if (y == 0) rug("divided by zero", line) else ?#num(x / y);
        };
        case (#mod, #num x, #num y) {
          if (y == 0) rug("divided by zero", line) else ?#num(x % y);
        };
        case (#lt, #num x, #num y) ?#bool(x < y);
        case (#le, #num x, #num y) ?#bool(x <= y);
        case (#gt, #num x, #num y) ?#bool(x > y);
        case (#ge, #num x, #num y) ?#bool(x >= y);
        case (#lt, #str(x, n), #str(y, _)) do ? { charge(n / 8, line)!; #bool(x < y) };
        case (#le, #str(x, n), #str(y, _)) do ? { charge(n / 8, line)!; #bool(x <= y) };
        case (#gt, #str(x, n), #str(y, _)) do ? { charge(n / 8, line)!; #bool(x > y) };
        case (#ge, #str(x, n), #str(y, _)) do ? { charge(n / 8, line)!; #bool(x >= y) };
        case (#add, #str(x, n), #str(y, m)) mkText(x # y, n + m, line);
        case (#add, #str(x, n), _) {
          let y = show b;
          do ? {
            charge(y.size() / 8, line)!;
            mkText(x # y, n + y.size(), line)!;
          };
        };
        case (#add, _, #str(y, m)) {
          let x = show a;
          do ? {
            charge(x.size() / 8, line)!;
            mkText(x # y, x.size() + m, line)!;
          };
        };
        case (#eq, _, _) do ? { #bool(equal(a, b, line)!) };
        case (#ne, _, _) do ? { #bool(not equal(a, b, line)!) };
        case _ rug("can't do that with " # typeOf a # " and " # typeOf b, line);
      };
    };

    func equal(a : Value, b : Value, line : Nat) : ?Bool {
      switch (a, b) {
        case (#num x, #num y) ?(x == y);
        case (#str(x, n), #str(y, m)) {
          if (n != m) ?false else do ? { charge(n / 8, line)!; x == y };
        };
        case (#bool x, #bool y) ?(x == y);
        case (#rekt, #rekt) ?true;
        case ((#list _, #list _) or (#bag _, #bag _) or (#jb _ or #native _, #jb _ or #native _)) {
          rug("can't compare a " # typeOf a # " with ==", line);
        };
        case _ ?false;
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

    // ---- eval ----

    func eval(x : Ast.Expr, env : Env) : ?Value {
      let line = x.line;
      steps += 1;
      if (steps > liquidity) {
        steps := liquidity;
        drained := true;
        return fail("out of liquidity", line);
      };
      switch (x.e) {
        case (#lit v) return ?v;
        case (#name n) {
          switch (findLocal(env, n)) {
            case (?s) return ?s.v;
            case null {};
          };
          switch (Map.get(globals, Text.compare, n)) {
            case (?s) return ?s.v;
            case null {};
          };
          switch (Map.get(natives, Text.compare, n)) {
            case (?v) return ?v;
            case null return rug("'" # n # "' was never real", line);
          };
        };
        case _ {};
      };
      if (depth >= maxDepth) return fail("overleveraged: too much recursion", line);
      if (charge(0, line) == null) return null;
      depth += 1;
      let r = compound(x, env);
      depth -= 1;
      r;
    };

    func compound(x : Ast.Expr, env : Env) : ?Value {
      let line = x.line;
      do ? {
        switch (x.e) {
          case (#bin(op, a, b)) {
            let l = eval(a, env)!;
            binary(op, l, eval(b, env)!, line)!;
          };
          case (#call(f, args)) {
            let fv = eval(f, env)!;
            call(fv, evalAll(args, env)!, line)!;
          };
          case (#index(a, i)) {
            let av = eval(a, env)!;
            let iv = eval(i, env)!;
            switch av {
              case (#list xs) List.at(xs, position(iv, List.size(xs), line)!);
              case (#bag m) {
                switch (Map.get(m, Text.compare, asKey(iv, line)!)) {
                  case (?v) v;
                  case null #rekt;
                };
              };
              case (#str(s, n)) {
                // Text isn't random access: use chars() in loops.
                let at = position(iv, n, line)!;
                charge(at / 8, line)!;
                var k = 0;
                label scan for (c in s.chars()) {
                  if (k == at) return ?#str(Char.toText c, 1);
                  k += 1;
                };
                #rekt;
              };
              case _ rug("can't index a " # typeOf av, line)!;
            };
          };
          case (#and_(a, b)) {
            #bool(asBool(eval(a, env)!, "and", line)! and asBool(eval(b, env)!, "and", line)!);
          };
          case (#or_(a, b)) {
            #bool(asBool(eval(a, env)!, "or", line)! or asBool(eval(b, env)!, "or", line)!);
          };
          case (#not_ a) #bool(not asBool(eval(a, env)!, "not", line)!);
          case (#neg a) #num(-asNum(eval(a, env)!, "minus", line)!);
          case (#list xs) #list(List.fromArray(evalAll(xs, env)!));
          case (#bag kvs) {
            let m = Map.empty<Text, Value>();
            for ((k, v) in kvs.values()) {
              let key = asKey(eval(k, env)!, line)!;
              Map.add(m, Text.compare, key, eval(v, env)!);
            };
            #bag m;
          };
          case (#jb def) #jb { def; env };
          case (#lit v) v;
          case (#name _) #rekt; // handled in eval
        };
      };
    };

    func evalAll(xs : [Ast.Expr], env : Env) : ?[Value] {
      let vs = List.empty<Value>();
      for (x in xs.values()) {
        switch (eval(x, env)) {
          case (?v) List.add(vs, v);
          case null return null;
        };
      };
      ?List.toArray(vs);
    };

    func call(f : Value, args : [Value], line : Nat) : ?Value {
      func arity(name : Text, want : Nat) : ?() {
        if (args.size() == want) ?() else rug(
          name # " takes " # Nat.toText(want) # " args, got " # Nat.toText(args.size()),
          line,
        );
      };
      do ? {
        switch f {
          case (#native n) {
            arity(n.name, n.arity)!;
            n.run(args, line)!;
          };
          case (#jb { def; env }) {
            arity(def.name, def.params.size())!;
            var e = env;
            for (i in args.keys()) {
              e := ?{ name = def.params[i]; var v = args[i]; next = e };
            };
            switch (block(def.body, e, false)) {
              case (#cashout v) v;
              case (#fault) null!;
              case (#next) #rekt;
              case (#paperhands or #btfd) {
                rug("paperhands/btfd outside a loop", line)!;
              };
            };
          };
          case _ rug("can't call a " # typeOf f, line)!;
        };
      };
    };

    // ---- statements ----

    func block(stmts : [Ast.Stmt], start : Env, top : Bool) : Flow {
      if (depth >= maxDepth) {
        let line = if (stmts.size() > 0) stmts[0].line else 0;
        ignore fail<()>("overleveraged: too much recursion", line);
        return #fault;
      };
      depth += 1;
      var env = start;

      func declare(name : Text, v : Value) {
        if top Map.add(globals, Text.compare, name, { var v = v }) else {
          env := ?{ name; var v = v; next = env };
        };
      };

      for ({ s; line } in stmts.values()) {
        let flow : ?Flow = do ? {
          charge(1, line)!;
          switch s {
            case (#expr e) { ignore eval(e, env)!; #next };
            case (#allin(name, e)) { declare(name, eval(e, env)!); #next };
            case (#rotate(name, op, e)) {
              let slot : { var v : Value } = switch (findLocal(env, name)) {
                case (?local) local;
                case null {
                  switch (Map.get(globals, Text.compare, name)) {
                    case (?global) global;
                    case null rug("can't rotate '" # name # "', you never went allin", line)!;
                  };
                };
              };
              let old = slot.v;
              let v = eval(e, env)!;
              slot.v := switch op { case null v; case (?o) binary(o, old, v, line)! };
              #next;
            };
            case (#rotateAt(a, i, op, e)) {
              let av = eval(a, env)!;
              let iv = eval(i, env)!;
              let rhs = eval(e, env)!;
              func updated(old : Value) : ?Value {
                switch op { case null ?rhs; case (?o) binary(o, old, rhs, line) };
              };
              switch av {
                case (#list xs) {
                  let at = position(iv, List.size(xs), line)!;
                  List.put(xs, at, updated(List.at(xs, at))!);
                };
                case (#bag m) {
                  let k = asKey(iv, line)!;
                  let old = switch (Map.get(m, Text.compare, k)) { case (?v) v; case null #rekt };
                  Map.add(m, Text.compare, k, updated(old)!);
                };
                case _ rug("can't rotate inside a " # typeOf av, line)!;
              };
              #next;
            };
            case (#ape(cond, yes, no)) {
              if (asBool(eval(cond, env)!, "ape", line)!) block(yes, env, false) else block(no, env, false);
            };
            case (#hodl(cond, body)) {
              label go : Flow {
                while (asBool(eval(cond, env)!, "hodl", line)!) {
                  switch (block(body, env, false)) {
                    case (#next or #btfd) {};
                    case (#paperhands) break go(#next);
                    case f break go f;
                  };
                };
                #next;
              };
            };
            case (#airdrop(name, e, body)) {
              // Returns true to keep looping, false on paperhands.
              var last : Flow = #next;
              func give(v : Value) : Bool {
                if (charge(1, line) == null) { last := #fault; return false };
                switch (block(body, ?{ name; var v = v; next = env }, false)) {
                  case (#next or #btfd) true;
                  case (#paperhands) false;
                  case f { last := f; false };
                };
              };
              switch (eval(e, env)!) {
                case (#num n) {
                  var i : Int = 0;
                  while (i < n and give(#num i)) i += 1;
                };
                case (#list xs) {
                  var i = 0;
                  while (i < List.size(xs) and give(List.at(xs, i))) i += 1;
                };
                case (#bag m) {
                  // Snapshot the keys, so the body may change the bag.
                  charge(Map.size m, line)!;
                  let ks = List.fromIter<Text>(Map.keys m);
                  label go for (k in List.values(ks)) if (not give(text k)) break go;
                };
                case (#str(s, _)) {
                  label go for (c in s.chars()) if (not give(#str(Char.toText c, 1))) break go;
                };
                case v rug("can't airdrop to a " # typeOf v, line)!;
              };
              last;
            };
            case (#degen(body, name, rescue)) {
              let level = depth;
              switch (block(body, env, false)) {
                case (#fault) {
                  if (drained) null! else {
                    let why = switch error { case (?t) t; case null "" };
                    error := null;
                    depth := level;
                    block(rescue, ?{ name; var v = text why; next = env }, false);
                  };
                };
                case f f;
              };
            };
            case (#cashout null) #cashout(#rekt);
            case (#cashout(?e)) #cashout(eval(e, env)!);
            case (#shill e) {
              let t = show(eval(e, env)!);
              outSize += t.size() + 1;
              if (outSize > maxOutput) rug("shilled too much", line)!;
              List.add(out, t);
              #next;
            };
            case (#dyor(cond, msg)) {
              if (not asBool(eval(cond, env)!, "dyor", line)!) {
                let why = switch msg {
                  case null "";
                  case (?m) ": " # show(eval(m, env)!);
                };
                fail("dyor failed" # why, line)!;
              };
              #next;
            };
            case (#def def) {
              // Bind first, then fill in, so the function can see itself.
              declare(def.name, #rekt);
              if top declare(def.name, #jb { def; env }) else {
                switch env {
                  case (?slot) slot.v := #jb { def; env };
                  case null {};
                };
              };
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

    // ---- builtins ----

    func native(name : Text, arity : Nat, run : ([Value], Nat) -> ?Value) {
      Map.add(natives, Text.compare, name, #native { name; arity; run });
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
        case (#num n) #num n;
        case v {
          let s = asText(v, "num", l)!;
          if (s.size() > 78) return ?#rekt;
          switch (Int.fromText s) { case (?n) mkNum(n, l)!; case null #rekt };
        };
      };
    });
    native("len", 1, func(a, l) = switch (a[0]) {
      case (#str(_, n)) ?#num n;
      case (#list xs) ?#num(List.size xs);
      case (#bag m) ?#num(Map.size m);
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
      #list xs;
    });
    native("join", 2, func(a, l) = do ? {
      let xs = asList(a[0], "join", l)!;
      let sep = asText(a[1], "join", l)!;
      let gap = sep.size();
      charge(List.size xs, l)!;
      var s = "";
      var n = 0;
      var first = true;
      for (x in List.values(xs)) {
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
    native("slice", 3, func(a, l) = do ? {
      func clamp(v : Int, n : Nat) : Nat {
        if (v < 0) 0 else if (v > n) n else Int.abs v;
      };
      let from = asNum(a[1], "slice", l)!;
      let to = asNum(a[2], "slice", l)!;
      switch (a[0]) {
        case (#list xs) {
          let hi = clamp(to, List.size xs);
          let ys = List.empty<Value>();
          var i = clamp(from, List.size xs);
          if (i < hi) charge(hi - i, l)!;
          while (i < hi) { List.add(ys, List.at(xs, i)); i += 1 };
          #list ys;
        };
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
        case v rug("slice needs a str or list, got " # typeOf v, l)!;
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
      if (List.size(xs) == 0) List.add(xs, text ""); // splitting ""
      #list xs;
    });
    // Position of the first match, or rekt.
    native("find", 2, func(a, l) = do ? {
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
      let n = asNum(a[0], "chr", l)!;
      if (n < 0 or n > 0x10FFFF or (n >= 0xD800 and n <= 0xDFFF)) {
        return rug("no such character", l);
      };
      #str(Char.toText(Nat32.toChar(Nat.toNat32(Int.abs n))), 1);
    });
    native("bag", 0, func(_, _) = ?#bag(Map.empty<Text, Value>()));
    native("has", 2, func(a, l) = do ? {
      let m = asBag(a[0], "has", l)!;
      #bool(Map.containsKey(m, Text.compare, asKey(a[1], l)!));
    });
    native("dump", 2, func(a, l) = do ? {
      let m = asBag(a[0], "dump", l)!;
      Map.remove(m, Text.compare, asKey(a[1], l)!);
      a[0];
    });
    native("keys", 1, func(a, l) = do ? {
      let m = asBag(a[0], "keys", l)!;
      charge(Map.size m, l)!;
      let xs = List.empty<Value>();
      for (k in Map.keys(m)) List.add(xs, text k);
      #list xs;
    });

    // ---- go ----

    switch (block(prog, null, true)) {
      case (#paperhands or #btfd) error := ?"rugged: paperhands/btfd outside a loop";
      case (#cashout(#rekt)) {};
      case (#cashout v) List.add(out, "sold at " # show v # ". then it pumped.");
      case _ {};
    };
    { output = Text.join(List.values(out), "\n"); error; steps };
  };
};
