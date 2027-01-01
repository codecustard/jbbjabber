import List "mo:core/List";
import Int "mo:core/Int";
import Nat "mo:core/Nat";
import Text "mo:core/Text";
import Ast "Ast";
import Numbers "Numbers";

module {
  type Expr = Ast.Expr;
  type Stmt = Ast.Stmt;

  public type Result = { #ok : [Stmt]; #err : Text };

  let maxNesting = 60;
  func isType(name : Text) : Bool {
    switch name {
      case ("num" or "str" or "bool" or "list" or "bag" or "jb" or "fork" or "wholes" or "decimals" or "bytes" or "whole" or "decimal") true;
      case _ false;
    };
  };

  // Recursive descent. Every rule returns null on failure and leaves the
  // message in `error`; `!` inside `do ? {}` passes the null upward.
  // ids: the next number for telling one function or type from another.
  public func parse(toks : [Ast.Tok], ids : { var n : Nat }) : Result {
    var p = 0;
    var depth = 0;
    var inside = 0; // how many jb ... bj we're in
    var error = "";

    func peek() : Ast.Token { toks[p].t };
    func line() : Ast.Line { toks[p].line };
    func next() { if (p + 1 < toks.size()) p += 1 };

    func show(t : Ast.Token) : Text {
      switch t {
        case (#num v) Int.toText v;
        case (#dec v) Numbers.toText v;
        case (#str _) "a string";
        case (#id s or #kw s or #sym s) "'" # s # "'";
        case (#nl) "end of line";
        case (#eof) "end of file";
      };
    };
    func failAt<T>(msg : Text, l : Ast.Line) : ?T {
      error := "bad tokenomics: " # msg # " (line " # Nat.toText(l.n) # (if (l.file == "") "" else " of " # l.file) # ")";
      null;
    };
    func expected<T>(what : Text) : ?T {
      failAt("expected " # what # ", got " # show(peek()), line());
    };
    func accept(t : Ast.Token) : Bool {
      if (peek() == t) { next(); true } else false;
    };
    func expect(t : Ast.Token) : ?() {
      if (accept t) ?() else expected(show t);
    };
    func ident() : ?Text {
      switch (peek()) {
        case (#id s) { next(); ?s };
        case _ expected("a name");
      };
    };
    func skipNl() { while (accept(#nl)) {} };
    func nested<T>(f : () -> ?T) : ?T {
      if (depth >= maxNesting) return failAt("nested too deep", line());
      depth += 1;
      let r = f();
      depth -= 1;
      r;
    };

    func make(e : Ast.ExprKind, line : Ast.Line) : Expr { { e; line; var t = #none } };

    // ---- expressions, loosest binding first ----

    func expr() : ?Expr { nested(orExpr) };

    func orExpr() : ?Expr {
      do ? {
        var a = andExpr()!;
        while (peek() == #kw "or") {
          let l = line();
          next();
          a := make(#or_(a, andExpr()!), l);
        };
        a;
      };
    };
    func andExpr() : ?Expr {
      do ? {
        var a = notExpr()!;
        while (peek() == #kw "and") {
          let l = line();
          next();
          a := make(#and_(a, notExpr()!), l);
        };
        a;
      };
    };
    func notExpr() : ?Expr {
      let l = line();
      if (accept(#kw "not")) {
        do ? { make(#not_(nested(notExpr)!), l) };
      } else compare();
    };
    func compare() : ?Expr {
      do ? {
        let a = bits(0)!;
        let op : ?Ast.Op = switch (peek()) {
          case (#sym "==") ?#eq;
          case (#sym "!=") ?#ne;
          case (#sym "<") ?#lt;
          case (#sym "<=") ?#le;
          case (#sym ">") ?#gt;
          case (#sym ">=") ?#ge;
          case _ null;
        };
        switch op {
          case null a;
          case (?o) {
            let l = line();
            next();
            make(#bin(o, a, bits(0)!), l);
          };
        };
      };
    };
    // | then ^ then & then the shifts, each holding tighter than the one before.
    func bits(level : Nat) : ?Expr {
      if (level == 4) return sum();
      do ? {
        var a = bits(level + 1)!;
        label go loop {
          let op : Ast.Op = switch (level, peek()) {
            case (0, #sym "|") #bor;
            case (1, #sym "^") #bxor;
            case (2, #sym "&") #band;
            case (3, #sym "<<") #shl;
            case (3, #sym ">>") #shr;
            case _ break go;
          };
          let l = line();
          next();
          a := make(#bin(op, a, bits(level + 1)!), l);
        };
        a;
      };
    };
    func sum() : ?Expr {
      do ? {
        var a = product()!;
        label go loop {
          let op : Ast.Op = switch (peek()) {
            case (#sym "+") #add;
            case (#sym "-") #sub;
            case _ break go;
          };
          let l = line();
          next();
          a := make(#bin(op, a, product()!), l);
        };
        a;
      };
    };
    func product() : ?Expr {
      do ? {
        var a = unary()!;
        label go loop {
          let op : Ast.Op = switch (peek()) {
            case (#sym "*") #mul;
            case (#sym "/") #div;
            case (#sym "//") #whole;
            case (#sym "%") #mod;
            case _ break go;
          };
          let l = line();
          next();
          a := make(#bin(op, a, unary()!), l);
        };
        a;
      };
    };
    func unary() : ?Expr {
      let l = line();
      if (accept(#sym "-")) {
        do ? { make(#neg(nested(unary)!), l) };
      } else if (accept(#sym "~")) {
        // ~x turns every bit around, the same as x ^ -1.
        do ? { make(#bin(#bxor, nested(unary)!, make(#lit(#num(-1)), l)), l) };
      } else postfix();
    };
    func postfix() : ?Expr {
      do ? {
        var a = primary()!;
        label go loop {
          let l = line();
          if (accept(#sym "(")) {
            a := make(#call(a, exprs(")")!), l);
          } else if (accept(#sym "[")) {
            let i = expr()!;
            expect(#sym "]")!;
            a := make(#index(a, i), l);
          } else if (accept(#sym ".")) {
            // a.b is a["b"]
            let name = switch (peek()) { case (#id s or #kw s) s; case _ expected<Text>("a name")! };
            next();
            a := make(#index(a, make(#lit(#str(name, name.size())), l)), l);
          } else break go;
        };
        a;
      };
    };
    // A comma after the last one is fine.
    func list<T>(close : Text, item : () -> ?T) : ?[T] {
      do ? {
        let xs = List.empty<T>();
        label go while (not accept(#sym close)) {
          List.add(xs, item()!);
          if (not accept(#sym ",")) { expect(#sym close)!; break go };
        };
        List.toArray(xs);
      };
    };
    func exprs(close : Text) : ?[Expr] { list(close, expr) };
    func primary() : ?Expr {
      let l = line();
      func lit(v : Ast.Value) : ?Expr { next(); ?make(#lit v, l) };
      switch (peek()) {
        case (#num v) lit(#num v);
        case (#dec v) lit(#dec v);
        case (#str s) lit(#str(s, s.size()));
        case (#kw "bullish") lit(#bool true);
        case (#kw "bearish") lit(#bool false);
        case (#kw "rekt") lit(#rekt);
        case (#id s) { next(); ?make(#name s, l) };
        case (#sym "(") {
          next();
          do ? { let e = expr()!; expect(#sym ")")!; e };
        };
        case (#sym "[") {
          next();
          do ? { make(#list(exprs("]")!), l) };
        };
        case (#sym "{") {
          next();
          do ? {
            let kvs = list("}", func() : ?(Expr, Expr) = do ? { let k = expr()!; expect(#sym ":")!; (k, expr()!) })!;
            make(#bag kvs, l);
          };
        };
        case (#kw "jb") {
          next();
          do ? { make(#jb(def("anon", false)!), l) };
        };
        case _ expected("a value");
      };
    };

    // ---- statements ----

    // `: whole`, `: Player` or `: phys.Ball`, or nothing.
    func hint() : ??Ast.Hint {
      if (not accept(#sym ":")) return ?null;
      let l = line();
      do ? {
        switch (peek()) { case (#id _) {}; case _ expected<()>("a type")! };
        let name = ident()!;
        if (accept(#sym ".")) ?{ of_ = ?name; name = ident()!; line = l } else ?{ of_ = null; name; line = l };
      };
    };
    // `(a, b: whole = 1)`: names, with a hint and a default, or null, for each.
    func signature() : ?([Text], [?Expr], [var ?Ast.Hint]) {
      do ? {
        let params = List.empty<Text>();
        let defaults = List.empty<?Expr>();
        let hints = List.empty<?Ast.Hint>();
        expect(#sym "(")!;
        ignore list(")", func() : ?() = do ? {
          let l = line();
          let name = ident()!;
          for (x in List.values params) if (x == name) return failAt("'" # name # "' is listed twice", l);
          List.add(hints, hint()!);
          let value : ?Expr = if (accept(#sym "=")) ?(expr()!) else null;
          if (isNull value) for (d in List.values defaults) if (not isNull d) return failAt("'" # name # "' needs a default too, because it comes after one", l);
          List.add(params, name);
          List.add(defaults, value);
        })!;
        (List.toArray params, List.toArray defaults, List.toVarArray hints);
      };
    };
    func finish(name : Text, line : Ast.Line, (params, defaults, hints) : ([Text], [?Expr], [var ?Ast.Hint]), returns : ?Ast.Hint, body : [Stmt], is : { #jb; #shader; #mint }) : Ast.Def {
      ids.n += 1;
      var least = 0;
      for (d in defaults.values()) if (isNull d) least += 1;
      let mint_ : ?Ast.Kind = if (is == #mint) ?{ id = ids.n; name; fields = params; var wants = [] } else null;
      { id = ids.n; name; params; defaults; least; hints; var returns = returns; body; line; mint_; shader = is == #shader; var vars = null; var gives = null };
    };
    // Parses `(params) body bj`; `jb` and any name are already consumed.
    func def(name : Text, shader : Bool) : ?Ast.Def {
      let l = line();
      do ? {
        let sig = signature()!;
        let returns = hint()!;
        if shader expect(#kw "jb")!;
        inside += 1;
        let body = block()!;
        inside -= 1;
        expect(#kw "bj")!;
        finish(name, l, sig, returns, body, if shader #shader else #jb);
      };
    };

    func atEnd() : Bool {
      switch (peek()) {
        case (#nl or #eof or #kw "bj") true;
        case _ false;
      };
    };

    func block() : ?[Stmt] {
      nested(
        func() : ?[Stmt] {
          do ? {
            let out = List.empty<Stmt>();
            skipNl();
            label go loop {
              switch (peek()) {
                case (#eof or #kw "bj") break go;
                case _ {};
              };
              List.add(out, launched()!);
              if (not atEnd()) return expected("end of line");
              skipNl();
            };
            List.toArray(out);
          };
        }
      );
    };

    // `jb ... bj`, the body of everything that has one.
    func jbbj() : ?[Stmt] {
      do ? {
        expect(#kw "jb")!;
        inside += 1;
        let body = block()!;
        inside -= 1;
        expect(#kw "bj")!;
        body;
      };
    };

    // Accepts `t` even if it starts a later line, so `fade` and `cooked`
    // can follow `bj` on the same line or the next.
    func acceptLater(t : Ast.Token) : Bool {
      let start = p;
      skipNl();
      if (accept t) return true;
      p := start;
      false;
    };

    // `ape` is already consumed.
    func ape() : ?Ast.StmtKind {
      do ? {
        let cond = expr()!;
        let yes = jbbj()!;
        if (acceptLater(#kw "fade")) {
          let l = line();
          if (accept(#kw "ape")) {
            #ape(cond, yes, [statement(nested(ape)!, l, false)]);
          } else #ape(cond, yes, jbbj()!);
        } else #ape(cond, yes, []);
      };
    };

    func statement(s : Ast.StmtKind, line : Ast.Line, launch : Bool) : Stmt { { s; line; launch; var v = null; var t = #none; var fixed = false } };
    func stmt() : ?Stmt { let l = line(); do ? { statement(kind(l)!, l, false) } };
    func kind(l : Ast.Line) : ?Ast.StmtKind {
      do ? {
        let named = p + 1 < toks.size() and (
          switch (toks[p + 1].t) { case (#id _) true; case _ false }
        );
        switch (peek()) {
          case (#kw "allin") {
            next();
            let name = ident()!;
            let h = hint()!;
            expect(#sym "=")!;
            #allin { name; var hint = h; x = expr()! };
          };
          case (#kw "rotate") {
            next();
            let target = postfix()!;
            let op : ?Ast.Op = switch (peek()) {
              case (#sym "+=") ?#add;
              case (#sym "-=") ?#sub;
              case (#sym "*=") ?#mul;
              case (#sym "/=") ?#div;
              case (#sym "//=") ?#whole;
              case (#sym "%=") ?#mod;
              case (#sym "&=") ?#band;
              case (#sym "|=") ?#bor;
              case (#sym "^=") ?#bxor;
              case (#sym "<<=") ?#shl;
              case (#sym ">>=") ?#shr;
              case _ null;
            };
            if (op == null) expect(#sym "=")! else next();
            let v = expr()!;
            switch (target.e) {
              case (#name x) #rotate(x, op, v);
              case (#index(a, i)) #rotateAt(a, i, op, v);
              case _ return failAt("can only rotate a name or an index", l);
            };
          };
          case (#kw "shill") { next(); #shill(expr()!) };
          case (#kw "cashout") {
            next();
            #cashout(if (atEnd()) null else ?(expr()!));
          };
          case (#kw "ape") { next(); ape()! };
          case (#kw "hodl") {
            next();
            let cond = expr()!;
            #hodl(cond, jbbj()!);
          };
          case (#kw "airdrop") {
            next();
            let name = ident()!;
            expect(#kw "in")!;
            let xs = expr()!;
            #airdrop(name, xs, jbbj()!);
          };
          case (#kw "degen") {
            next();
            let body = jbbj()!;
            if (not acceptLater(#kw "cooked")) return expected("'cooked'");
            let name = ident()!;
            #degen(body, name, jbbj()!);
          };
          case (#kw "dyor") {
            next();
            let cond = expr()!;
            #dyor(cond, if (accept(#sym ",")) ?(expr()!) else null);
          };
          case (#kw "fork") {
            if (inside > 0) return failAt("fork only works at the top level", l);
            next();
            let name = switch (peek()) { case (#str s) s; case _ expected<Text>("a module name in quotes")! };
            next();
            let as_ : ?Text = if (accept(#kw "as")) ?(ident()!) else null;
            let trust = List.empty<Text>();
            if (accept(#kw "trust")) loop { List.add(trust, ident()!) } while (accept(#sym ","));
            #fork { name; as_; trust = List.toArray trust };
          };
          case (#kw "mint") {
            next();
            let name = ident()!;
            if (isType name) return failAt("'" # name # "' is already a type", l);
            #mint(finish(name, l, signature()!, null, [], #mint));
          };
          case (#kw "shader") {
            if (inside > 0) return failAt("shader only works at the top level", l);
            next();
            #def(def(ident()!, true)!);
          };
          case (#kw "paperhands") { next(); #paperhands };
          case (#kw "btfd") { next(); #btfd };
          case (#kw "jb") {
            if (named) {
              next();
              #def(def(ident()!, false)!);
            } else #expr(expr()!);
          };
          case _ #expr(expr()!);
        };
      };
    };
    // `launch` goes in front of an allin, a named jb, a mint or a shader.
    func launched() : ?Stmt {
      let l = line();
      if (peek() != #kw "launch") return stmt();
      if (inside > 0) return failAt("launch only works at the top level", l);
      next();
      do ? {
        let twice = peek() == #kw "launch";
        let s = if twice launched()!.s else kind(l)!;
        switch s { case (#allin _ or #def _ or #mint _) statement(s, l, true); case _ failAt<Stmt>("launch needs an allin, a named jb, a mint or a shader", l)! };
      };
    };

    func isNull(x : ?Expr) : Bool { switch x { case null true; case _ false } };

    switch (block()) {
      case null #err error;
      case (?prog) {
        if (peek() == #eof) return #ok prog;
        ignore expected<()>("a statement");
        #err error;
      };
    };
  };
};
