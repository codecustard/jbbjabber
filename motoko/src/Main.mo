import IC "mo:core/InternetComputer";
import Jbbj "Jbbj";

persistent actor {
  public type Report = {
    output : Text;
    error : ?Text;
    steps : Nat; // jbbj steps
    instructions : Nat64; // Wasm instructions it took to run them
  };

  let liquidity = 1_000_000;

  // Queries get 5B instructions. Stop early so the caller sees a jbbj error
  // instead of a trap.
  func broke() : Bool { IC.performanceCounter(0) > 3_500_000_000 };

  func report(code : Text, input : Text) : Report {
    var r : Jbbj.Outcome = { output = ""; error = null; steps = 0 };
    let instructions = IC.countInstructions(func() { r := Jbbj.run(code, input, liquidity, broke) });
    { r with instructions };
  };

  /// Run a jbbj program.
  public query func run(code : Text) : async Report { report(code, "") };

  /// Same, but the program can read `input()`. This is how CloudyO will plug in.
  public query func runWith(code : Text, input : Text) : async Report { report(code, input) };
};
