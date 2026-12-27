import List "mo:core/List";
import Map "mo:core/Map";

module {
  public type Token = {
    #num : Int;
    #str : Text;
    #id : Text;
    #kw : Text;
    #sym : Text;
    #nl;
    #eof;
  };
  public type Tok = { t : Token; line : Nat };

  public type Op = { #add; #sub; #mul; #div; #mod; #eq; #ne; #lt; #le; #gt; #ge };

  public type Expr = { e : ExprKind; line : Nat };
  public type ExprKind = {
    #lit : Value;
    #name : Text;
    #list : [Expr];
    #bag : [(Expr, Expr)];
    #jb : Def;
    #neg : Expr;
    #not_ : Expr;
    #and_ : (Expr, Expr);
    #or_ : (Expr, Expr);
    #bin : (Op, Expr, Expr);
    #index : (Expr, Expr);
    #call : (Expr, [Expr]);
  };

  public type Def = { name : Text; params : [Text]; body : [Stmt] };

  public type Stmt = { s : StmtKind; line : Nat };
  public type StmtKind = {
    #allin : (Text, Expr);
    #rotate : (Text, ?Op, Expr); // the op is set for += and friends
    #rotateAt : (Expr, Expr, ?Op, Expr);
    #shill : Expr;
    #cashout : ?Expr;
    #ape : (Expr, [Stmt], [Stmt]);
    #hodl : (Expr, [Stmt]);
    #airdrop : (Text, Expr, [Stmt]);
    #degen : ([Stmt], Text, [Stmt]);
    #dyor : (Expr, ?Expr);
    #paperhands;
    #btfd;
    #def : Def;
    #expr : Expr;
  };

  // Locals are a linked list, so entering and leaving a block costs nothing
  // and closures just keep a pointer.
  public type Env = ?Slot;
  public type Slot = { name : Text; var v : Value; next : Env };

  public type Value = {
    #num : Int;
    #str : (Text, Nat); // text and its length in chars
    #bool : Bool;
    #rekt;
    #list : List.List<Value>;
    #bag : Map.Map<Text, Value>;
    #jb : { def : Def; env : Env };
    #native : Native;
  };
  public type Native = { name : Text; arity : Nat; run : ([Value], Nat) -> ?Value };
};
