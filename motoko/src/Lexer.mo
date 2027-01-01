import Char "mo:core/Char";
import List "mo:core/List";
import Nat "mo:core/Nat";
import Nat32 "mo:core/Nat32";
import Text "mo:core/Text";
import Ast "Ast";
import Numbers "Numbers";

module {
  public type Result = { #ok : [Ast.Tok]; #err : Text };

  func isKeyword(w : Text) : Bool {
    switch w {
      case ("jb" or "bj" or "allin" or "rotate" or "shill" or "cashout") true;
      case ("airdrop" or "in" or "degen" or "cooked") true;
      case ("ape" or "fade" or "hodl" or "paperhands" or "btfd" or "dyor") true;
      case ("and" or "or" or "not" or "bullish" or "bearish" or "rekt") true;
      case ("fork" or "as" or "trust" or "launch" or "mint" or "shader") true;
      case _ false;
    };
  };

  func isDigit(c : Char) : Bool { c >= '0' and c <= '9' };
  func isWord(c : Char) : Bool {
    isDigit(c) or (c >= 'a' and c <= 'z') or (c >= 'A' and c <= 'Z') or c == '_';
  };

  /// file: the module this is, or "" for the main program.
  public func lex(src : Text, file : Text) : Result {
    let cs = Text.toArray(src);
    let n = cs.size();
    let out = List.empty<Ast.Tok>();
    // Newlines end statements, except directly inside ( ), [ ] or { }.
    let nest = List.empty<{ #paren; #block }>();
    var i = 0;
    var line : Ast.Line = { n = 1; file };
    var error = "";

    func add(t : Ast.Token) { List.add(out, { t; line }) };
    func bad<T>(msg : Text) : ?T {
      error := "bad tokenomics: " # msg # " (line " # Nat.toText(line.n) # (if (file == "") "" else " of " # file) # ")";
      null;
    };
    func at(j : Nat, c : Char) : Bool { j < n and cs[j] == c };
    func inParen() : Bool {
      let k = List.size(nest);
      k > 0 and List.at(nest, k - 1 : Nat) == #paren;
    };
    func slice(from : Nat, to : Nat) : Text {
      var j = from;
      Text.fromIter({
        next = func() : ?Char {
          if (j >= to) null else { j += 1; ?cs[j - 1 : Nat] };
        };
      });
    };

    // The rest of a string. A template also stops after a {.
    func string(template : Bool) : ?Text {
      let buf = List.empty<Char>();
      loop {
        if (i >= n or cs[i] == '\n') return bad("string never closed");
        let d = cs[i];
        i += 1;
        if (d == '\"' or (template and d == '{')) return ?Text.fromIter(List.values(buf));
        if (d == '\\') {
          if (i >= n) return bad("string never closed");
          List.add(
            buf,
            switch (cs[i]) {
              case 'n' '\n';
              case 't' '\t';
              case '\"' '\"';
              case '\\' '\\';
              case c {
                if (template and (c == '{' or c == '}')) c else return bad("unknown escape \\" # Char.toText c);
              };
            },
          );
          i += 1;
        } else List.add(buf, d);
      };
    };

    func number() : ?() {
      let start = i;
      var v = 0;
      func digits() : ?() {
        while (i < n and isDigit(cs[i])) {
          v := v * 10 + Nat32.toNat(Char.toNat32(cs[i]) - 48);
          i += 1;
          if (i - start : Nat > 77) return bad("number too bullish");
        };
        ?();
      };
      do ? {
        digits()!;
        var t : Ast.Token = #num v;
        if (at(i, '.') and i + 1 < n and isDigit(cs[i + 1])) {
          i += 1;
          let from = i;
          digits()!;
          t := #dec(Numbers.ratio(v, 10 ** (i - from : Nat)));
        };
        if (i < n and isWord(cs[i])) bad("names can't start with a digit")!;
        add t;
      };
    };

    // $"hp {x}" is short for ("hp " + (x) + "").
    func template() : ?() {
      do ? {
        i += 2;
        add(#sym "(");
        add(#str(string(true)!));
        while (at(i - 1, '{')) {
          while (at(i, ' ')) i += 1;
          if (at(i, '}')) bad("nothing between { and }")!;
          add(#sym "+");
          add(#sym "(");
          List.add(nest, #paren);
          let depth = List.size nest;
          run(depth)!;
          if (not at(i, '}')) bad("string never closed")!;
          while (List.size nest >= depth) ignore List.removeLast(nest);
          i += 1;
          add(#sym ")");
          add(#sym "+");
          add(#str(string(true)!));
        };
        add(#sym ")");
      };
    };

    // Everything up to the end, or in a template up to the } that closes it.
    func run(base : Nat) : ?() {
      while (i < n) {
        let c = cs[i];
        if (base > 0) {
          if (c == '}' and List.size nest <= base) return ?();
          if (c == '\n') return bad("string never closed");
        };
        if (c == '\n') {
          if (not inParen()) add(#nl);
          line := { n = line.n + 1; file };
          i += 1;
        } else if (c == ';') {
          add(#nl);
          i += 1;
        } else if (c == ' ' or c == '\t' or c == '\r') {
          i += 1;
        } else if (isDigit(c)) {
          if (number() == null) return null;
        } else if (isWord(c)) {
          let start = i;
          while (i < n and isWord(cs[i])) i += 1;
          let w = slice(start, i);
          if (w == "nfa") {
            // "not financial advice": comment to end of line
            while (i < n and cs[i] != '\n') i += 1;
          } else if (isKeyword(w)) {
            if (w == "jb") {
              List.add(nest, #block);
            } else if (w == "bj" and List.size(nest) > 0 and not inParen()) {
              ignore List.removeLast(nest);
            };
            add(#kw w);
          } else add(#id w);
        } else if (c == '\"') {
          i += 1;
          switch (string(false)) { case (?s) add(#str s); case null return null };
        } else if (c == '$' and at(i + 1, '\"')) {
          if (template() == null) return null;
        } else {
          let two = if (i + 1 < n) slice(i, i + 2) else "";
          switch two {
            case "//" {
              let more = at(i + 2, '=');
              add(#sym(if more "//=" else "//"));
              i += if more 3 else 2;
            };
            case ("<<" or ">>") {
              let more = at(i + 2, '=');
              add(#sym(if more two # "=" else two));
              i += if more 3 else 2;
            };
            case ("&=" or "|=" or "^=" or "==" or "!=" or "<=" or ">=" or "+=" or "-=" or "*=" or "/=" or "%=") {
              add(#sym two);
              i += 2;
            };
            case _ {
              switch c {
                case ('(' or '[' or '{') { List.add(nest, #paren) };
                case (')' or ']' or '}') { if (inParen()) ignore List.removeLast(nest) };
                case ('+' or '-' or '*' or '/' or '%' or '<' or '>' or '=' or ',' or ':' or '.' or '&' or '|' or '^' or '~') {};
                case _ return bad("no idea what '" # Char.toText(c) # "' is");
              };
              add(#sym(Char.toText c));
              i += 1;
            };
          };
        };
      };
      ?();
    };

    if (run(0) == null) return #err error;
    add(#nl);
    add(#eof);
    #ok(List.toArray(out));
  };
};
