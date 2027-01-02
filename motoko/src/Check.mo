import Int "mo:core/Int";
import List "mo:core/List";
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Set "mo:core/Set";
import Text "mo:core/Text";
import Ast "Ast";
import Lexer "Lexer";
import Parser "Parser";

/// What happens between reading a program and running it: finds every module, checks who
/// may use what, checks shaders, and works out the types that hints name.
module {
  type File = Ast.File;
  type Line = Ast.Line;
  type Expr = Ast.Expr;
  type Stmt = Ast.Stmt;
  type Ty = Ast.Ty;

  public type Result = { #ok : File; #err : Text };

  /// " (line 3)", or " (line 3 of shapes)" in a module.
  public func at(line : Line) : Text {
    if (line.n == 0) "" else " (line " # place(line) # ")";
  };
  public func place(line : Line) : Text {
    Nat.toText(line.n) # (if (line.file == "") "" else " of " # line.file);
  };

  /// ", did you mean 'x'?" if a known name is a small typo away.
  public func suggest(name : Text, known : [Text]) : Text { near(name, known, Nat.min(3, name.size()), 1) };
  /// The same, when it has to be fewer than `close` typos away. Equally near ones are all
  /// named, up to `most`.
  func near(name : Text, known : [Text], close : Nat, most : Nat) : Text {
    let a = Text.toArray name;
    let best = List.empty<Text>();
    var least = close;
    for (k in known.values()) {
      let b = Text.toArray k;
      let gap = Int.abs(a.size() - b.size() : Int);
      if (gap < least or gap == least and most > 1 and not List.isEmpty best) {
        var row : [var Nat] = [var];
        row := vary(b.size() + 1);
        for (i in a.keys()) {
          let next = vary(b.size() + 1);
          next[0] := i + 1;
          for (j in b.keys()) next[j + 1] := Nat.min(row[j] + (if (a[i] == b[j]) 0 else 1), Nat.min(row[j + 1], next[j]) + 1);
          row := next;
        };
        let typos = row[b.size()];
        if (typos < least) { least := typos; List.clear best; List.add(best, k) }
        else if (typos == least and not List.isEmpty best and List.size best < most and List.find<Text>(best, func x = x == k) == null) List.add(best, k);
      };
    };
    var said = "";
    for ((i, k) in List.enumerate best) said #= (if (i == 0) ", did you mean '" else if (i + 1 == List.size best) " or '" else ", '") # k # "'";
    if (said == "") said else said # "?";
  };
  func vary(n : Nat) : [var Nat] { List.toVarArray(List.tabulate<Nat>(n, func i = i)) };

  func some(x : ?Any) : Bool { switch x { case null false; case _ true } };
  func isDef(st : Stmt) : Bool { switch (st.s) { case (#allin _) false; case _ true } };

  public func has(s : Set.Set<Text>, x : Text) : Bool { Set.contains(s, Text.compare, x) };
  /// Builtins newer than programs that made their own. In a file with one of those, they
  /// don't exist.
  public func late(name : Text) : Bool { switch name { case ("sum" or "all" or "any") true; case _ false } };
  func add(s : Set.Set<Text>, x : Text) { Set.add(s, Text.compare, x) };

  /// ast: the main program. modules: what `fork "name"` can find. hosts: the names of the
  /// builtins that come from wherever this runs.
  public func check(ast : [Stmt], modules : [(Text, Text)], hosts : [Text], isNative : Text -> ?Nat, builtins : [Text], ids : { var n : Nat }) : Result {
    var error = "";
    func rug<T>(msg : Text, line : Line) : ?T { error := "rugged: " # msg # at line; null };
    let files = List.empty<File>();

    // ---- modules ----

    let path = List.empty<Text>();
    func nameOf(st : Stmt) : ?Text {
      switch (st.s) { case (#allin a) ?a.name; case (#def d or #mint d) ?d.name; case _ null };
    };
    func blank(name : Text, ast : [Stmt], rights : ?Set.Set<Text>) : File {
      {
        name; ast; rights;
        own = Set.empty(); launched = Set.empty(); launches = List.empty();
        direct = List.empty(); aliases = Map.empty(); nicknames = List.empty(); forks = List.empty();
        made = Map.empty(); var rotated = Set.empty(); globals = Map.empty(); var ran = false;
      };
    };
    func open(name : Text, ast : [Stmt]) : ?File {
      let f = blank(name, ast, if (name == "" and List.isEmpty files) null else ?Set.empty());
      for (st in ast.values()) switch (nameOf st) {
        case (?n) {
          add(f.own, n);
          if (st.launch and not has(f.launched, n)) { add(f.launched, n); List.add(f.launches, n) };
          switch (Map.get(f.made, Text.compare, n)) {
            case (?all) List.add(all, st);
            case null Map.add(f.made, Text.compare, n, List.singleton<Stmt> st);
          };
        };
        case null {};
      };
      let main = List.isEmpty files;
      List.add(files, f);
      if (not main) List.add(path, name);
      do ? {
        for (st in ast.values()) switch (st.s) {
          case (#fork { name = wanted; as_ }) {
            var round = "";
            for (p in List.values path) if (round != "" or p == wanted) round #= p # " forks ";
            if (round != "") rug(round # wanted # ", in a circle", st.line)!;
            let m = switch (List.find(files, func x = x.name == wanted and some(x.rights))) { case (?m) m; case null load(wanted, st.line)! };
            List.add(f.forks, (st, m));
            switch as_ {
              case (?a) {
                if (has(f.own, a) or Map.containsKey(f.aliases, Text.compare, a)) rug("'" # a # "' is already a name here", st.line)!;
                Map.add(f.aliases, Text.compare, a, m);
                List.add(f.nicknames, a);
              };
              case null {
                if (not some(List.find<File>(f.direct, func x = x.name == m.name))) {
                  for (d in List.values(f.direct)) for (n in List.values(m.launches)) if (has(d.launched, n)) {
                    rug(d.name # " and " # m.name # " both launch '" # n # "', so fork one of them with 'as'", st.line)!;
                  };
                  List.add(f.direct, m);
                };
              };
            };
          };
          case _ {};
        };
        if (not main) ignore List.removeLast path;
        f;
      };
    };
    func load(name : Text, line : Line) : ?File {
      for ((n, code) in modules.values()) if (n == name) {
        let toks = switch (Lexer.lex(code, name)) { case (#ok t) t; case (#err e) { error := e; return null } };
        return switch (Parser.parse(toks, ids)) { case (#ok p) open(name, p); case (#err e) { error := e; null } };
      };
      rug("nothing called \"" # name # "\" to fork", line);
    };

    func isHost(n : Text) : Bool { for (h in hosts.values()) if (h == n) return true; false };
    // Hands rights down until nothing changes, then checks nobody gave what they lack.
    func trust() : ?() {
      func may(f : File, n : Text) : Bool { switch (f.rights) { case null true; case (?r) has(r, n) } };
      var changed = true;
      while changed {
        changed := false;
        for (f in List.values files) for ((st, m) in List.values(f.forks)) switch (st.s, m.rights) {
          case (#fork { trust }, ?r) for (n in trust.values()) if (not has(r, n) and isHost n and may(f, n)) { add(r, n); changed := true };
          case _ {};
        };
      };
      do ? {
        for (f in List.values files) for ((st, _) in List.values(f.forks)) switch (st.s) {
          case (#fork { trust }) for (n in trust.values()) {
            if (not isHost n) rug("there's no '" # n # "' to trust anyone with" # suggest(n, hosts), st.line)!;
            if (not may(f, n)) rug(f.name # " isn't trusted with " # n # ", so it can't pass it on", st.line)!;
          };
          case _ {};
        };
      };
    };

    // ---- names ----
    //
    // A name nobody makes, launches or builds in can't turn up later, so using it is an error
    // wherever it is. Inside degen that error can be caught, and names that only games, web
    // pages or tests have are often in files they share, so those wait until they're used.

    type Names = ?{ name : Text; next : Names };
    func spell(f : File) : ?() {
      var caught = 0;
      func known(sc : Names, name : Text) : Bool {
        var s = sc;
        loop switch s { case null return false; case (?x) { if (x.name == name) return true; s := x.next } };
      };
      func mine(name : Text) : Bool { has(f.own, name) or Map.containsKey(f.aliases, Text.compare, name) };
      func launched(name : Text) : Bool { some(List.find<File>(f.direct, func m = has(m.launched, name))) };
      func owned(sc : Names, all : List.List<Text>) {
        var s = sc;
        label up loop switch s { case null break up; case (?x) { List.add(all, x.name); s := x.next } };
        for (st in f.ast.values()) switch (nameOf st) { case (?n) List.add(all, n); case null {} };
      };
      func close(name : Text, all : List.List<Text>) : Text { near(name, List.toArray all, Nat.min(3, (name.size() + 1) / 2), 3) };
      func look(x : Expr, sc : Names) : ?() {
        do ? {
          switch (x.e) {
            case (#name n) if (caught == 0 and not known(sc, n) and not mine n and not launched n and isNative n == null and not elsewhere n) {
              let all = List.empty<Text>();
              owned(sc, all);
              for (m in List.values(f.direct)) for (k in List.values(m.launches)) List.add(all, k);
              for (k in List.values(f.nicknames)) List.add(all, k);
              for (k in builtins.values()) List.add(all, k);
              rug("'" # n # "' was never real" # close(n, all), x.line)!;
            };
            case (#index(a, i)) {
              switch (a.e, i.e) {
                case (#name n, #lit(#str(k, _))) if (caught == 0 and not known(sc, n) and not has(f.own, n)) switch (Map.get(f.aliases, Text.compare, n)) {
                  case (?m) if (not has(m.launched, k)) rug(m.name # " didn't launch '" # k # "'" # suggest(k, List.toArray(m.launches)), x.line)!;
                  case null {};
                };
                case _ {};
              };
              look(a, sc)!;
              look(i, sc)!;
            };
            case (#bin(_, a, b) or #and_(a, b) or #or_(a, b)) { look(a, sc)!; look(b, sc)! };
            case (#not_ a or #neg a) look(a, sc)!;
            case (#list xs) for (y in xs.values()) look(y, sc)!;
            case (#bag kvs) for ((k, v) in kvs.values()) { look(k, sc)!; look(v, sc)! };
            case (#jb d) body(d, sc)!;
            case (#call(g, args)) { look(g, sc)!; for (y in args.values()) look(y, sc)! };
            case (#lit _) {};
          };
        };
      };
      func body(d : Ast.Def, start : Names) : ?() {
        var sc = start;
        do ? {
          for (i in d.params.keys()) {
            switch (d.defaults[i]) { case (?x) look(x, sc)!; case null {} };
            sc := ?{ name = d.params[i]; next = sc };
          };
          block(d.body, sc, false)!;
        };
      };
      func block(stmts : [Stmt], start : Names, top : Bool) : ?() {
        var sc = start;
        do ? {
          for (st in stmts.values()) switch (st.s) {
            case (#expr x or #shill x or #cashout(?x)) look(x, sc)!;
            case (#dyor(c, m)) { look(c, sc)!; switch m { case (?m) look(m, sc)!; case null {} } };
            case (#allin a) { look(a.x, sc)!; if (not top) sc := ?{ name = a.name; next = sc } };
            case (#ape(c, yes, no)) { look(c, sc)!; block(yes, sc, false)!; block(no, sc, false)! };
            case (#hodl(c, b)) { look(c, sc)!; block(b, sc, false)! };
            case (#airdrop(name, xs, b)) { look(xs, sc)!; block(b, ?{ name; next = sc }, false)! };
            case (#degen(b, name, rescue)) { caught += 1; block(b, sc, false)!; caught -= 1; block(rescue, ?{ name; next = sc }, false)! };
            case (#def d or #mint d) { if (not top) sc := ?{ name = d.name; next = sc }; body(d, sc)! };
            case (#rotateAt(a, i, _, x)) { look(x, sc)!; look(a, sc)!; look(i, sc)! };
            case (#rotate(name, _, x)) {
              look(x, sc)!;
              if (caught == 0 and not known(sc, name) and not mine name and not launched name) {
                let all = List.empty<Text>();
                owned(sc, all);
                rug("can't rotate '" # name # "', you never went allin" # close(name, all), st.line)!;
              };
            };
            case _ {};
          };
        };
      };
      block(f.ast, null, true);
    };
    func elsewhere(name : Text) : Bool {
      switch name {
        case ("every_frame" or "draw_frame" or "after" or "screen" or "shade" or "key" or "pressed" or "pointer" or "beep" or "sound" or "hum" or "give" or "give_model" or "save" or "load" or "volume" or "set_volume" or "muted" or "mute") true;
        case ("px" or "ink" or "opacity" or "mix" or "paint" or "under" or "camera" or "where" or "fill" or "clear" or "rect" or "circle" or "line" or "pixels" or "text" or "tapped" or "show_button" or "button") true;
        case ("web" or "clock" or "check" or "near" or "breaks" or "test" or "play") true;
        case _ false;
      };
    };

    // ---- shaders ----
    //
    // A shader runs here as a normal function, but it has to follow the rules a graphics
    // card needs: every value has one type. The types it finds are written back as hints.

    type Look = { #decimal; #whole; #bool; #color };
    type Made = { params : [Look]; returns : Look };
    type Looks = ?{ name : Text; t : Look; next : Looks };
    let shaders = Map.empty<Nat, Made>();
    let busy = List.empty<Nat>();
    func called(t : Look) : Text { switch t { case (#decimal) "a decimal"; case (#whole) "a whole number"; case (#bool) "bullish or bearish"; case (#color) "a color" } };
    func number(t : Look) : Bool { t == #whole or t == #decimal };
    func word(t : Look) : Text { switch t { case (#decimal) "decimal"; case (#whole) "whole"; case (#bool) "bool"; case (#color) "color" } };
    func homes(f : File, name : Text) : ?File {
      if (has(f.own, name)) return ?f;
      List.find(f.direct, func d = has(d.launched, name));
    };
    func first(f : File, name : Text) : ?Stmt {
      switch (Map.get(f.made, Text.compare, name)) { case (?all) ?List.at(all, 0); case null null };
    };
    func shader(def : Ast.Def, file : File, line : Line) : ?Made {
      switch (Map.get(shaders, Nat.compare, def.id)) { case (?m) return ?m; case null {} };
      if (List.find(busy, func b = b == def.id) != null) return rug("a shader can't call itself, and " # def.name # " does", line);
      List.add(busy, def.id);
      var returns : ?Look = null;
      var loops = 0;

      func find(sc : Looks, name : Text) : ?Look {
        var s = sc;
        loop switch s { case null return null; case (?x) { if (x.name == name) return ?x.t; s := x.next } };
      };
      func want(v : Look, t : Look, what : Text, l : Line) : ?() {
        if (v == t or t == #decimal and v == #whole) ?() else rug(what # " needs " # called t # ", got " # called v, l);
      };
      func expr(x : Expr, sc : Looks) : ?Look {
        let l = x.line;
        do ? {
          switch (x.e) {
            case (#lit v) switch v {
              case (#bool _) #bool;
              case (#str _) rug<Look>("a shader can't use text", l)!;
              case (#num n) if (Int.abs n > 2_147_483_647) rug<Look>(Int.toText n # " is too big for a shader", l)! else #whole;
              case (#dec _) #decimal;
              case _ rug<Look>("a shader can't use rekt", l)!;
            };
            case (#name n) switch (find(sc, n), homes(file, n)) {
              case (?t, _) t;
              case (null, null) rug<Look>("'" # n # "' was never real", l)!;
              case (null, ?f) switch (first(f, n)) {
                case (?{ s = #allin _ }) rug<Look>("a shader can't see '" # n # "', so pass it in", l)!;
                case _ rug<Look>("a shader can only call '" # n # "', not use it as a value", l)!;
              };
            };
            case (#bin(op, p, q)) {
              let a = expr(p, sc)!;
              let b = expr(q, sc)!;
              maths(op, a, b, l)!;
            };
            case (#and_(p, q)) { let a = expr(p, sc)!; want(a, #bool, "and", l)!; let b = expr(q, sc)!; want(b, #bool, "and", l)!; #bool };
            case (#or_(p, q)) { let a = expr(p, sc)!; want(a, #bool, "or", l)!; let b = expr(q, sc)!; want(b, #bool, "or", l)!; #bool };
            case (#not_ p) { let a = expr(p, sc)!; want(a, #bool, "not", l)!; #bool };
            case (#neg p) { let a = expr(p, sc)!; if (number a) a else rug<Look>("minus needs a num, got " # called a, l)! };
            case (#call(f, args)) call(f, args, sc, l)!;
            case (#index _) rug<Look>("a shader can't use lists, bags, fields or forks with a name", l)!;
            case (#list _) rug<Look>("a shader can't use lists", l)!;
            case (#bag _) rug<Look>("a shader can't use bags", l)!;
            case (#jb _) rug<Look>("a shader can't make a jb", l)!;
          };
        };
      };
      func maths(op : Ast.Op, a : Look, b : Look, l : Line) : ?Look {
        if ((op == #eq or op == #ne) and a == #bool and b == #bool) return ?#bool;
        if (not (number a and number b)) return rug("a shader can't do that with " # called a # " and " # called b, l);
        let wholes = a == #whole and b == #whole;
        switch op {
          case (#whole) if wholes ?#whole else rug("// only divides whole numbers. Use / for decimals", l);
          case (#add or #sub or #mul or #mod) ?(if wholes #whole else #decimal);
          case (#div) ?#decimal;
          case (#band or #bor or #bxor or #shl or #shr) rug("a shader can't work on bits", l);
          case _ ?#bool;
        };
      };
      func call(f : Expr, args : [Expr], sc : Looks, l : Line) : ?Look {
        do ? {
          let name = switch (f.e) { case (#name n) n; case _ rug<Text>("a shader can only call shaders and builtins by name", l)! };
          let ts = List.empty<Look>();
          for (a in args.values()) List.add(ts, expr(a, sc)!);
          switch (find(sc, name)) { case (?t) rug("can't call " # called t, l)!; case null {} };
          func takes(n : Nat) : ?() { if (args.size() == n) ?() else rug(name # " takes " # Nat.toText n # " args, got " # Nat.toText(args.size()), l) };
          switch (homes(file, name)) {
            case (?home) {
              let made = switch (first(home, name)) {
                case (?{ s = #def d }) if (d.shader) shader(d, home, l)! else rug<Made>("a shader can only call other shaders, and '" # name # "' isn't one", l)!;
                case _ rug<Made>("a shader can only call other shaders, and '" # name # "' isn't one", l)!;
              };
              takes(made.params.size())!;
              for (i in made.params.keys()) want(List.at(ts, i), made.params[i], name, l)!;
              return ?made.returns;
            };
            case null {};
          };
          func one() : ?Look { do ? { takes(1)!; let a = List.at(ts, 0); if (number a) a else rug<Look>(name # " needs a num, got " # called a, l)! } };
          switch name {
            case ("sin" or "cos" or "sqrt" or "exp" or "log") { ignore one()!; #decimal };
            case "atan2" { takes(2)!; for (t in List.values ts) want(t, #decimal, name, l)!; #decimal };
            case "abs" one()!;
            case ("floor" or "round") { ignore one()!; #whole };
            case ("min" or "max") {
              takes(2)!;
              let (a, b) = (List.at(ts, 0), List.at(ts, 1));
              if (not (number a and number b)) rug(name # " needs a num", l)!;
              if (a != b) rug("in a shader, " # name # " needs two decimals or two whole numbers", l)!;
              a;
            };
            case "rgb" { takes(3)!; for (t in List.values ts) want(t, #decimal, name, l)!; #color };
            case ("red" or "green" or "blue") { takes(1)!; want(List.at(ts, 0), #color, name, l)!; #decimal };
            case _ rug<Look>("a shader can't use '" # name # "'" # suggest(name, ["sin", "cos", "sqrt", "exp", "log", "atan2", "abs", "floor", "round", "min", "max", "rgb", "red", "green", "blue"]), l)!;
          };
        };
      };
      func hinted(h : Ast.Hint) : ?Look {
        switch (h.of_, h.name) {
          case (null, "decimal") ?#decimal;
          case (null, "whole") ?#whole;
          case (null, "bool") ?#bool;
          case _ rug("a shader only knows decimal, whole and bool, not '" # h.name # "'", h.line);
        };
      };
      func hint(t : Look) : ?Ast.Hint { ?{ of_ = null; name = word t; line = def.line } };
      func block(stmts : [Stmt], start : Looks) : ?() {
        var sc = start;
        do ? {
          for (st in stmts.values()) {
            let l = st.line;
            func no(what : Text) : ?() { rug("a shader can't use " # what, l) };
            switch (st.s) {
              case (#allin a) {
                let v = expr(a.x, sc)!;
                let t = switch (a.hint) { case (?h) hinted(h)!; case null v };
                want(v, t, a.name, l)!;
                if (t != #color) a.hint := hint t;
                sc := ?{ name = a.name; t; next = sc };
              };
              case (#rotateAt _) rug("a shader can't use lists, bags or fields", l)!;
              case (#rotate(name, op, x)) {
                let t = switch (find(sc, name)) { case (?t) t; case null rug<Look>("a shader can only rotate its own variables, and '" # name # "' isn't one", l)! };
                let v = expr(x, sc)!;
                let now = switch op { case null v; case (?o) maths(o, t, v, l)! };
                if (t == #whole and now == #decimal) rug("'" # name # "' started as a whole number, so it can't become a decimal. Start it as one, like 0.0", l)!;
                want(now, t, name, l)!;
              };
              case (#ape(cond, yes, no)) { let c = expr(cond, sc)!; want(c, #bool, "ape", l)!; block(yes, sc)!; block(no, sc)! };
              case (#airdrop(name, xs, body)) {
                switch (xs.e) {
                  case (#lit(#num n)) if (n > 1000) rug("in a shader, airdrop needs a plain count up to 1000, like: airdrop i in 8", l)!;
                  case _ rug("in a shader, airdrop needs a plain count up to 1000, like: airdrop i in 8", l)!;
                };
                loops += 1;
                block(body, ?{ name; t = #whole; next = sc })!;
                loops -= 1;
              };
              case (#paperhands or #btfd) if (loops == 0) rug("paperhands/btfd outside a loop", l)!;
              case (#cashout x) {
                let v = switch x { case (?x) expr(x, sc)!; case null rug<Look>(def.name # " needs to cashout something", l)! };
                switch returns {
                  case null returns := ?v;
                  case (?was) if (was != v) {
                    if (not (number was and number v)) rug(def.name # " cashes out " # called was # " in one place and " # called v # " here", l)!;
                    returns := ?#decimal; // whole in one place and decimal in another
                  };
                };
              };
              case (#shill _) no("shill")!;
              case (#hodl _) no("hodl, only airdrop with a fixed count")!;
              case (#degen _) no("degen")!;
              case (#dyor _) no("dyor")!;
              case (#mint _) no("mint")!;
              case (#def _) no("another jb inside it")!;
              case (#expr _) no("a line that does nothing")!;
              case (#fork _) no("fork")!;
            };
          };
        };
      };
      func ends(stmts : [Stmt]) : Bool {
        if (stmts.size() == 0) return false;
        switch (stmts[stmts.size() - 1 : Nat].s) { case (#cashout _) true; case (#ape(_, yes, no)) ends yes and ends no; case _ false };
      };
      do ? {
        for (d in def.defaults.values()) switch d { case (?_) rug(def.name # " is a shader, so it can't have defaults", def.line)!; case null {} };
        var sc : Looks = null;
        let params = List.empty<Look>();
        for (i in def.params.keys()) {
          let t = switch (def.hints[i]) { case (?h) hinted(h)!; case null #decimal };
          def.hints[i] := hint t;
          sc := ?{ name = def.params[i]; t; next = sc };
          List.add(params, t);
        };
        block(def.body, sc)!;
        if (not ends(def.body)) rug(def.name # " can end without a cashout", def.line)!;
        var gives = returns!;
        switch (def.returns) {
          case (?h) {
            let t = hinted(h)!;
            if (gives != t and not (t == #decimal and gives == #whole)) rug(def.name # " needs to cashout " # called t # ", got " # called gives, def.line)!;
            gives := t;
          };
          case null {};
        };
        if (gives != #color) def.returns := hint gives;
        ignore List.removeLast busy;
        let made : Made = { params = List.toArray params; returns = gives };
        Map.add(shaders, Nat.compare, def.id, made);
        made;
      };
    };

    // ---- types ----
    //
    // Works out what the hints mean, and which maths came from something hinted `whole`:
    // going past 9007199254740991 there is an error. Without hints this changes nothing.

    type Scope = ?{ name : Text; v : Ast.Var; next : Scope };
    var file = blank("", [], null); // the one we're in
    var changed = false;

    func same(a : Ty, b : Ty) : Bool {
      switch (a, b) {
        case (#coin x, #coin y) x.id == y.id;
        case (#coin _, _) false;
        case (_, #coin _) false;
        case _ tag a == tag b;
      };
    };
    func tag(t : Ty) : Nat { switch t { case (#none) 0; case (#any) 1; case (#whole) 2; case (#small) 3; case (#decimal) 4; case (#bool) 5; case (#wholes) 6; case (#decimals) 7; case (#coin _) 8; case (#bytes) 9 } };
    func isWhole(t : Ty) : Bool { switch t { case (#whole or #small) true; case _ false } };
    func isNumber(t : Ty) : Bool { switch t { case (#whole or #small or #decimal) true; case _ false } };
    func known(w : ?Ast.Want) : Ty {
      switch w { case (?#whole) #whole; case (?#decimal) #decimal; case (?#bool) #bool; case (?#wholes) #wholes; case (?#decimals) #decimals; case (?#bytes) #bytes; case (?#coin k) #coin k; case _ #any };
    };
    func mathType(op : Ast.Op, a : Ty, b : Ty) : Ty {
      if (op == #div) return #decimal;
      if (not (isNumber a and isNumber b)) return #any;
      if (isBits op and (same(a, #decimal) or same(b, #decimal))) return #any;
      if (op != #whole and (same(a, #decimal) or same(b, #decimal))) return #decimal;
      if (same(a, #whole) or same(b, #whole)) #whole else #any;
    };
    func isBits(op : Ast.Op) : Bool { switch op { case (#band or #bor or #bxor or #shl or #shr) true; case _ false } };
    func isMaths(op : Ast.Op) : Bool { switch op { case (#add or #sub or #mul or #div or #whole or #mod) true; case _ isBits op } };
    func join(v : Ast.Var, t : Ty) {
      if (some(v.hint) or same(v.t, #any)) return;
      let was = v.t;
      v.t := if (same(was, #none) or same(was, t)) t else if (isWhole was and isWhole t) #whole else #any;
      if (not same(v.t, was)) changed := true;
    };
    func declared(f : File, name : Text) : [Stmt] {
      switch (Map.get(f.made, Text.compare, name)) { case (?all) List.toArray all; case null [] };
    };
    func resolve(h : ?Ast.Hint) : ??Ast.Want {
      let ?{ of_; name; line } = h else return ?null;
      if (of_ == null) switch name {
        case "whole" return ??#whole;
        case "decimal" return ??#decimal;
        case "num" return ??#num;
        case "str" return ??#str;
        case "bool" return ??#bool;
        case "list" return ??#list;
        case "bag" return ??#bag;
        case "wholes" return ??#wholes;
        case "decimals" return ??#decimals;
        case "bytes" return ??#bytes;
        case _ {};
      };
      let near = List.empty<Ast.Def>();
      let own = List.empty<Ast.Def>();
      func mints(f : File, to : List.List<Ast.Def>, all : Bool) {
        for (st in f.ast.values()) switch (st.s) { case (#mint d) if (all or st.launch) List.add(to, d); case _ {} };
      };
      switch of_ {
        case (?o) switch (Map.get(file.aliases, Text.compare, o)) {
          case null return rug("there's no fork called '" # o # "'" # suggest(o, List.toArray(file.nicknames)), line);
          case (?m) { mints(m, near, false); mints(m, own, false) };
        };
        case null { mints(file, near, true); mints(file, own, true); for (f in List.values(file.direct)) mints(f, near, false) };
      };
      var found = List.filter<Ast.Def>(own, func d = d.name == name);
      if (List.isEmpty found) found := List.filter<Ast.Def>(near, func d = d.name == name);
      if (List.isEmpty found) {
        let names = List.fromArray<Text>(if (of_ == null) ["whole", "decimal", "num", "str", "bool", "list", "bag", "wholes", "decimals", "bytes"] else []);
        for (d in List.values near) List.add(names, d.name);
        return rug("there's no type called '" # name # "'" # suggest(name, List.toArray names), line);
      };
      if (List.size found > 1) return rug("there's more than one type called '" # name # "'", line);
      switch (List.at(found, 0).mint_) { case (?k) ??#coin k; case null ?null };
    };
    func find(sc : Scope, name : Text) : ?Ast.Var {
      var s = sc;
      loop switch s { case null return null; case (?x) { if (x.name == name) return ?x.v; s := x.next } };
    };
    // The top level statement a name or fork.name is sure to mean, or null.
    func meaning(x : Expr, sc : Scope) : ?Stmt {
      let (m, name) : (File, Text) = switch (x.e) {
        case (#name n) {
          if (some(find(sc, n))) return null;
          let all = List.empty<File>();
          if (has(file.own, n) or Map.containsKey(file.aliases, Text.compare, n)) List.add(all, file);
          for (f in List.values(file.direct)) if (has(f.launched, n)) List.add(all, f);
          if (List.size all != 1 or isNative n != null and not late n) return null;
          (List.at(all, 0), n);
        };
        case (#index({ e = #name a }, { e = #lit(#str(k, _)) })) {
          if (some(find(sc, a))) return null;
          switch (Map.get(file.aliases, Text.compare, a)) {
            case (?m) { if (not has(m.launched, k)) return null; (m, k) };
            case null return null;
          };
        };
        case _ return null;
      };
      let all = declared(m, name);
      if (all.size() != 1) return null;
      let st = all[0];
      let sure = switch (st.s, st.v) { case (#allin _, ?v) some(v.hint) or st.fixed; case (#allin _, null) false; case _ not has(m.rotated, name) };
      if sure ?st else null;
    };
    func typeOf(st : ?Stmt) : ?Ty {
      switch st { case (?st) switch (st.s, st.v) { case (#allin _, ?v) ?v.t; case _ ?#any }; case null null };
    };

    func type_(x : Expr, sc : Scope) : ?Ty {
      do ? { let t = typeAt(x, sc)!; x.t := t; t };
    };
    func typeAt(x : Expr, sc : Scope) : ?Ty {
      do ? {
        switch (x.e) {
          case (#lit v) switch v { case (#bool _) #bool; case (#dec _) #decimal; case (#num n) if (Int.abs n < 9_007_199_254_740_992) #small else #any; case _ #any };
          case (#name n) switch (find(sc, n)) { case (?v) v.t; case null switch (typeOf(meaning(x, sc))) { case (?t) t; case null #any } };
          case (#bin(op, p, q)) { let a = type_(p, sc)!; let b = type_(q, sc)!; if (isMaths op) mathType(op, a, b) else #bool };
          case (#and_(p, q) or #or_(p, q)) { ignore type_(p, sc)!; ignore type_(q, sc)!; #bool };
          case (#not_ p) { ignore type_(p, sc)!; #bool };
          case (#neg p) { let t = type_(p, sc)!; if (isNumber t) t else #any };
          case (#index(p, q)) {
            let a = type_(p, sc)!;
            ignore type_(q, sc)!;
            switch (typeOf(meaning(x, sc)), a, q.e) {
              case (?t, _, _) t;
              case (_, #decimals, _) #decimal;
              case (_, #wholes or #bytes, _) #small;
              case (_, #coin k, #lit(#str(name, _))) {
                var t : Ty = #any;
                if (k.wants.size() > 0) for (i in k.fields.keys()) if (k.fields[i] == name) t := known(k.wants[i]);
                t;
              };
              case _ #any;
            };
          };
          case (#list xs) { for (y in xs.values()) ignore type_(y, sc)!; #any };
          case (#bag kvs) { for ((k, v) in kvs.values()) { ignore type_(k, sc)!; ignore type_(v, sc)! }; #any };
          case (#jb d) { func_(d, sc)!; #any };
          case (#call(f, args)) {
            let ts = List.empty<Ty>();
            for (a in args.values()) List.add(ts, type_(a, sc)!);
            ignore type_(f, sc)!;
            let n = switch (f.e) { case (#name n) if (not some(find(sc, n)) and not isHost n and not has(file.own, n) and not Map.containsKey(file.aliases, Text.compare, n) and not some(List.find<File>(file.direct, func d = has(d.launched, n)))) n else ""; case _ "" };
            if (n != "" and isNative n == ?args.size()) return ?(switch n {
              case "len" #small;
              case "wholes" #wholes;
              case "decimals" #decimals;
              case "bytes" #bytes;
              case ("sqrt" or "sin" or "cos" or "exp" or "log" or "atan2" or "random") #decimal;
              case "abs" if (isNumber(List.at(ts, 0))) List.at(ts, 0) else #any;
              case ("min" or "max") if (isNumber(List.at(ts, 0)) and same(List.at(ts, 0), List.at(ts, 1))) List.at(ts, 0) else #any;
              case _ #any;
            });
            switch (meaning(f, sc)) {
              case (?{ s = #mint { mint_ = ?k } }) #coin k;
              case (?{ s = #def d }) known(d.gives);
              case _ #any;
            };
          };
        };
      };
    };
    func hints(def : Ast.Def) : ?[Ast.Var] {
      switch (def.vars) { case (?v) return ?v; case null {} };
      do ? {
        let wants = List.empty<?Ast.Want>();
        for (h in def.hints.values()) List.add(wants, resolve(h)!);
        def.gives := resolve(def.returns)!;
        let vars = List.toArray(List.map<?Ast.Want, Ast.Var>(wants, func w = { hint = w; var t = known w }));
        def.vars := ?vars;
        switch (def.mint_) { case (?k) k.wants := List.toArray wants; case null {} };
        vars;
      };
    };
    func func_(def : Ast.Def, start : Scope) : ?() {
      var sc = start;
      do ? {
        let vars = hints(def)!;
        for (i in def.params.keys()) {
          switch (def.defaults[i]) { case (?d) ignore type_(d, sc)!; case null {} };
          sc := ?{ name = def.params[i]; v = vars[i]; next = sc };
        };
        block(def.body, sc, false)!;
      };
    };
    func variable(st : Stmt, h : ?Ast.Hint) : ?Ast.Var {
      switch (st.v) { case (?v) return ?v; case null {} };
      do ? {
        let hint = resolve(h)!;
        let v : Ast.Var = { hint; var t = if (not some hint) #none else known hint };
        st.v := ?v;
        v;
      };
    };
    func block(stmts : [Stmt], start : Scope, top : Bool) : ?() {
      var sc = start;
      func declare(name : Text, v : Ast.Var) { if (not top) sc := ?{ name; v; next = sc } };
      do ? {
        for (st in stmts.values()) switch (st.s) {
          case (#expr x or #shill x) ignore type_(x, sc)!;
          case (#cashout x) switch x { case (?x) ignore type_(x, sc)!; case null {} };
          case (#dyor(c, msg)) { ignore type_(c, sc)!; switch msg { case (?m) ignore type_(m, sc)!; case null {} } };
          case (#allin a) {
            let t = type_(a.x, sc)!;
            let v = variable(st, a.hint)!;
            if (not top) join(v, t);
            declare(a.name, v);
          };
          case (#ape(c, yes, no)) { ignore type_(c, sc)!; block(yes, sc, false)!; block(no, sc, false)! };
          case (#hodl(c, body)) { ignore type_(c, sc)!; block(body, sc, false)! };
          case (#airdrop(name, xs, body)) {
            let t = type_(xs, sc)!;
            let v = variable(st, null)!;
            join(v, if (isWhole t) t else if (same(t, #decimals)) #decimal else if (same(t, #wholes) or same(t, #bytes)) #small else #any);
            block(body, ?{ name; v; next = sc }, false)!;
          };
          case (#degen(body, name, rescue)) { block(body, sc, false)!; block(rescue, ?{ name; v = { hint = null; var t = #any }; next = sc }, false)! };
          case (#def d or #mint d) { declare(d.name, { hint = null; var t = #any }); func_(d, sc)! };
          case (#rotateAt(a, i, _, x)) { ignore type_(x, sc)!; ignore type_(a, sc)!; ignore type_(i, sc)! };
          case (#rotate(name, op, x)) {
            let t = type_(x, sc)!;
            let all = declared(file, name);
            let v : Ast.Var = switch (find(sc, name), if (all.size() == 1 and not isDef(all[0])) all[0].v else null) {
              case (?v, _) v;
              case (null, ?v) v;
              case _ ({ hint = null; var t = #any });
            };
            st.v := ?v;
            st.t := switch op { case (?o) mathType(o, v.t, t); case null t };
            join(v, st.t);
          };
          case _ {};
        };
      };
    };
    // Every name that's changed anywhere in a file.
    func rotated(stmts : [Stmt], out : Set.Set<Text>) {
      func ex(x : Expr) {
        switch (x.e) {
          case (#jb d) de d;
          case (#list xs) for (y in xs.values()) ex y;
          case (#bag kvs) for ((k, v) in kvs.values()) { ex k; ex v };
          case (#neg a or #not_ a) ex a;
          case (#and_(a, b) or #or_(a, b) or #bin(_, a, b) or #index(a, b)) { ex a; ex b };
          case (#call(f, args)) { ex f; for (y in args.values()) ex y };
          case _ {};
        };
      };
      func de(d : Ast.Def) { for (x in d.defaults.values()) switch x { case (?x) ex x; case null {} }; rotated(d.body, out) };
      for (st in stmts.values()) switch (st.s) {
        case (#rotate(name, _, x)) { add(out, name); ex x };
        case (#rotateAt(a, i, _, x)) { ex a; ex i; ex x };
        case (#allin a) ex(a.x);
        case (#expr x or #shill x or #cashout(?x)) ex x;
        case (#dyor(c, m)) { ex c; switch m { case (?m) ex m; case null {} } };
        case (#ape(c, a, b)) { ex c; rotated(a, out); rotated(b, out) };
        case (#hodl(c, a)) { ex c; rotated(a, out) };
        case (#airdrop(_, x, a)) { ex x; rotated(a, out) };
        case (#degen(a, _, b)) { rotated(a, out); rotated(b, out) };
        case (#def d or #mint d) de d;
        case _ {};
      };
    };
    func types() : ?() {
      do ? {
        // Top level names first, so files can use each other's in any order.
        for (f in List.values files) rotated(f.ast, f.rotated);
        for (f in List.values files) {
          file := f;
          for (st in f.ast.values()) switch (st.s) {
            case (#def d or #mint d) ignore hints(d)!;
            case (#allin a) {
              let v = variable(st, a.hint)!;
              let once = declared(f, a.name).size() == 1;
              if (a.hint == null) {
                // A top level number that never changes has a known type without a hint.
                let n = switch (a.x.e) { case (#neg n) n.e; case e e };
                let t : ?Ty = switch n { case (#lit(#dec _)) ?#decimal; case (#lit(#num n)) if (Int.abs n < 9_007_199_254_740_992) ?#small else null; case _ null };
                switch t { case (?t) if (once and not has(f.rotated, a.name)) { st.fixed := true; v.t := t } else v.t := #any; case null v.t := #any };
              } else if (not once) rug("'" # a.name # "' has a type, so it can only be made once", st.line)!;
            };
            case _ {};
          };
        };
        // A variable's type depends on what's put in it, which depends on other variables.
        // Types only ever get vaguer, so this settles.
        changed := true;
        while changed {
          changed := false;
          for (f in List.values files) { file := f; block(f.ast, null, true)! };
        };
      };
    };

    let ok = do ? {
      let main = open("", ast)!;
      trust()!;
      for (f in List.values files) for (st in f.ast.values()) switch (st.s) { case (#def d) if (d.shader) ignore shader(d, f, st.line)!; case _ {} };
      for (f in List.values files) spell(f)!;
      types()!;
      main;
    };
    switch ok { case (?main) #ok main; case null #err error };
  };
};
