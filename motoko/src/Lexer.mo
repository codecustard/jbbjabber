import Char "mo:core/Char";
import List "mo:core/List";
import Nat "mo:core/Nat";
import Nat32 "mo:core/Nat32";
import Text "mo:core/Text";
import Ast "Ast";

module {
  public type Result = { #ok : [Ast.Tok]; #err : Text };

  func isKeyword(w : Text) : Bool {
    switch w {
      case ("jb" or "bj" or "allin" or "rotate" or "shill" or "cashout") true;
      case ("airdrop" or "in" or "degen" or "cooked") true;
      case ("ape" or "fade" or "hodl" or "paperhands" or "btfd" or "dyor") true;
      case ("and" or "or" or "not" or "bullish" or "bearish" or "rekt") true;
      case _ false;
    };
  };

  func isDigit(c : Char) : Bool { c >= '0' and c <= '9' };
  func isWord(c : Char) : Bool {
    isDigit(c) or (c >= 'a' and c <= 'z') or (c >= 'A' and c <= 'Z') or c == '_';
  };

  public func lex(src : Text) : Result {
    let cs = Text.toArray(src);
    let n = cs.size();
    let out = List.empty<Ast.Tok>();
    // Newlines end statements, except directly inside ( ), [ ] or { }.
    let nest = List.empty<{ #paren; #block }>();
    var i = 0;
    var line = 1;

    func add(t : Ast.Token) { List.add(out, { t; line }) };
    func bad(msg : Text) : Result {
      #err("bad tokenomics: " # msg # " (line " # Nat.toText(line) # ")");
    };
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

    while (i < n) {
      let c = cs[i];
      if (c == '\n') {
        if (not inParen()) add(#nl);
        line += 1;
        i += 1;
      } else if (c == ';') {
        add(#nl);
        i += 1;
      } else if (c == ' ' or c == '\t' or c == '\r') {
        i += 1;
      } else if (isDigit(c)) {
        let start = i;
        var v : Int = 0;
        while (i < n and isDigit(cs[i])) {
          if (i - start : Nat >= 77) return bad("number too bullish");
          v := v * 10 + Nat32.toNat(Char.toNat32(cs[i]) - 48);
          i += 1;
        };
        if (i < n and isWord(cs[i])) return bad("names can't start with a digit");
        add(#num v);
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
        let buf = List.empty<Char>();
        label str loop {
          if (i >= n or cs[i] == '\n') return bad("string never closed");
          let d = cs[i];
          i += 1;
          if (d == '\"') break str;
          if (d == '\\') {
            if (i >= n) return bad("string never closed");
            List.add(
              buf,
              switch (cs[i]) {
                case 'n' '\n';
                case 't' '\t';
                case '\"' '\"';
                case '\\' '\\';
                case _ return bad("unknown escape \\" # Char.toText(cs[i]));
              },
            );
            i += 1;
          } else List.add(buf, d);
        };
        add(#str(Text.fromIter(List.values(buf))));
      } else {
        let two = if (i + 1 < n) slice(i, i + 2) else "";
        if (two == "//") {
          let whole = i + 2 < n and cs[i + 2] == '=';
          add(#sym(if whole "//=" else "//"));
          i += if whole 3 else 2;
        } else switch two {
          case ("==" or "!=" or "<=" or ">=" or "+=" or "-=" or "*=" or "/=" or "%=") { add(#sym two); i += 2 };
          case _ {
            switch c {
              case ('(' or '[' or '{') { List.add(nest, #paren) };
              case (')' or ']' or '}') { if (inParen()) ignore List.removeLast(nest) };
              case ('+' or '-' or '*' or '/' or '%' or '<' or '>' or '=' or ',' or ':') {};
              case _ return bad("no idea what '" # Char.toText(c) # "' is");
            };
            add(#sym(Char.toText c));
            i += 1;
          };
        };
      };
    };
    add(#nl);
    add(#eof);
    #ok(List.toArray(out));
  };
};
