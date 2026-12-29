// Generated from tests/cases.json by tests/to-motoko.js. Edit the cases, not this.
import Debug "mo:core/Debug";
import Runtime "mo:core/Runtime";
import Jbbj "../src/Jbbj";

var count = 0;

func check(code : Text, output : Text, error : ?Text) {
  let r = Jbbj.run(code, "gm", 20_000, func() = false);
  if (r.output != output or r.error != error) {
    Runtime.trap("FAIL\n" # code # "\nwant " # debug_show (output, error) # "\ngot  " # debug_show (r.output, r.error));
  };
  count += 1;
};

// arithmetic and precedence
check("shill 1 + 2 * 3 - 4 // 2", "5", null);
check("shill (1 + 2) * -3", "-9", null);
check("shill 10 - 3 - 2", "5", null);
check("shill 7 % 4", "3", null);
check("shill 1 < 2 and not 2 < 1", "bullish", null);
check("shill bearish and nope", "bearish", null);
check("shill bullish or nope", "bullish", null);
check("shill 1 == \"1\"", "bearish", null);

// strings
check("shill \"gm \" + 5 + rekt", "gm 5rekt", null);
check("shill \"a\\\"b\\\\\\n\\tc\"", "a\"b\\\n\tc", null);
check("shill len(\"héy\")", "3", null);
check("shill \"abc\"[1]", "b", null);
check("shill slice(\"abcdef\", 1, 3) + slice(\"ab\", -5, 99)", "bcab", null);
check("shill ord(\"A\"); shill chr(66)", "65\nB", null);
check("shill num(\"-42\") + 1; shill num(\"x\")", "-41\nrekt", null);
check("shill join([\"a\", 1, bullish], \"-\")", "a-1-bullish", null);
check("shill input()", "gm", null);
check("shill type(1) + type(\"\") + type([]) + type(bag()) + type(len) + type(rekt) + type(bullish)", "numstrlistbagjbrektbool", null);

// variables, blocks, scope
check("allin x = 1; ape bullish jb allin x = 2; shill x bj; shill x", "2\n1", null);
check("allin x = 1; ape bullish jb rotate x = 2 bj; shill x", "2", null);
check("nfa hi there\nshill 1 nfa trailing", "1", null);
check("ape 1 > 2 jb shill 1 bj fade ape 2 > 2 jb shill 2 bj fade jb shill 3 bj", "3", null);
check("ape bullish jb shill 1 bj\nshill 2", "1\n2", null);

// loops
check("allin i = 0; hodl bullish jb; rotate i = i + 1; ape i == 2 jb btfd bj; ape i > 3 jb paperhands bj; shill i; bj", "1\n3", null);
check("jb f() hodl bullish jb; hodl bullish jb cashout 7 bj bj bj; shill f()", "7", null);

// functions
check("jb fib(n) ape n < 2 jb cashout n bj; cashout fib(n - 1) + fib(n - 2) bj; shill fib(12)", "144", null);
check("jb a(n) ape n == 0 jb cashout \"even\" bj; cashout b(n - 1) bj\njb b(n) ape n == 0 jb cashout \"odd\" bj; cashout a(n - 1) bj\nshill a(7)", "odd", null);
check("jb f() jb g(n) ape n == 0 jb cashout 0 bj; cashout n + g(n - 1) bj; cashout g(4) bj; shill f()", "10", null);
check("jb mk() allin n = 0; cashout jb () rotate n = n + 1; cashout n bj bj; allin a = mk(); allin b = mk(); a(); a(); shill [a(), b()]", "[3, 1]", null);
check("jb f() bj; shill f()", "rekt", null);
check("shill (jb (x)\n  allin y = x\n  cashout y * 2\nbj)(4)", "8", null);

// lists and bags
check("allin a = [1,\n  2,\n  3]; rotate a[1] = \"x\"; push(a, [4]); shill a; shill pop(a)[0]; shill len(a)", "[1, \"x\", 3, [4]]\n4\n3", null);
check("allin b = bag(); rotate b[\"z\"] = 1; rotate b[\"a\"] = 2; shill b; shill b[\"no\"]; dump(b, \"a\"); shill keys(b); shill has(b, \"a\")", "{a: 2, z: 1}\nrekt\n[\"z\"]\nbearish", null);
check("allin a = []; push(a, a); shill len(str(a)) > 0", "bullish", null);
check("allin b = {\"a\": 1,\n  \"b\": [2]}; shill b; shill {}; shill {\"x\": {\"y\": 3}}[\"x\"][\"y\"]", "{a: 1, b: [2]}\n{}\n3", null);
check("allin x = 10; rotate x += 5; rotate x *= 2; rotate x -= 6; rotate x //= 5; rotate x %= 3; shill x", "1", null);
check("allin a = [1, 2]; rotate a[1] += 5; allin b = {\"k\": \"v\"}; rotate b[\"k\"] += \"!\"; shill a; shill b", "[1, 7]\n{k: \"v!\"}", null);

// airdrop
check("airdrop x in [1, \"a\"] jb shill x bj", "1\na", null);
check("airdrop i in 3 jb shill i bj; airdrop i in 0 jb shill i bj; airdrop i in -2 jb shill i bj", "0\n1\n2", null);
check("airdrop k in {\"b\": 1, \"a\": 2} jb shill k bj; airdrop c in \"hé\" jb shill c bj", "a\nb\nh\né", null);
check("airdrop i in 9 jb\n ape i == 1 jb btfd bj\n ape i == 3 jb paperhands bj\n shill i\nbj", "0\n2", null);
check("jb f(xs) airdrop x in xs jb ape x > 1 jb cashout x bj bj bj; shill f([1, 5, 9])", "5", null);
check("allin fs = []; airdrop i in 3 jb push(fs, jb () cashout i bj) bj; shill fs[0]() + fs[2]()", "2", null);
check("allin b = {\"a\": 1}; airdrop k in b jb rotate b[k + k] = 1 bj; shill len(b)", "2", null);

// degen / cooked
check("degen jb shill 1 // 0 bj cooked why jb shill \"ngmi: \" + why bj; shill \"alive\"", "ngmi: rugged: divided by zero (line 1)\nalive", null);
check("degen jb shill 1 bj cooked e jb shill 2 bj", "1", null);
check("degen jb dyor bearish, \"nope\" bj cooked e jb shill e bj", "dyor failed: nope (line 1)", null);
check("degen jb degen jb x bj cooked e jb y bj bj cooked e jb shill e bj", "rugged: 'y' was never real (line 1)", null);
check("jb f() degen jb cashout 4 bj cooked e jb bj; bj; shill f()", "4", null);
check("jb f() cashout f() bj; degen jb f() bj cooked e jb shill \"ok\" bj; jb g(n) ape n == 0 jb cashout 0 bj; cashout g(n - 1) bj; shill g(50)", "ok\n0", null);

// strings, part two
check("shill upper(\"gm\") + lower(\"GN\")", "GMgn", null);
check("shill split(\"a,b,,c\", \",\"); shill split(\"\", \",\")", "[\"a\", \"b\", \"\", \"c\"]\n[\"\"]", null);
check("shill find(\"héllo\", \"llo\"); shill find(\"abc\", \"z\"); shill find(\"abc\", \"abc\"); shill find(\"\", \"a\")", "2\nrekt\n0\nrekt", null);
check("shill split(\"a,\", \",\")", "[\"a\", \"\"]", null);

// selling the top
check("shill 1; cashout 500; shill 2", "1\nsold at 500. then it pumped.", null);
check("shill 1; cashout; shill 2", "1", null);

// runtime errors
check("degen jb hodl bullish jb bj bj cooked e jb shill \"escaped\" bj", "", ?"out of liquidity (line 1)");
check("airdrop x in bullish jb bj", "", ?"rugged: can't airdrop to a bool (line 1)");
check("shill {1: 2}", "", ?"rugged: bag key needs a str, got num (line 1)");
check("split(\"a\", \"\")", "", ?"rugged: split needs a separator (line 1)");
check("shill 1\nshill x", "1", ?"rugged: 'x' was never real (line 2)");
check("rotate x = 1", "", ?"rugged: can't rotate 'x', you never went allin (line 1)");
check("shill 1 // 0", "", ?"rugged: divided by zero (line 1)");
check("shill [1][1]", "", ?"rugged: index 1 but there's only 1 (line 1)");
check("shill 1 + []", "", ?"rugged: can't do that with num and list (line 1)");
check("ape 1 jb bj", "", ?"rugged: ape needs bullish or bearish, got num (line 1)");
check("len()", "", ?"rugged: len takes 1 args, got 0 (line 1)");
check("5(1)", "", ?"rugged: can't call a num (line 1)");
check("dyor 1 > 2, \"math\"", "", ?"dyor failed: math (line 1)");
check("paperhands", "", ?"rugged: paperhands/btfd outside a loop");
check("hodl bullish jb bj", "", ?"out of liquidity (line 1)");
check("jb f() cashout f() bj; f()", "", ?"overleveraged: too much recursion (line 1)");
check("allin x = 3; hodl bullish jb rotate x = x * x bj", "", ?"rugged: number too bullish (line 1)");
check("allin x = \"aa\"; hodl bullish jb rotate x = x + x bj", "", ?"rugged: string too long (line 1)");

// syntax errors
check("degen jb shill 1 bj", "", ?"bad tokenomics: expected 'cooked', got end of line (line 1)");
check("cooked", "", ?"bad tokenomics: expected a value, got 'cooked' (line 1)");
check("airdrop x xs jb bj", "", ?"bad tokenomics: expected 'in', got 'xs' (line 1)");
check("ape bullish shill 1 bj", "", ?"bad tokenomics: expected 'jb', got 'shill' (line 1)");
check("ape bullish jb shill 1", "", ?"bad tokenomics: expected 'bj', got end of file (line 1)");
check("ape bearish jb\nbj\n\nfade jb\n  shill 2\nbj", "2", null);
check("ape bearish jb bj\nshill 1", "1", null);
check("shill \"oops", "", ?"bad tokenomics: string never closed (line 1)");
check("shill 1 2", "", ?"bad tokenomics: expected end of line, got 2 (line 1)");
check("\n\nape bullish jb\nshill 1", "", ?"bad tokenomics: expected 'bj', got end of file (line 4)");
check("bj", "", ?"bad tokenomics: expected a statement, got 'bj' (line 1)");
check("shill @", "", ?"bad tokenomics: no idea what '@' is (line 1)");
check("rotate 1 = 2", "", ?"bad tokenomics: can only rotate a name or an index (line 1)");

// division
check("shill 7 // 2; shill -7 // 2; shill 7 // -2; shill -7 % 2; shill 2 + 9 // 2 * 2; shill 1 // 5", "3\n-3\n-3\n-1\n10\n0", null);
check("shill 123456789012345678901234567890 // 10; allin xs = [5, 9]; rotate xs[1] //= 2; shill xs[3 // 2]", "12345678901234567890123456789\n4", null);
check("shill \"a\" // 2", "", ?"rugged: can't do that with str and num (line 1)");

Debug.print(debug_show count # " tests passed. wagmi");
