import List "mo:core/List";
import Int "mo:core/Int";
import Nat "mo:core/Nat";
import Text "mo:core/Text";
import Ast "Ast";

module {
  type Expr = Ast.Expr;
  type Stmt = Ast.Stmt;

  public type Result = { #ok : [Stmt]; #err : Text };

  let maxNesting = 60;

  // Recursive descent. Every rule returns null on failure and leaves the
  // message in `error`; `!` inside `do ? {}` passes the null upward.
  public func parse(toks : [Ast.Tok]) : Result {
    var p = 0;
    var depth = 0;
    var error = "";

    func peek() : Ast.Token { toks[p].t };
    func line() : Nat { toks[p].line };
    func next() { if (p + 1 < toks.size()) p += 1 };

    func show(t : Ast.Token) : Text {
      switch t {
        case (#num v) Int.toText v;
        case (#str _) "a string";
        case (#id s or #kw s or #sym s) "'" # s # "'";
        case (#nl) "end of line";
        case (#eof) "end of file";
      };
    };
    func failAt<T>(msg : Text, l : Nat) : ?T {
      error := "bad tokenomics: " # msg # " (line " # Nat.toText(l) # ")";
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

    // ---- expressions, loosest binding first ----

    func expr() : ?Expr { nested(orExpr) };

    func orExpr() : ?Expr {
      do ? {
        var a = andExpr()!;
        while (peek() == #kw "or") {
          let l = line();
          next();
          a := { e = #or_(a, andExpr()!); line = l };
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
          a := { e = #and_(a, notExpr()!); line = l };
        };
        a;
      };
    };
    func notExpr() : ?Expr {
      let l = line();
      if (accept(#kw "not")) {
        do ? { { e = #not_(nested(notExpr)!); line = l } };
      } else compare();
    };
    func compare() : ?Expr {
      do ? {
        let a = sum()!;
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
            { e = #bin(o, a, sum()!); line = l };
          };
        };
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
          a := { e = #bin(op, a, product()!); line = l };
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
            case (#sym "//") #div;
            case (#sym "/") return failAt("this version has no decimals, so use // to divide", line());
            case (#sym "%") #mod;
            case _ break go;
          };
          let l = line();
          next();
          a := { e = #bin(op, a, unary()!); line = l };
        };
        a;
      };
    };
    func unary() : ?Expr {
      let l = line();
      if (accept(#sym "-")) {
        do ? { { e = #neg(nested(unary)!); line = l } };
      } else postfix();
    };
    func postfix() : ?Expr {
      do ? {
        var a = primary()!;
        label go loop {
          let l = line();
          if (accept(#sym "(")) {
            a := { e = #call(a, exprs(")")!); line = l };
          } else if (accept(#sym "[")) {
            let i = expr()!;
            expect(#sym "]")!;
            a := { e = #index(a, i); line = l };
          } else break go;
        };
        a;
      };
    };
    func exprs(close : Text) : ?[Expr] {
      do ? {
        let xs = List.empty<Expr>();
        if (not accept(#sym close)) {
          loop {
            List.add(xs, expr()!);
          } while (accept(#sym ","));
          expect(#sym close)!;
        };
        List.toArray(xs);
      };
    };
    func primary() : ?Expr {
      let l = line();
      func lit(v : Ast.Value) : ?Expr { next(); ?{ e = #lit v; line = l } };
      switch (peek()) {
        case (#num v) lit(#num v);
        case (#str s) lit(#str(s, s.size()));
        case (#kw "bullish") lit(#bool true);
        case (#kw "bearish") lit(#bool false);
        case (#kw "rekt") lit(#rekt);
        case (#id s) { next(); ?{ e = #name s; line = l } };
        case (#sym "(") {
          next();
          do ? { let e = expr()!; expect(#sym ")")!; e };
        };
        case (#sym "[") {
          next();
          do ? { { e = #list(exprs("]")!); line = l } };
        };
        case (#sym "{") {
          next();
          do ? {
            let kvs = List.empty<(Expr, Expr)>();
            if (not accept(#sym "}")) {
              loop {
                let k = expr()!;
                expect(#sym ":")!;
                List.add(kvs, (k, expr()!));
              } while (accept(#sym ","));
              expect(#sym "}")!;
            };
            { e = #bag(List.toArray(kvs)); line = l };
          };
        };
        case (#kw "jb") {
          next();
          do ? { { e = #jb(def("anon")!); line = l } };
        };
        case _ expected("a value");
      };
    };

    // ---- statements ----

    // Parses `(params) body bj`; `jb` and any name are already consumed.
    func def(name : Text) : ?Ast.Def {
      do ? {
        expect(#sym "(")!;
        let params = List.empty<Text>();
        if (not accept(#sym ")")) {
          loop { List.add(params, ident()!) } while (accept(#sym ","));
          expect(#sym ")")!;
        };
        let body = block()!;
        expect(#kw "bj")!;
        { name; params = List.toArray(params); body };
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
              List.add(out, stmt()!);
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
        let body = block()!;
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
            #ape(cond, yes, [{ s = nested(ape)!; line = l }]);
          } else #ape(cond, yes, jbbj()!);
        } else #ape(cond, yes, []);
      };
    };

    func stmt() : ?Stmt {
      do ? {
        let l = line();
        let named = p + 1 < toks.size() and (
          switch (toks[p + 1].t) { case (#id _) true; case _ false }
        );
        let s : Ast.StmtKind = switch (peek()) {
          case (#kw "allin") {
            next();
            let name = ident()!;
            expect(#sym "=")!;
            #allin(name, expr()!);
          };
          case (#kw "rotate") {
            next();
            let target = postfix()!;
            let op : ?Ast.Op = switch (peek()) {
              case (#sym "+=") ?#add;
              case (#sym "-=") ?#sub;
              case (#sym "*=") ?#mul;
              case (#sym "//=") ?#div;
              case (#sym "/=") return failAt("this version has no decimals, so use // to divide", line());
              case (#sym "%=") ?#mod;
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
          case (#kw "paperhands") { next(); #paperhands };
          case (#kw "btfd") { next(); #btfd };
          case (#kw "jb") {
            if (named) {
              next();
              #def(def(ident()!)!);
            } else #expr(expr()!);
          };
          case _ #expr(expr()!);
        };
        { s; line = l };
      };
    };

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
