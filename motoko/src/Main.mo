import IC "mo:core/InternetComputer";
import Time "mo:core/Time";
import Jbbj "Jbbj";

persistent actor {
  public type Report = {
    output : Text;
    error : ?Text;
    trail : [(Text, Text)]; // the calls that led to the error, innermost first, and their lines
    steps : Nat; // JBBJabber steps
    instructions : Nat64; // Wasm instructions it took to run them
  };

  let liquidity = 1_000_000;

  // Queries get 5B instructions. Stop early so the caller sees a JBBJabber error
  // instead of a trap.
  func broke() : Bool { IC.performanceCounter(0) > 3_500_000_000 };

  func report(code : Text, input : Text, modules : [(Text, Text)]) : Report {
    var r : Jbbj.Outcome = { output = ""; error = null; trail = []; steps = 0 };
    let host = { modules; natives = []; seed = Time.now() };
    let instructions = IC.countInstructions(func() { r := Jbbj.runWith(code, input, liquidity, broke, host) });
    { r with instructions };
  };

  /// Run a JBBJabber program.
  public query func run(code : Text) : async Report { report(code, "", []) };

  /// Same, but the program can read `input()`.
  public query func runWith(code : Text, input : Text) : async Report { report(code, input, []) };

  /// Same, with modules for it to fork, as (name, code).
  public query func runAll(code : Text, input : Text, modules : [(Text, Text)]) : async Report { report(code, input, modules) };
};
