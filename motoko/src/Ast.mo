import List "mo:core/List";
import Map "mo:core/Map";
import Set "mo:core/Set";

module {
  /// Where something is. file is "" for the main program, and lines in a module say so.
  public type Line = { n : Nat; file : Text };

  public type Token = {
    #num : Int;
    #dec : Float;
    #str : Text;
    #id : Text;
    #kw : Text;
    #sym : Text;
    #nl;
    #eof;
  };
  public type Tok = { t : Token; line : Line };

  // #div is / and always gives a decimal. #whole is //.
  public type Op = { #add; #sub; #mul; #div; #whole; #mod; #band; #bor; #bxor; #shl; #shr; #eq; #ne; #lt; #le; #gt; #ge };

  // t: what's known about it before running. See Check.mo.
  public type Expr = { e : ExprKind; line : Line; var t : Ty };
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
    #index : (Expr, Expr); // a.b is a["b"]
    #call : (Expr, [Expr]);
  };

  /// A hint as it's written: `: whole`, `: Player` or `: phys.Ball`.
  public type Hint = { of_ : ?Text; name : Text; line : Line };
  /// What it turned out to mean.
  public type Want = { #whole; #decimal; #num; #str; #bool; #list; #bag; #wholes; #decimals; #bytes; #coin : Kind };
  public type Ty = { #none; #any; #whole; #small; #decimal; #bool; #wholes; #decimals; #bytes; #coin : Kind };
  public type Var = { hint : ?Want; var t : Ty };

  /// The type a mint makes.
  public type Kind = { id : Nat; name : Text; fields : [Text]; var wants : [?Want] };

  public type Def = {
    id : Nat;
    name : Text;
    params : [Text];
    defaults : [?Expr];
    least : Nat; // how many arguments it needs
    hints : [var ?Hint];
    var returns : ?Hint;
    body : [Stmt];
    line : Line;
    mint_ : ?Kind;
    shader : Bool;
    // Filled in by Check.mo.
    var vars : ?[Var];
    var gives : ?Want;
  };

  public type Stmt = { s : StmtKind; line : Line; launch : Bool; var v : ?Var; var t : Ty; var fixed : Bool };
  public type StmtKind = {
    #allin : { name : Text; var hint : ?Hint; x : Expr };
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
    #mint : Def;
    #fork : { name : Text; as_ : ?Text; trust : [Text] };
    #expr : Expr;
  };

  /// A program or a module it forks.
  public type File = {
    name : Text;
    ast : [Stmt];
    own : Set.Set<Text>; // the names it makes
    launched : Set.Set<Text>;
    launches : List.List<Text>; // the same, in order
    direct : List.List<File>; // files whose names it can use
    aliases : Map.Map<Text, File>;
    nicknames : List.List<Text>; // the same names, in order
    forks : List.List<(Stmt, File)>;
    rights : ?Set.Set<Text>; // host builtins it may use, or null for all
    made : Map.Map<Text, List.List<Stmt>>; // what makes each name
    var rotated : Set.Set<Text>;
    globals : Map.Map<Text, Global>;
    var ran : Bool;
  };
  public type Global = { var v : Value; hint : ?Want };

  // Locals are a linked list, so entering and leaving a block costs nothing
  // and closures just keep a pointer.
  public type Env = ?Slot;
  public type Slot = { name : Text; var v : Value; hint : ?Want; next : Env };

  // id: tells apart two lists with the same things in them.
  public type Value = {
    #num : Int;
    #dec : Float;
    #str : (Text, Nat); // text and its length in chars
    #bool : Bool;
    #rekt;
    #list : { id : Nat; xs : List.List<Value> };
    #bag : { id : Nat; m : Map.Map<Text, Value> };
    #wholes : { id : Nat; a : [var Int] };
    #decimals : { id : Nat; a : [var Float] };
    #bytes : { id : Nat; a : [var Nat8] };
    #coin : { id : Nat; kind : Kind; v : [var Value] };
    #fork : File;
    #jb : { id : Nat; def : Def; env : Env; file : File };
    #native : Native;
  };
  public type Native = { name : Text; arity : Nat; run : ([Value], Line) -> ?Value };
};
