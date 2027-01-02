// Generated from tests/cases.json by tests/to-motoko.js. Edit the cases, not this.
import Debug "mo:core/Debug";
import Map "mo:core/Map";
import Runtime "mo:core/Runtime";
import Text "mo:core/Text";
import Jbbj "../src/Jbbj";

var count = 0;
var failed = 0;

func check(code : Text, output : Text, error : ?Text, modules : [(Text, Text)], trail : ?[(Text, Text)]) {
  let kept = Map.empty<Text, Jbbj.Value>();
  func name(v : Jbbj.Value) : Text { switch v { case (#str(s, _)) s; case _ "" } };
  let r = Jbbj.runWith(code, "gm", 20_000, func() = false, {
    modules;
    natives = [
      { name = "save"; arity = 2; run = func(a, _) { Map.add(kept, Text.compare, name(a[0]), a[1]); ?#rekt } },
      { name = "load"; arity = 1; run = func(a, _) = switch (Map.get(kept, Text.compare, name(a[0]))) { case null ?#rekt; case v v } },
    ];
    seed = 1;
  });
  let path = switch trail { case null true; case (?t) t == r.trail };
  if (r.output != output or r.error != error or not path) {
    failed += 1;
    // One line at a time, because long ones get cut.
    Debug.print("FAIL " # debug_show (count + failed));
    for (line in Text.split(code, #char '\n')) Debug.print("  " # line);
    for (line in Text.split(r.output, #char '\n')) Debug.print("| " # line);
    Debug.print("! " # debug_show (r.error, r.trail));
  } else count += 1;
};

// arithmetic and precedence
check("shill 1 + 2 * 3 - 4 // 2", "5", null, [], null);
check("shill (1 + 2) * -3", "-9", null, [], null);
check("shill 10 - 3 - 2", "5", null, [], null);
check("shill 7 % 4", "3", null, [], null);
check("shill 1 < 2 and not 2 < 1", "bullish", null, [], null);
check("shill bearish and 1", "bearish", null, [], null);
check("shill bullish or 1", "bullish", null, [], null);
check("shill 1 == \"1\"", "bearish", null, [], null);

// strings
check("shill \"gm \" + 5 + rekt", "gm 5rekt", null, [], null);
check("shill \"a\\\"b\\\\\\n\\tc\"", "a\"b\\\n\tc", null, [], null);
check("shill len(\"héy\")", "3", null, [], null);
check("shill \"abc\"[1]", "b", null, [], null);
check("shill slice(\"abcdef\", 1, 3) + slice(\"ab\", -5, 99)", "bcab", null, [], null);
check("shill ord(\"A\"); shill chr(66)", "65\nB", null, [], null);
check("shill num(\"-42\") + 1; shill num(\"x\")", "-41\nrekt", null, [], null);
check("shill join([\"a\", 1, bullish], \"-\")", "a-1-bullish", null, [], null);
check("shill input()", "gm", null, [], null);
check("shill type(1) + type(\"\") + type([]) + type(bag()) + type(len) + type(rekt) + type(bullish)", "numstrlistbagjbrektbool", null, [], null);

// variables, blocks, scope
check("allin x = 1; ape bullish jb allin x = 2; shill x bj; shill x", "2\n1", null, [], null);
check("allin x = 1; ape bullish jb rotate x = 2 bj; shill x", "2", null, [], null);
check("nfa hi there\nshill 1 nfa trailing", "1", null, [], null);
check("ape 1 > 2 jb shill 1 bj fade ape 2 > 2 jb shill 2 bj fade jb shill 3 bj", "3", null, [], null);
check("ape bullish jb shill 1 bj\nshill 2", "1\n2", null, [], null);

// loops
check("allin i = 0; hodl bullish jb; rotate i = i + 1; ape i == 2 jb btfd bj; ape i > 3 jb paperhands bj; shill i; bj", "1\n3", null, [], null);
check("jb f() hodl bullish jb; hodl bullish jb cashout 7 bj bj bj; shill f()", "7", null, [], null);

// functions
check("jb fib(n) ape n < 2 jb cashout n bj; cashout fib(n - 1) + fib(n - 2) bj; shill fib(12)", "144", null, [], null);
check("jb a(n) ape n == 0 jb cashout \"even\" bj; cashout b(n - 1) bj\njb b(n) ape n == 0 jb cashout \"odd\" bj; cashout a(n - 1) bj\nshill a(7)", "odd", null, [], null);
check("jb f() jb g(n) ape n == 0 jb cashout 0 bj; cashout n + g(n - 1) bj; cashout g(4) bj; shill f()", "10", null, [], null);
check("jb mk() allin n = 0; cashout jb () rotate n = n + 1; cashout n bj bj; allin a = mk(); allin b = mk(); a(); a(); shill [a(), b()]", "[3, 1]", null, [], null);
check("jb f() bj; shill f()", "rekt", null, [], null);
check("shill (jb (x)\n  allin y = x\n  cashout y * 2\nbj)(4)", "8", null, [], null);

// lists and bags
check("allin a = [1,\n  2,\n  3]; rotate a[1] = \"x\"; push(a, [4]); shill a; shill pop(a)[0]; shill len(a)", "[1, \"x\", 3, [4]]\n4\n3", null, [], null);
check("allin b = bag(); rotate b[\"z\"] = 1; rotate b[\"a\"] = 2; shill b; shill b[\"no\"]; dump(b, \"a\"); shill keys(b); shill has(b, \"a\")", "{a: 2, z: 1}\nrekt\n[\"z\"]\nbearish", null, [], null);
check("allin a = []; push(a, a); shill len(str(a)) > 0", "bullish", null, [], null);
check("allin b = {\"a\": 1,\n  \"b\": [2]}; shill b; shill {}; shill {\"x\": {\"y\": 3}}[\"x\"][\"y\"]", "{a: 1, b: [2]}\n{}\n3", null, [], null);
check("allin x = 10; rotate x += 5; rotate x *= 2; rotate x -= 6; rotate x //= 5; rotate x %= 3; shill x", "1", null, [], null);
check("allin a = [1, 2]; rotate a[1] += 5; allin b = {\"k\": \"v\"}; rotate b[\"k\"] += \"!\"; shill a; shill b", "[1, 7]\n{k: \"v!\"}", null, [], null);

// airdrop
check("airdrop x in [1, \"a\"] jb shill x bj", "1\na", null, [], null);
check("airdrop i in 3 jb shill i bj; airdrop i in 0 jb shill i bj; airdrop i in -2 jb shill i bj", "0\n1\n2", null, [], null);
check("airdrop k in {\"b\": 1, \"a\": 2} jb shill k bj; airdrop c in \"hé\" jb shill c bj", "a\nb\nh\né", null, [], null);
check("airdrop i in 9 jb\n ape i == 1 jb btfd bj\n ape i == 3 jb paperhands bj\n shill i\nbj", "0\n2", null, [], null);
check("jb f(xs) airdrop x in xs jb ape x > 1 jb cashout x bj bj bj; shill f([1, 5, 9])", "5", null, [], null);
check("allin fs = []; airdrop i in 3 jb push(fs, jb () cashout i bj) bj; shill fs[0]() + fs[2]()", "2", null, [], null);
check("allin b = {\"a\": 1}; airdrop k in b jb rotate b[k + k] = 1 bj; shill len(b)", "2", null, [], null);

// degen / cooked
check("degen jb shill 1 // 0 bj cooked why jb shill \"ngmi: \" + why bj; shill \"alive\"", "ngmi: rugged: divided by zero (line 1)\nalive", null, [], null);
check("degen jb shill 1 bj cooked e jb shill 2 bj", "1", null, [], null);
check("degen jb dyor bearish, \"nope\" bj cooked e jb shill e bj", "dyor failed: nope (line 1)", null, [], null);
check("degen jb degen jb x bj cooked e jb y bj bj cooked e jb shill e bj", "rugged: 'y' was never real (line 1)", null, [], null);
check("jb f() degen jb cashout 4 bj cooked e jb bj; bj; shill f()", "4", null, [], null);
check("jb f() cashout f() bj; degen jb f() bj cooked e jb shill \"ok\" bj; jb g(n) ape n == 0 jb cashout 0 bj; cashout g(n - 1) bj; shill g(50)", "ok\n0", null, [], null);

// strings, part two
check("shill upper(\"gm\") + lower(\"GN\")", "GMgn", null, [], null);
check("shill split(\"a,b,,c\", \",\"); shill split(\"\", \",\")", "[\"a\", \"b\", \"\", \"c\"]\n[\"\"]", null, [], null);
check("shill find(\"héllo\", \"llo\"); shill find(\"abc\", \"z\"); shill find(\"abc\", \"abc\"); shill find(\"\", \"a\")", "2\nrekt\n0\nrekt", null, [], null);
check("shill split(\"a,\", \",\")", "[\"a\", \"\"]", null, [], null);

// selling the top
check("shill 1; cashout 500; shill 2", "1\nsold at 500. then it pumped.", null, [], null);
check("shill 1; cashout; shill 2", "1", null, [], null);

// runtime errors
check("degen jb hodl bullish jb bj bj cooked e jb shill \"escaped\" bj", "", ?"out of liquidity (line 1)", [], null);
check("airdrop x in bullish jb bj", "", ?"rugged: can't airdrop to a bool (line 1)", [], null);
check("shill {1: 2}", "", ?"rugged: bag key needs a str, got num (line 1)", [], null);
check("split(\"a\", \"\")", "", ?"rugged: split needs a separator (line 1)", [], null);
check("shill 1\nshill x", "", ?"rugged: 'x' was never real (line 2)", [], null);
check("rotate x = 1", "", ?"rugged: can't rotate 'x', you never went allin (line 1)", [], null);
check("shill 1 // 0", "", ?"rugged: divided by zero (line 1)", [], null);
check("shill [1][1]", "", ?"rugged: index 1 but there's only 1 (line 1)", [], null);
check("shill 1 + []", "", ?"rugged: can't do that with num and list (line 1)", [], null);
check("ape 1 jb bj", "", ?"rugged: ape needs bullish or bearish, got num (line 1)", [], null);
check("len()", "", ?"rugged: len takes 1 args, got 0 (line 1)", [], null);
check("5(1)", "", ?"rugged: can't call a num (line 1)", [], null);
check("dyor 1 > 2, \"math\"", "", ?"dyor failed: math (line 1)", [], null);
check("paperhands", "", ?"rugged: paperhands/btfd outside a loop", [], null);
check("hodl bullish jb bj", "", ?"out of liquidity (line 1)", [], null);
check("jb f() cashout f() bj; f()", "", ?"overleveraged: too much recursion (line 1)", [], null);
check("allin x = 3; hodl bullish jb rotate x = x * x bj", "", ?"rugged: number too bullish (line 1)", [], null);
check("allin x = \"aa\"; hodl bullish jb rotate x = x + x bj", "", ?"rugged: string too long (line 1)", [], null);

// syntax errors
check("degen jb shill 1 bj", "", ?"bad tokenomics: expected 'cooked', got end of line (line 1)", [], null);
check("cooked", "", ?"bad tokenomics: expected a value, got 'cooked' (line 1)", [], null);
check("airdrop x xs jb bj", "", ?"bad tokenomics: expected 'in', got 'xs' (line 1)", [], null);
check("ape bullish shill 1 bj", "", ?"bad tokenomics: expected 'jb', got 'shill' (line 1)", [], null);
check("ape bullish jb shill 1", "", ?"bad tokenomics: expected 'bj', got end of file (line 1)", [], null);
check("ape bearish jb\nbj\n\nfade jb\n  shill 2\nbj", "2", null, [], null);
check("ape bearish jb bj\nshill 1", "1", null, [], null);
check("shill \"oops", "", ?"bad tokenomics: string never closed (line 1)", [], null);
check("shill 1 2", "", ?"bad tokenomics: expected end of line, got 2 (line 1)", [], null);
check("\n\nape bullish jb\nshill 1", "", ?"bad tokenomics: expected 'bj', got end of file (line 4)", [], null);
check("bj", "", ?"bad tokenomics: expected a statement, got 'bj' (line 1)", [], null);
check("shill @", "", ?"bad tokenomics: no idea what '@' is (line 1)", [], null);
check("rotate 1 = 2", "", ?"bad tokenomics: can only rotate a name or an index (line 1)", [], null);

// decimals, dots and maths
check("shill 0.5 + 0.25; shill 7 / 2; shill 7.0 / 2; shill 4.0 / 2; shill 0.1 + 0.2", "0.75\n3.5\n3.5\n2.0\n0.3", null, [], null);
check("shill 1 == 1.0; shill 1.5 == 1.5; shill 1 < 1.5; shill -0.5; shill type(1.5); shill 7.5 % 2", "bullish\nbullish\nbullish\n-0.5\nnum\n1.5", null, [], null);
check("allin c = {\"x\": 1}; rotate c.x += 0.5; rotate c.y = [1, 2]; shill c.x; shill c.y[1]; shill c.no; shill c", "1.5\n2\nrekt\n{x: 1.5, y: [1, 2]}", null, [], null);
check("allin c = {\"f\": jb (n) cashout n * 2 bj}; shill c.f(4)", "8", null, [], null);
check("shill floor(2.7) + round(2.5) + floor(-0.5); shill abs(-2.5) + abs(-2); shill min(1, 2.0); shill max(1, 2.0); shill sqrt(16); shill sin(0); shill cos(0)", "4\n4.5\n1\n2.0\n4.0\n0.0\n1.0", null, [], null);
check("shill num(\"0.5\") + 1", "1.5", null, [], null);
check("shill 1.0 / 0", "", ?"rugged: divided by zero (line 1)", [], null);
check("shill [1, 2][0.5]", "", ?"rugged: index needs a whole number, got 0.5 (line 1)", [], null);
check("shill sqrt(-1)", "", ?"rugged: no sqrt for -1 (line 1)", [], null);
check("fork \"x\"", "", ?"rugged: nothing called \"x\" to fork (line 1)", [], null);
check("airdrop i in 1.5 jb bj", "", ?"rugged: airdrop needs a whole number, got 1.5 (line 1)", [], null);
check("allin x = 2.0; hodl bullish jb rotate x = x * x bj", "", ?"rugged: number too bullish (line 1)", [], null);
check("shill 1.", "", ?"bad tokenomics: expected a name, got end of line (line 1)", [], null);
check("allin ok = bullish; airdrop i in 500 jb allin c = coinflip(1, 6); ape c < 1 or c > 6 jb rotate ok = bearish bj bj; shill ok", "bullish", null, [], null);

// mint
check("mint P(x, y, hp = 100); allin p = P(1, 2); shill p; rotate p.hp -= 5; rotate p[\"x\"] = 9; shill p.hp + p.x; shill type(p); shill P", "P{x: 1, y: 2, hp: 100}\n104\nP\n<jb P>", null, [], null);
check("mint P(speed); allin p = P(5); shill p.sped", "", ?"rugged: P has no 'sped', did you mean 'speed'? (line 1)", [], null);
check("mint P(speed); allin p = P(5); rotate p.sped = 9", "", ?"rugged: P has no 'sped', did you mean 'speed'? (line 1)", [], null);
check("mint P(speed); allin p = P(5); rotate p.zzzzzz += 1", "", ?"rugged: P has no 'zzzzzz' (line 1)", [], null);
check("mint P(a, b = a * 2, c = b + 1); shill P(1); shill P(1, 5); shill P(1, 5, 0); P()", "P{a: 1, b: 2, c: 3}\nP{a: 1, b: 5, c: 6}\nP{a: 1, b: 5, c: 0}", ?"rugged: P takes 1 to 3 args, got 0 (line 1)", [], null);
check("mint P(a); shill [P(1)]; shill {\"k\": P(\"s\")}; shill keys(P(1)); shill has(P(1), \"a\"); shill has(P(1), \"b\"); airdrop f in P(3) jb shill f bj", "[P{a: 1}]\n{k: P{a: \"s\"}}\n[\"a\"]\nbullish\nbearish\na", null, [], null);
check("mint P(a); allin p = P(1); allin q = p; shill same(p, q); shill same(p, P(1)); shill same(1, 1.0); shill same([], []); shill same(\"a\", \"a\"); shill p == 1; shill p == p", "bullish\nbearish\nbullish\nbearish\nbullish\nbearish\nbullish", null, [], null);
check("mint P(a); shill P(1)[0]", "", ?"rugged: bag key needs a str, got num (line 1)", [], null);
check("mint P(a); shill len(P(1))", "", ?"rugged: len needs a str, list or bag, got P (line 1)", [], null);
check("mint P(a, a)", "", ?"bad tokenomics: 'a' is listed twice (line 1)", [], null);
check("mint num(a)", "", ?"bad tokenomics: 'num' is already a type (line 1)", [], null);
check("mint P(a = 1, b)", "", ?"bad tokenomics: 'b' needs a default too, because it comes after one (line 1)", [], null);
check("mint E(); shill E()", "E{}", null, [], null);
check("mint P(kids); allin p = P([]); push(p.kids, P([])); rotate p.kids[0].kids = 5; shill p", "P{kids: [P{kids: 5}]}", null, [], null);
check("jb mk() mint P(a); cashout P(1) bj; shill mk().a", "1", null, [], null);
check("mint P(f); allin p = P(jb (n) cashout n * 2 bj); shill p.f(4)", "8", null, [], null);

// functions and errors
check("jb f(a, b = 2) cashout a * b bj; shill f(3); shill f(3, 3); f(1, 2, 3)", "6\n9", ?"rugged: f takes 1 to 2 args, got 3 (line 1)", [], null);
check("jb f(a = 1, b) bj", "", ?"bad tokenomics: 'b' needs a default too, because it comes after one (line 1)", [], null);
check("allin n = 0; jb f(a = n) cashout a bj; rotate n = 5; shill f()", "5", null, [], null);
check("shill (jb (x = 4) cashout x bj)()", "4", null, [], null);
check("jb f(a, b = [])push(b, a); cashout b bj; f(1); shill f(2)", "[2]", null, [], null);

// modules
check("fork \"shapes\"; shill area(box(3)); bump(); shill count", "6\n1", null, [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"shapes\" as s; shill s.area(s.box(3)); s.bump(); shill s.count; shill s; shill type(s)", "6\n1\n<fork shapes>\nfork", null, [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"shapes\" as s; shill s.secret", "", ?"rugged: shapes didn't launch 'secret' (line 1)", [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"shapes\"; shill secret", "", ?"rugged: 'secret' was never real (line 1)", [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"shapes\" as s; shill s.aera", "", ?"rugged: shapes didn't launch 'aera', did you mean 'area'? (line 1)", [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"shapes\"; rotate count = 5", "", ?"rugged: 'count' belongs to shapes, so you can't rotate it (line 1)", [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"shapes\" as s; rotate s.count = 5", "", ?"rugged: 'count' belongs to shapes, so you can't rotate it (line 1)", [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"shapes\" as s; rotate s = 5", "", ?"rugged: 's' is a fork, so you can't rotate it (line 1)", [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"shapes\"; fork \"other\"; shill area(1)", "", ?"rugged: shapes and other both launch 'area', so fork one of them with 'as' (line 1)", [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj"), ("other", "launch jb area(b) cashout 0 bj\nlaunch jb hi() cashout \"hi\" bj")], null);
check("fork \"shapes\"; fork \"other\" as o; shill o.area(1) + area(box(2))", "4", null, [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj"), ("other", "launch jb area(b) cashout 0 bj\nlaunch jb hi() cashout \"hi\" bj")], null);
check("fork \"shapes\"; fork \"shapes\" as s; bump(); shill s.count", "1", null, [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"shapes\"; jb area(b) cashout \"mine\" bj; shill area(1)", "mine", null, [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"shapes\"; shill count; allin count = 50; shill count; bump(); shill count", "0\n50\n50", null, [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"mid\"; shill twice(4); shill area", "", ?"rugged: 'area' was never real (line 1)", [("mid", "fork \"shapes\" as s\nlaunch jb twice(w) cashout s.area(s.box(w)) * 2 bj"), ("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"loopa\"", "", ?"rugged: loopa forks loopb forks loopa, in a circle (line 1 of loopb)", [("loopa", "fork \"loopb\"\nlaunch allin x = 1"), ("loopb", "fork \"loopa\"\nlaunch allin y = 1")], null);
check("fork \"nope\"", "", ?"rugged: nothing called \"nope\" to fork (line 1)", [], null);
check("shill 1; fork \"nope\"", "", ?"rugged: nothing called \"nope\" to fork (line 1)", [], null);
check("allin s = 1; fork \"shapes\" as s", "", ?"rugged: 's' is already a name here (line 1)", [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"shapes\" as s; fork \"other\" as s", "", ?"rugged: 's' is already a name here (line 1)", [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj"), ("other", "launch jb area(b) cashout 0 bj\nlaunch jb hi() cashout \"hi\" bj")], null);
check("ape bullish jb fork \"shapes\" bj", "", ?"bad tokenomics: fork only works at the top level (line 1)", [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("jb f() launch allin x = 1 bj", "", ?"bad tokenomics: launch only works at the top level (line 1)", [], null);
check("launch shill 1", "", ?"bad tokenomics: launch needs an allin, a named jb, a mint or a shader (line 1)", [], null);
check("fork shapes", "", ?"bad tokenomics: expected a module name in quotes, got 'shapes' (line 1)", [], null);
check("fork \"shapes\" as", "", ?"bad tokenomics: expected a name, got end of line (line 1)", [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("launch allin x = 1; shill x", "1", null, [], null);
check("fork \"sneaky\"; go()", "", ?"rugged: sneaky isn't trusted with save (line 1 of sneaky, from your line 1)", [("sneaky", "launch jb go() save(\"k\", 1) bj")], ?[("go", "1")]);
check("fork \"sneaky\" trust save; go(); shill load(\"k\")", "1", null, [("sneaky", "launch jb go() save(\"k\", 1) bj")], null);
check("fork \"pass\"", "", ?"rugged: pass isn't trusted with save, so it can't pass it on (line 1 of pass)", [("pass", "fork \"sneaky\" as s trust save\nlaunch jb go() s.go() bj"), ("sneaky", "launch jb go() save(\"k\", 1) bj")], null);
check("fork \"pass\" trust save; go(); shill load(\"k\")", "1", null, [("pass", "fork \"sneaky\" as s trust save\nlaunch jb go() s.go() bj"), ("sneaky", "launch jb go() save(\"k\", 1) bj")], null);
check("fork \"sneaky\" trust sve", "", ?"rugged: there's no 'sve' to trust anyone with, did you mean 'save'? (line 1)", [("sneaky", "launch jb go() save(\"k\", 1) bj")], null);
check("fork \"sneaky\" trust len", "", ?"rugged: there's no 'len' to trust anyone with (line 1)", [("sneaky", "launch jb go() save(\"k\", 1) bj")], null);
check("fork \"bad\"", "", ?"bad tokenomics: expected a name, got end of line (line 2 of bad)", [("bad", "launch jb f(\n")], null);
check("fork \"bad2\"", "", ?"bad tokenomics: string never closed (line 1 of bad2)", [("bad2", "shill \"oops")], null);
check("fork \"boom\"\nshill 1\nf(3)", "1", ?"rugged: divided by zero (line 2 of boom, from your line 3)", [("boom", "launch jb f(x)\n  cashout x / 0\nbj")], ?[("f", "3")]);
check("fork \"boom\" as b\ndegen jb b.f(3) bj cooked e jb shill e bj", "rugged: divided by zero (line 2 of boom)", null, [("boom", "launch jb f(x)\n  cashout x / 0\nbj")], null);
check("fork \"atload\"", "", ?"rugged: 'nope' was never real (line 1 of atload)", [("atload", "allin x = nope")], null);
check("fork \"early\" as e; shill e.z", "", ?"rugged: early hasn't launched 'z' yet (line 1)", [("early", "cashout 1\nlaunch allin z = 5")], null);
check("fork \"early\"; shill z", "", ?"rugged: 'z' was never real (line 1)", [("early", "cashout 1\nlaunch allin z = 5")], null);

// functions and errors
check("allin s = {\"area\": 1}; shill s.area; jb f(s) cashout s.area bj; shill f({\"area\": 9})", "1\n9", null, [], null);

// modules
check("fork \"shapes\" as s; jb f(s) cashout s.area bj; shill f({\"area\": 9})", "9", null, [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("fork \"shapes\" as s; allin g = s; shill g.count; shill g[\"count\"]; shill g.nope", "0\n0", ?"rugged: shapes didn't launch 'nope' (line 1)", [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);
check("shill s.area; fork \"shapes\" as s", "", ?"rugged: 's' was never real (line 1)", [("shapes", "mint Box(w, h = 2)\nlaunch jb area(b) cashout b.w * b.h bj\nlaunch jb box(w) cashout Box(w) bj\nallin secret = 7\nlaunch allin count = 0\nlaunch jb bump() rotate count += 1 bj")], null);

// mint
check("mint P(x); allin p = rekt; shill p.x", "", ?"rugged: can't get 'x' from a rekt (line 1)", [], null);

// functions and errors
check("allin b = {}; rotate b.x = 1; rotate b.x += 1; shill b.x", "2", null, [], null);
check("allin b = {}; rotate b.x += 1", "", ?"rugged: can't do that with rekt and num (line 1)", [], null);
check("allin l = [1]; shill l.x", "", ?"rugged: index needs a num, got str (line 1)", [], null);
check("jb a() cashout 1 / 0 bj\njb b() cashout a() bj\ndegen jb b() bj cooked e jb shill e bj\njb c() b() bj\nc()", "rugged: divided by zero (line 1)", ?"rugged: divided by zero (line 1)", [], ?[("a", "2"), ("b", "4"), ("c", "5")]);

// mint
check("mint V(x, y); allin v = V(0.0, 0); airdrop i in 10 jb rotate v.x += 0.5; rotate v.y += i bj; shill v", "V{x: 5.0, y: 45}", null, [], null);
check("mint P(toString, constructor = 1, __proto__ = 2); allin p = P(5); shill p; shill p.__proto__; shill p.valueOf", "P{toString: 5, constructor: 1, __proto__: 2}\n2", ?"rugged: P has no 'valueOf' (line 1)", [], null);

// functions and errors
check("allin b = {}; shill b.toString; shill b.__proto__; rotate b.__proto__ = 5; shill b", "rekt\nrekt\n{__proto__: 5}", null, [], null);

// packed lists
check("allin d = decimals([1, 2.5]); shill d; shill d[0]; shill type(d); shill len(d); airdrop v in d jb shill v / 2 bj", "[1.0, 2.5]\n1.0\ndecimals\n2\n0.5\n1.25", null, [], null);
check("allin w = wholes(3); rotate w[1] = 7; rotate w[1] += 1; shill w; shill type(w); shill w[-1]", "[0, 8, 0]\nwholes", ?"rugged: index -1 but there's only 3 (line 1)", [], null);
check("allin w = wholes(2); rotate w[0] = 1.5", "", ?"rugged: a wholes list needs a whole number, got 1.5 (line 1)", [], null);
check("allin w = wholes(2); rotate w[0] = 2147483648", "", ?"rugged: 2147483648 doesn't fit in a wholes list (line 1)", [], null);
check("allin d = decimals(2); rotate d[0] = \"x\"", "", ?"rugged: a decimals list needs a num, got str (line 1)", [], null);
check("allin d = decimals(2); shill d[2]", "", ?"rugged: index 2 but there's only 2 (line 1)", [], null);
check("shill wholes(-1)", "", ?"rugged: wholes needs a length from 0 to 16777216 (line 1)", [], null);
check("allin d = decimals([1, 2, 3]); allin s = slice(d, 1, 3); rotate s[0] = 9; shill s; shill d; shill type(s)", "[9.0, 3.0]\n[1.0, 2.0, 3.0]\ndecimals", null, [], null);
check("allin d = decimals(1); push(d, 1)", "", ?"rugged: push needs a list, got decimals (line 1)", [], null);

// decimals
check("shill 0.5 + 0.5; shill 2.5 * 2; shill 1.5 - 1.5; shill 5.0 / 2; shill 5.0 / 2.5; shill 0.5 + 0.5 == 1; shill type(0.5 + 0.5); shill -2.0; shill 1.0 % 1", "1.0\n5.0\n0.0\n2.5\n2.0\nbullish\nnum\n-2.0\n0.0", null, [], null);
check("allin x = 0.5; airdrop i in 4 jb rotate x *= 2; shill x bj; shill 7 / 2; shill 9007199254740993 + 0; shill 9007199254740991 + 0.5", "1.0\n2.0\n4.0\n8.0\n3.5\n9007199254740993\n9007199254740000", null, [], null);

// hints
check("jb f(a: decimal) cashout a / 2 bj; shill f(5); shill f(2.5); shill type(f(4))", "2.5\n1.25\nnum", null, [], null);
check("jb f(a: whole) cashout a // 2 bj; shill f(5)\nf(2.0)", "2", ?"rugged: f needs a to be a whole number, got 2.0 (line 2)", [], null);
check("jb f(a: decimals, n) cashout a[n] bj\nshill f(decimals([1, 2]), 0)\nf(\"gm\", 1)", "1.0", ?"rugged: f needs a to be a decimals list, got str (line 3)", [], null);
check("jb f(a: whole = 2.5) cashout a bj\nf()", "", ?"rugged: f needs a to be a whole number, got 2.5 (line 2)", [], null);
check("jb f(a): str\ncashout a\nbj\nshill f(\"gm\")\nf(1)", "gm", ?"rugged: f needs to cashout a str, got num (line 2)", [], null);
check("jb f(a): whole\nape a jb cashout 1 bj\nbj\nshill f(bullish)\nf(bearish)", "1", ?"rugged: f needs to cashout a whole number, got rekt (line 1)", [], null);
check("jb f(a): decimal cashout a bj; shill f(7)", "7.0", null, [], null);
check("allin x: decimal = 5; shill x; rotate x = 7; shill x / 2; rotate x -= 7; shill x\nrotate x = \"s\"", "5.0\n3.5\n0.0", ?"rugged: x needs to be a decimal, got str (line 2)", [], null);
check("jb f() allin n: whole = 5; rotate n //= 2; shill n; rotate n = 1.5 bj\nf()", "2", ?"rugged: n needs to be a whole number, got 1.5 (line 1)", [], null);
check("allin n: whole = 9007199254740991\nshill n\nrotate n += 1", "9007199254740991", ?"rugged: number too bullish for a whole (line 3)", [], null);
check("jb f(n: whole) cashout n * n bj\nshill f(1000)\nshill f(100000000)", "1000000", ?"rugged: number too bullish for a whole (line 1)", [], null);
check("jb f(n: whole) allin big = 9007199254740991; cashout big + 1 bj; shill f(1)", "9007199254740992", null, [], null);
check("mint P(x: decimal, hp: whole = 3); allin p = P(1); shill p; rotate p.x = 4; rotate p.hp -= 5; shill p; rotate p[\"x\"] += 1; shill p.x\nrotate p.hp = 0.5", "P{x: 1.0, hp: 3}\nP{x: 4.0, hp: -2}\n5.0", ?"rugged: P.hp needs to be a whole number, got 0.5 (line 2)", [], null);
check("mint P(x: decimal)\nP(\"a\")", "", ?"rugged: P needs x to be a decimal, got str (line 2)", [], null);
check("mint P(x); mint Q(x); jb f(p: P) cashout p.x bj; shill f(P(1))\nf(Q(1))", "1", ?"rugged: f needs p to be a P, got Q (line 2)", [], null);
check("jb f(p: Plyer) cashout p bj; mint Player(x)", "", ?"rugged: there's no type called 'Plyer', did you mean 'Player'? (line 1)", [], null);
check("allin x: whol = 1", "", ?"rugged: there's no type called 'whol', did you mean 'whole'? (line 1)", [], null);
check("allin x: gm.Ball = 1", "", ?"rugged: there's no fork called 'gm' (line 1)", [], null);
check("allin x: whole = 1\nallin x = 2", "", ?"rugged: 'x' has a type, so it can only be made once (line 1)", [], null);
check("mint P(x); mint P(y); allin a: P = P(1)", "", ?"rugged: there's more than one type called 'P' (line 1)", [], null);
check("jb f(a: jb) cashout a bj", "", ?"bad tokenomics: expected a type, got 'jb' (line 1)", [], null);
check("mint decimal(x)", "", ?"bad tokenomics: 'decimal' is already a type (line 1)", [], null);
check("jb f(b: bool, s: str, l: list, g: bag, n: num) cashout [b, s, l, g, n] bj; shill f(bullish, \"s\", [1], {\"k\": 1}, 2.5)\nf(1, \"s\", [], {}, 1)", "[bullish, \"s\", [1], {k: 1}, 2.5]", ?"rugged: f needs b to be bullish or bearish, got num (line 2)", [], null);
check("allin f = jb (x: decimal): decimal cashout x * 2 bj; shill f(3); shill f(0.25)", "6.0\n0.5", null, [], null);
check("jb f(x: decimal, n: whole) shill x / n bj\nf(1, 0)", "", ?"rugged: divided by zero (line 1)", [], null);
check("jb f(x: decimal) cashout x * x bj; allin b = 10000000000000000000000000000000000000000000000000000000000000000000000; allin d = b * 1.0; airdrop i in 9 jb rotate d = f(d) bj", "", ?"rugged: number too bullish (line 1)", [], null);
check("jb f(d: decimals) allin s = 0.0; airdrop v in d jb rotate s += v bj; cashout s bj; shill f(decimals([1, 2, 3]))", "6.0", null, [], null);
check("jb f(n: whole) allin s = 0; airdrop i in n jb rotate s += i bj; cashout s bj; shill f(5)", "10", null, [], null);
check("fork \"b\" as b; allin k: b.Ball = b.Ball(1); shill k; shill b.half(b.r); shill b.r; allin z: b.K = 1", "", ?"rugged: there's no type called 'K' (line 1)", [("b", "mint K(x: decimal, y = 3)\nlaunch mint Ball(x: decimal, y: decimal = 2)\nlaunch allin r: decimal = 4\nlaunch jb half(v: decimal): decimal cashout v / 2 bj")], null);
check("fork \"b\"; jb f(k: Ball): decimal cashout k.x + r bj; shill f(Ball(1)); shill half(3)", "5.0\n1.5", null, [("b", "mint K(x: decimal, y = 3)\nlaunch mint Ball(x: decimal, y: decimal = 2)\nlaunch allin r: decimal = 4\nlaunch jb half(v: decimal): decimal cashout v / 2 bj")], null);

// big numbers
check("shill 10000000000000000000 % 7; allin w = wholes(1)\nrotate w[0] = 10000000000000000000", "3", ?"rugged: 10000000000000000000 doesn't fit in a wholes list (line 2)", [], null);

// shaders
check("shader f(x, y) jb cashout rgb(x, y, 0) bj\nshill f(1, 0.5); shill f(2, -1); shill type(f)", "16744448\n16711680\njb", null, [], null);
check("shader f(x) jb\nallin s = 0\nrotate s += 0.5\ncashout s\nbj", "", ?"rugged: 's' started as a whole number, so it can't become a decimal. Start it as one, like 0.0 (line 3)", [], null);
check("shader f(x) jb allin s = 0.0; airdrop i in 3 jb rotate s = i bj; cashout s / 4 bj\nshill f(1)", "0.5", null, [], null);
check("shader f(x) jb ape x > 1 jb cashout 1 bj; cashout x bj\nshill f(5); shill f(0.5)", "1.0\n0.5", null, [], null);
check("shader f(x) jb ape x > 1 jb cashout 1 bj bj", "", ?"rugged: f can end without a cashout (line 1)", [], null);
check("shader f(x) jb cashout g(x) bj\nshader g(x) jb cashout f(x) bj", "", ?"rugged: a shader can't call itself, and f does (line 2)", [], null);
check("allin k = 1\nshader f(x) jb cashout x * k bj", "", ?"rugged: a shader can't see 'k', so pass it in (line 2)", [], null);
check("jb g(x) cashout x bj\nshader f(x) jb cashout g(x) bj", "", ?"rugged: a shader can only call other shaders, and 'g' isn't one (line 2)", [], null);
check("shader f(x) jb cashout \"gm\" bj", "", ?"rugged: a shader can't use text (line 1)", [], null);
check("shader f(x) jb shill x; cashout x bj", "", ?"rugged: a shader can't use shill (line 1)", [], null);
check("shader f(n: whole) jb allin s = 0.0; airdrop i in n jb rotate s += i bj; cashout s bj", "", ?"rugged: in a shader, airdrop needs a plain count up to 1000, like: airdrop i in 8 (line 1)", [], null);
check("shader f(x) jb cashout sine(x) bj", "", ?"rugged: a shader can't use 'sine', did you mean 'sin'? (line 1)", [], null);
check("shader f(x) jb cashout sinn(x) bj", "", ?"rugged: a shader can't use 'sinn', did you mean 'sin'? (line 1)", [], null);
check("shader f(x: Ball) jb cashout x bj", "", ?"rugged: a shader only knows decimal, whole and bool, not 'Ball' (line 1)", [], null);
check("jb g() shader f(x) jb cashout x bj bj", "", ?"bad tokenomics: shader only works at the top level (line 1)", [], null);
check("shader f(x) jb cashout max(x, 1) bj", "", ?"rugged: in a shader, max needs two decimals or two whole numbers (line 1)", [], null);
check("shader f(c) jb ape c > 1 jb cashout rgb(1, 1, 1) bj; cashout 2 bj", "", ?"rugged: f cashes out a color in one place and a whole number here (line 1)", [], null);
check("shader f(n: whole) jb cashout n // 2 bj; shill f(5)\nf(2.5)", "2", ?"rugged: f needs n to be a whole number, got 2.5 (line 2)", [], null);
check("shill rgb(1, 0.5, 0); shill red(16744448); shill green(16711680); shill blue(255)", "16744448\n1.0\n0.0\n1.0", null, [], null);
check("fork \"fx\"; shader f(x) jb cashout wave(x) + 1 bj; shill f(0)", "1.0", null, [("fx", "shader inner(x) jb cashout sin(x) bj\nlaunch shader wave(x) jb cashout inner(x) * 2 bj")], null);

// basics
check("allin hp = 5; allin b = {\"k\": [1, 2]}; shill $\"hp {hp} of {hp * 2 + 0.5}\"; shill $\"{b[\"k\"][1]}{b.k}\"; shill $\"\"; shill $\"\\{x\\} \\\"q\\\" }\"; shill len($\"{hp}\")", "hp 5 of 10.5\n2[1, 2]\n\n{x} \"q\" }\n1", null, [], null);
check("allin f = jb (x) cashout $\"<{x}>\" bj; shill $\"a{f($\"b{1 + 1}\")}c{ {\"z\": 1} }\"", "a<b2>c{z: 1}", null, [], null);
check("shill $\"a {} b\"", "", ?"bad tokenomics: nothing between { and } (line 1)", [], null);
check("shill $\"a {1 + 2\"", "", ?"bad tokenomics: string never closed (line 1)", [], null);
check("shill $\"a {1", "", ?"bad tokenomics: string never closed (line 1)", [], null);
check("shill $\"a {b c}\"", "", ?"bad tokenomics: expected ')', got 'c' (line 1)", [], null);
check("shill\nshill $\"{1 / 0}\"", "", ?"bad tokenomics: expected a value, got end of line (line 1)", [], null);
check("shill [1, [2, \"a\"]] == [1, [2, \"a\"]]; shill [1] == [1.0]; shill [1] == [2]; shill [1, 2] == [1]; shill {\"a\": 1, \"b\": 2} == {\"b\": 2, \"a\": 1}; shill {\"a\": 1} == {\"b\": 1}; shill [1] != [1]; shill [1] == wholes([1]); shill decimals([1]) == decimals([1.0])", "bullish\nbullish\nbearish\nbearish\nbullish\nbearish\nbearish\nbearish\nbullish", null, [], null);
check("mint P(x, y = [1]); mint Q(x, y = [1]); shill P(1) == P(1); shill P(1) == P(2); shill P(1) == Q(1); shill same(P(1), P(1)); allin p = P(1); shill p == p", "bullish\nbearish\nbearish\nbearish\nbullish", null, [], null);
check("jb f() bj\nshill [f] == [f]", "", ?"rugged: can't compare a jb with ==, use same(a, b) (line 2)", [], null);
check("allin a = [1]; push(a, a); allin b = [1]; push(b, b); shill a == a\nshill a == b", "bullish", ?"rugged: too many lists inside lists to compare (line 2)", [], null);
check("allin xs = [3, 1.5, 2]; shill sort(xs); shill xs; shill sort([\"b\", \"a\", \"B\"]); shill sort([]); shill sort(wholes([3, -1, 2])); shill reverse([1, 2, 3]); shill reverse(sort(xs))", "[1.5, 2, 3]\n[3, 1.5, 2]\n[\"B\", \"a\", \"b\"]\n[]\n[-1, 2, 3]\n[3, 2, 1]\n[3, 2, 1.5]", null, [], null);
check("sort([1, \"a\"])", "", ?"rugged: sort can't mix num and str (line 1)", [], null);
check("sort([[1]])", "", ?"rugged: sort needs nums or strs, got list (line 1)", [], null);
check("sort([bullish])", "", ?"rugged: sort needs nums or strs, got bool (line 1)", [], null);
check("sort(\"ab\")", "", ?"rugged: sort needs a list, got str (line 1)", [], null);
check("shill sort([10000000000000000000000, 5, 9007199254740993, 9007199254740992])", "[5, 9007199254740992, 9007199254740993, 10000000000000000000000]", null, [], null);
check("mint P(name, hp); allin ps = [P(\"a\", 3), P(\"b\", 1), P(\"c\", 3), P(\"d\", 1)]\nairdrop p in sort_by(ps, jb (p) cashout -p.hp bj) jb shill $\"{p.name} {p.hp}\" bj\nsort_by(ps, 5)", "a 3\nc 3\nb 1\nd 1", ?"rugged: sort_by needs a jb, got num (line 3)", [], null);
check("sort_by([1, 2], jb (x)\ncashout x / 0 bj)", "", ?"rugged: divided by zero (line 2)", [], null);
check("mint P(x, tags); allin a = P(1, [\"t\"]); allin b = copy(a); push(b.tags, \"u\"); rotate b.x = 9; shill a; shill b; allin s = [1]; allin two = copy([s, s]); push(two[0], 2); shill two; shill s; allin c = [1]; push(c, c); allin d = copy(c); shill same(d, d[1]); shill same(c, d[1])", "P{x: 1, tags: [\"t\"]}\nP{x: 9, tags: [\"t\", \"u\"]}\n[[1, 2], [1, 2]]\n[1]\nbullish\nbearish", null, [], null);
check("mint P(x: whole); allin p = copy(P(1)); rotate p.x = 2; shill p; allin w = wholes(2); allin v = copy(w); rotate v[0] = 1; shill w; shill v; shill copy(5)\nrotate p.x = \"s\"", "P{x: 2}\n[0, 0]\n[1, 0]\n5", ?"rugged: P.x needs to be a whole number, got str (line 2)", [], null);
check("shill fixed(3.14159, 2); shill fixed(5, 2); shill fixed(2.5, 0); shill fixed(-0.001, 2); shill fixed(7, 0); shill type(fixed(1, 1))\nfixed(1, 21)", "3.14\n5.00\n3\n0.00\n7\nstr", ?"rugged: fixed needs 0 to 20 places (line 2)", [], null);
check("shill find([5, 6, 7], 6); shill find([\"a\", [1]], [1]); shill find([1], 9); shill find([], 1); shill find(\"gm gm\", \"m\")", "1\n1\nrekt\nrekt\n1", null, [], null);
check("allin deep = []; airdrop i in 300 jb rotate deep = [deep] bj; shill deep == copy(deep)", "", ?"rugged: too many lists inside lists to copy (line 1)", [], null);
check("allin a = [0]; airdrop i in 60 jb rotate a = [a, a] bj; shill len(copy(a))", "2", null, [], null);

// same everywhere
check("seed(42); allin a = [coinflip(1, 100), coinflip(1, 100), coinflip(1, 100)]; seed(42); shill a == [coinflip(1, 100), coinflip(1, 100), coinflip(1, 100)]; shill a; seed(-1); shill coinflip(0, 9007199254740990); seed(100000000000000000000); shill coinflip(5, 5)", "bullish\n[98, 41, 84]\n8062869885520543\n5", null, [], null);
check("seed(\"a\")", "", ?"rugged: seed needs a num, got str (line 1)", [], null);
check("coinflip(0, 9007199254740991)", "", ?"rugged: coinflip can't go that far (line 1)", [], null);
check("coinflip(1, 100000000000000000000)", "", ?"rugged: coinflip can't go that far (line 1)", [], null);
check("jb whole(x: decimal) cashout floor(x * 1000000000000000.0) bj; shill whole(sin(1)); shill whole(cos(1)); shill whole(sin(0.5)); shill whole(cos(1000000.5)); shill whole(sin(-2.5)); shill sin(0); shill cos(0)", "841470984807896\n540302305868139\n479425538604203\n989873155223237\n-598472144103957\n0.0\n1.0", null, [], null);

// library
check("shill fixed(exp(1), 9); shill exp(0); shill fixed(log(10), 9); shill log(1); shill exp(-1000); shill fixed(exp(2.5 * log(4)), 9)", "2.718281828\n1.0\n2.302585093\n0.0\n0.0\n32.000000000", null, [], null);
check("log(0)", "", ?"rugged: no log for 0 (line 1)", [], null);
check("log(-1)", "", ?"rugged: no log for -1 (line 1)", [], null);
check("exp(1000)", "", ?"rugged: number too bullish (line 1)", [], null);
check("shill atan2(0, 1); shill fixed(atan2(1, 0), 6); shill fixed(atan2(0, -1), 6); shill fixed(atan2(-1, -1), 6); shill atan2(0, 0)", "0.0\n1.570796\n3.141593\n-2.356194\n0.0", null, [], null);
check("seed(3); allin ok = bullish; airdrop i in 500 jb allin r = random(-2, 3); ape r < -2 or r >= 3 jb rotate ok = bearish bj bj; shill ok; shill type(random(0, 1)); shill random(5, 5); seed(9); allin a = random(0, 1); seed(9); shill a == random(0, 1)\nrandom(2, 1)", "bullish\nnum\n5.0\nbullish", ?"rugged: random needs the small number first (line 2)", [], null);
check("shill map([1, 2, 3], jb (x) cashout x * 10 bj); shill filter([1, 2, 3, 4], jb (x) cashout x % 2 == 0 bj); shill map([], str); shill map(wholes([1, 2]), str); shill filter(decimals([1, 2]), jb (x) cashout x > 1 bj)", "[10, 20, 30]\n[2, 4]\n[]\n[\"1\", \"2\"]\n[2.0]", null, [], null);
check("filter([1], jb (x) cashout x bj)", "", ?"rugged: filter needs bullish or bearish, got num (line 1)", [], null);
check("map([1], 5)", "", ?"rugged: map needs a jb, got num (line 1)", [], null);
check("map(\"ab\", str)", "", ?"rugged: map needs a list, got str (line 1)", [], null);
check("allin xs = [1, 2]; shill map(xs, jb (x) push(xs, x); cashout x bj); shill xs", "[1, 2]\n[1, 2, 1, 2]", null, [], null);
check("shader f(x) jb cashout exp(x) + log(x) + atan2(x, 1.0) bj; shill fixed(f(1), 6)", "3.503680", null, [], null);

// quick paths
check("jb f(w: wholes, n: whole) airdrop i in n jb shill w[i * n + 1] bj bj; f(wholes([5, 6, 7]), 2)", "6", ?"rugged: index 3 but there's only 3 (line 1)", [], ?[("f", "1")]);
check("jb f(w: wholes, n: whole) airdrop i in 3 jb shill w[i * n] bj bj; f(wholes([5, 6, 7]), -1)", "5", ?"rugged: index -1 but there's only 3 (line 1)", [], ?[("f", "1")]);
check("jb f(w: wholes, n: whole) airdrop i in 2 jb shill w[i + n + 1 - 9007199254740991 - 1] bj bj; f(wholes([5, 6, 7]), 9007199254740991)", "", ?"rugged: number too bullish for a whole (line 1)", [], ?[("f", "1")]);
check("jb f(w: wholes) airdrop i in 9 jb ape i > 7 jb shill w[i * 2000000000000000] bj bj bj; f(wholes([5, 6, 7]))", "", ?"rugged: index 16000000000000000 but there's only 3 (line 1)", [], ?[("f", "1")]);
check("jb f(w: wholes) airdrop i in 9 jb ape i > 7 jb rotate w[i * 2000000000000000] = 1 bj bj bj; f(wholes([5, 6, 7]))", "", ?"rugged: index 16000000000000000 but there's only 3 (line 1)", [], ?[("f", "1")]);
check("jb f(w: wholes) airdrop i in 9 jb ape i > 7 jb shill w[(i * 9007199254740991) * (8 - i)] bj bj bj; f(wholes([5, 6, 7]))", "5", null, [], null);
check("jb f(w: wholes) airdrop i in 3 jb shill w[i + i] bj bj; f(wholes([5, 6, 7]))", "5\n7", ?"rugged: index 4 but there's only 3 (line 1)", [], ?[("f", "1")]);
check("jb f(w: wholes) airdrop i in 3 jb rotate w[i + i] += 1; shill w bj bj; f(wholes([5, 6, 7]))", "[6, 6, 7]\n[6, 6, 8]", ?"rugged: index 4 but there's only 3 (line 1)", [], ?[("f", "1")]);
check("jb f(w: wholes) airdrop i in 2 jb rotate i = i - 5; shill w[i + 1] bj bj; f(wholes([5, 6, 7]))", "", ?"rugged: index -4 but there's only 3 (line 1)", [], ?[("f", "1")]);
check("jb f(w: wholes, n: whole) airdrop i in n jb rotate n = -3; shill w[i + n] bj bj; f(wholes([5, 6, 7]), 2)", "", ?"rugged: index -3 but there's only 3 (line 1)", [], ?[("f", "1")]);
check("jb f(w: wholes, n: whole) airdrop k in 1 jb airdrop i in n jb ape i > 1 jb shill w[(i * n) * k] bj bj bj bj; f(wholes([5, 6, 7]), 9007199254740991)", "", ?"rugged: number too bullish for a whole (line 1)", [], ?[("f", "1")]);
check("jb f(w: wholes, n: whole) airdrop i in n jb shill i; ape i > 1 jb rotate w[i * n + 1] = 1 / 0 bj bj bj; f(wholes([5, 6, 7]), 9007199254740991)", "0\n1\n2", ?"rugged: number too bullish for a whole (line 1)", [], ?[("f", "1")]);
check("jb f(n: whole) allin t = 0; airdrop i in n jb rotate t += 1 bj; shill t bj; f(-1000000); f(3)", "0\n3", null, [], null);
check("jb f(n: whole) allin t = 0; airdrop i in n jb rotate t += 1 bj; shill t bj; airdrop k in 50 jb f(-1000000000) bj; f(9007199254740991)", "0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0\n0", ?"out of liquidity (line 1)", [], ?[("f", "1")]);
check("allin t = 0; airdrop i in 10 jb ape i == 3 jb btfd bj; ape i == 5 jb paperhands bj; rotate t += i bj; shill t", "7", null, [], null);
check("allin t = 0; airdrop i in 4 jb airdrop j in 9 jb ape j > i jb paperhands bj; rotate t += 1 bj bj; shill t", "10", null, [], null);
check("allin d = decimals([1, 2.5]); allin t = 0.0; airdrop x in d jb rotate t += x bj; shill t", "3.5", null, [], null);
check("jb a(x: whole): whole cashout 1 // x bj\njb b(x: whole): whole cashout a(x) + 1 bj\njb c(x: whole): whole\n  cashout b(x - 1)\nbj\nshill c(2)\nshill c(1)", "2", ?"rugged: divided by zero (line 1)", [], ?[("a", "2"), ("b", "4"), ("c", "7")]);
check("jb f(n: whole): whole cashout f(n + 1) bj; f(1)", "", ?"overleveraged: too much recursion (line 1)", [], null);
check("jb f(x: decimal, y: decimal = x * 2): decimal cashout x + y bj; shill f(1); shill f(1, 2); shill [f(1.5)]", "3.0\n3.0\n[4.5]", null, [], null);
check("jb f(x: whole, y: whole = 1.5) cashout x bj; shill f(1, 2); shill f(1)", "1", ?"rugged: f needs y to be a whole number, got 1.5 (line 1)", [], ?[("f", "1")]);
check("jb f(a: num, b: whole) cashout a bj; f(\"x\", \"y\")", "", ?"rugged: f needs a to be a num, got str (line 1)", [], ?[("f", "1")]);
check("jb f(a: whole): whole jb g() cashout a bj; rotate a += 1; cashout g() bj; shill f(1) + f(5)", "8", null, [], null);
check("shill f(1); jb f(x: whole) cashout x bj", "", ?"rugged: 'f' was never real (line 1)", [], null);
check("jb g() cashout f(1 / 0) bj; degen jb g() bj cooked e jb shill e bj; jb f(x) cashout x bj; g()", "rugged: 'f' was never real (line 1)", ?"rugged: divided by zero (line 1)", [], ?[("g", "1")]);
check("jb f(x: whole) cashout x bj; f(1, 2)", "", ?"rugged: f takes 1 args, got 2 (line 1)", [], null);
check("jb f(x: whole, y) cashout x bj; f(1)", "", ?"rugged: f takes 2 args, got 1 (line 1)", [], null);
check("jb f(x: whole): decimal ape x > 1 jb cashout x bj bj; shill f(2); f(1)", "2.0", ?"rugged: f needs to cashout a decimal, got rekt (line 1)", [], ?[("f", "1")]);
check("jb f(w: wholes, n: whole) airdrop i in n jb shill i; shill w[(i + n) - 9007199254740991] bj bj; f(wholes([5, 6, 7]), 9007199254740991)", "0\n5\n1", ?"rugged: number too bullish for a whole (line 1)", [], ?[("f", "1")]);
check("jb f(w: wholes, n: whole) airdrop k in 2 jb airdrop i in n jb rotate i = i - 9007199254740991; shill k; shill w[(n + k) + i]; paperhands bj bj bj; f(wholes([5, 6, 7]), 9007199254740991)", "0\n5\n1", ?"rugged: number too bullish for a whole (line 1)", [], ?[("f", "1")]);
check("jb f(n: whole) airdrop i in n jb paperhands bj; airdrop i in n jb cashout \"early\" bj bj; shill f(9007199254740991)", "early", null, [], null);
check("jb f(n: whole) airdrop i in n jb ape i == 2 jb paperhands bj; shill i bj bj; f(1000000000)", "0\n1", null, [], null);

// division
check("shill 7 // 2; shill -7 // 2; shill 7 // -2; shill -7 % 2; shill 2 + 9 // 2 * 2; shill 1 // 5", "3\n-3\n-3\n-1\n10\n0", null, [], null);
check("shill 123456789012345678901234567890 // 10; allin xs = [5, 9]; rotate xs[1] //= 2; shill xs[3 // 2]", "12345678901234567890123456789\n4", null, [], null);
check("shill \"a\" // 2", "", ?"rugged: can't do that with str and num (line 1)", [], null);
check("shill 7 / 2; shill 6 / 2; shill -7 / 2; shill 1 / 3; shill 123456789012345678901234567890 / 10; allin n = 9; rotate n /= 2; shill n", "3.5\n3.0\n-3.5\n0.333333333333\n1.23456789012e+28\n4.5", null, [], null);
check("shill 7.0 // 2", "", ?"rugged: // only divides whole numbers, got 7.0. Use / for decimals (line 1)", [], null);
check("shill 2 // 7.0", "", ?"rugged: // only divides whole numbers, got 7.0. Use / for decimals (line 1)", [], null);
check("jb f(a: decimal, b: whole) degen jb shill a // b bj cooked e jb shill e bj; shill b // 2; shill b / 2; shill a / b bj; f(7, 5)", "rugged: // only divides whole numbers, got 7.0. Use / for decimals (line 1)\n2\n2.5\n1.4", null, [], null);
check("jb f(d: decimals, w: wholes, n: whole) rotate d[0] /= n; shill d; rotate w[0] //= n; shill w; degen jb rotate w[0] /= n bj cooked e jb shill e bj; degen jb rotate d[0] //= n bj cooked e jb shill e bj; bj; f(decimals([5]), wholes([9]), 2)", "[2.5]\n[4]\nrugged: a wholes list needs a whole number, got 2.0 (line 1)\nrugged: // only divides whole numbers, got 2.5. Use / for decimals (line 1)", null, [], null);
check("mint P(n: whole, x: decimal); allin p = P(9, 9); rotate p.n //= 2; rotate p.x /= 2; shill p; degen jb rotate p.x //= 2 bj cooked e jb shill e bj; rotate p.n /= 2", "P{n: 4, x: 4.5}\nrugged: // only divides whole numbers, got 4.5. Use / for decimals (line 1)", ?"rugged: P.n needs to be a whole number, got 2.0 (line 1)", [], null);
check("shill [1, 2][2 / 2]", "", ?"rugged: index needs a whole number, got 1.0 (line 1)", [], null);
check("shader f(n: whole) jb cashout n // 2 + n / 2 bj; shill f(5)", "4.5", null, [], null);
check("shader f(x) jb cashout x // 2 bj; shill f(5)", "", ?"rugged: // only divides whole numbers. Use / for decimals (line 1)", [], null);

// trailing commas
check("allin a = [1, 2,]; shill a; shill len([\n  1,\n  2,\n]); shill {\"a\": 1,}; jb f(x, y = 2,) cashout x + y bj; shill f(1,); shill []; shill {}", "[1, 2]\n2\n{a: 1}\n3\n[]\n{}", null, [], null);
check("shill [,]", "", ?"bad tokenomics: expected a value, got ',' (line 1)", [], null);
check("shill [1,,2]", "", ?"bad tokenomics: expected a value, got ',' (line 1)", [], null);
check("shill [1 2]", "", ?"bad tokenomics: expected ']', got 2 (line 1)", [], null);

// bits
check("shill [6 & 3, 6 | 3, 6 ^ 3, ~6, ~0, ~~5]", "[2, 7, 5, -7, -1, 5]", null, [], null);
check("shill [1 << 0, 1 << 10, 5 >> 1, 5 >> 9, 0 << 256, 3 >> 256]", "[1, 1024, 2, 0, 0, 0]", null, [], null);
check("shill [-6 & 3, -6 | 3, -6 ^ 3, -5 >> 1, -1 >> 200, -3 << 4]", "[2, -5, -7, -3, -1, -48]", null, [], null);
check("shill [4294967295 & 65535, 4294967296 | 1, 4294967295 ^ 4294967295, 2147483648 ^ -1, 9007199254740991 & 4611686018427387904]", "[65535, 4294967297, 0, -2147483649, 0]", null, [], null);
check("shill [1 << 53, 1 << 64, 1 << 256, -1 << 256]\nshill (1 << 200) >> 198", "[9007199254740992, 18446744073709551616, 115792089237316195423570985008687907853269984665640564039457584007913129639936, -115792089237316195423570985008687907853269984665640564039457584007913129639936]\n4", null, [], null);
check("allin big = 1 << 100\nshill [big & big - 1, (big | 7) & 255, big ^ big, ~big, ~big & 255, -big >> 98]", "[0, 7, 0, -1267650600228229401496703205377, 255, -4]", null, [], null);
check("shill -9007199254740991 & -2", "-9007199254740992", null, [], null);
check("shill -9007199254740991 ^ 1", "-9007199254740992", null, [], null);
check("shill (1 << 256) - 1 ^ 1 << 255", "57896044618658097711785492504343953926634992332820282019728792003956564819967", null, [], null);
check("shill [1 | 2 ^ 3 & 4 << 1, 1 + 1 << 2, 8 >> 1 + 1, 2 * 3 & 4 + 1]", "[3, 8, 2, 4]", null, [], null);
check("shill 5 & 1 == 1 and 4 | 1 > 4", "bullish", null, [], null);
check("shill [-~5, ~-5, ~[3][0], - -1 & 3]", "[6, 4, -4, 1]", null, [], null);
check("allin x = 12\nrotate x &= 10\nshill x\nrotate x |= 3\nshill x\nrotate x ^= 1\nshill x\nrotate x <<= 4\nshill x\nrotate x >>= 2\nshill x", "8\n11\n10\n160\n40", null, [], null);
check("allin b = {\"n\": 6}\nallin xs = [1, 2]\nrotate b.n ^= 2\nrotate xs[1] <<= 3\nshill [b, xs]", "[{n: 4}, [1, 16]]", null, [], null);
check("shill 1.5 & 1", "", ?"rugged: & | ^ ~ << and >> only work on whole numbers, got 1.5 (line 1)", [], null);
check("shill 1 | 2.0", "", ?"rugged: & | ^ ~ << and >> only work on whole numbers, got 2.0 (line 1)", [], null);
check("shill ~0.5", "", ?"rugged: & | ^ ~ << and >> only work on whole numbers, got 0.5 (line 1)", [], null);
check("shill 1 << 2.0", "", ?"rugged: & | ^ ~ << and >> only work on whole numbers, got 2.0 (line 1)", [], null);
check("shill 1 << -1", "", ?"rugged: can only shift by 0 to 256, got -1 (line 1)", [], null);
check("shill 1 >> 257", "", ?"rugged: can only shift by 0 to 256, got 257 (line 1)", [], null);
check("shill 1 << 1 << 256", "", ?"rugged: number too bullish (line 1)", [], null);
check("shill (1 << 256) ^ (1 << 256) - 1", "", ?"rugged: number too bullish (line 1)", [], null);
check("shill \"a\" & 1", "", ?"rugged: can't do that with str and num (line 1)", [], null);
check("shill bullish | bearish", "", ?"rugged: can't do that with bool and bool (line 1)", [], null);
check("shill ~rekt", "", ?"rugged: can't do that with rekt and num (line 1)", [], null);
check("jb f(x: whole): whole cashout x << 30 bj\nshill f(4)\nshill f(1 << 30)", "4294967296", ?"rugged: number too bullish for a whole (line 1)", [], null);
check("jb f(x: whole): whole cashout x << 255 bj\nshill f(0)\nshill f(4)", "0", ?"rugged: number too bullish for a whole (line 1)", [], null);
check("allin x: whole = 3\nrotate x <<= 300", "", ?"rugged: can only shift by 0 to 256, got 300 (line 2)", [], null);
check("allin x: whole = 3\nrotate x <<= 60", "", ?"rugged: number too bullish for a whole (line 2)", [], null);
check("jb f(x: whole, y: whole): whole cashout x & y bj\nshill f(-9007199254740991, -2)", "", ?"rugged: number too bullish for a whole (line 1)", [], null);
check("shader s(x) jb cashout rgb(x, 0.0, 1 & 1) bj", "", ?"rugged: a shader can't work on bits (line 1)", [], null);
check("shader s(x: whole) jb cashout rgb(~x, 0, 0) bj", "", ?"rugged: a shader can't work on bits (line 1)", [], null);
check("shill 1 &", "", ?"bad tokenomics: expected a value, got end of line (line 1)", [], null);
check("shill 1 <<= 2", "", ?"bad tokenomics: expected end of line, got '<<=' (line 1)", [], null);
check("shill ~", "", ?"bad tokenomics: expected a value, got end of line (line 1)", [], null);
check("allin a = 1\nrotate a & = 1", "", ?"bad tokenomics: expected '=', got '&' (line 2)", [], null);

// bytes
check("shill bytes(3)", "[0, 0, 0]", null, [], null);
check("allin b = bytes([0, 7, 255])\nshill [b, len(b), type(b), b[2], b[1] + 1]", "[[0, 7, 255], 3, \"bytes\", 255, 8]", null, [], null);
check("shill bytes(\"gm\")\nshill bytes(\"é 🚀\")\nshill bytes(\"\")", "[103, 109]\n[195, 169, 32, 240, 159, 154, 128]\n[]", null, [], null);
check("allin b = bytes(2)\nrotate b[0] = 255\nrotate b[1] |= 9\nrotate b[1] <<= 2\nshill b", "[255, 36]", null, [], null);
check("allin b = bytes(2)\nrotate b[0] = 256", "", ?"rugged: 256 doesn't fit in a bytes list (line 2)", [], null);
check("allin b = bytes(2)\nrotate b[0] -= 1", "", ?"rugged: -1 doesn't fit in a bytes list (line 2)", [], null);
check("allin b = bytes(2)\nrotate b[1] = 1.5", "", ?"rugged: a bytes list needs a whole number, got 1.5 (line 2)", [], null);
check("allin b = bytes(2)\nrotate b[2] = 1", "", ?"rugged: index 2 but there's only 2 (line 2)", [], null);
check("shill bytes([1, 300])", "", ?"rugged: 300 doesn't fit in a bytes list (line 1)", [], null);
check("shill bytes([1, \"a\"])", "", ?"rugged: a bytes list needs a num, got str (line 1)", [], null);
check("shill bytes(-1)", "", ?"rugged: bytes needs a length from 0 to 16777216 (line 1)", [], null);
check("shill bytes(16777217)", "", ?"rugged: bytes needs a length from 0 to 16777216 (line 1)", [], null);
check("shill bytes(rekt)", "", ?"rugged: bytes needs a length, a list or a str, got rekt (line 1)", [], null);
check("shill wholes(\"gm\")", "", ?"rugged: wholes needs a length or a list, got str (line 1)", [], null);
check("allin b = bytes([3, 1, 2])\nshill [slice(b, 1, 3), sort(b), reverse(b), copy(b), map(b, jb (x) cashout x * 2 bj), filter(b, jb (x) cashout x > 1 bj)]\nairdrop x in b jb shill x bj", "[[1, 2], [1, 2, 3], [2, 1, 3], [3, 1, 2], [6, 2, 4], [3, 2]]\n3\n1\n2", null, [], null);
check("shill [bytes([1]) == bytes([1]), bytes([1]) == bytes([2]), bytes([1]) == wholes([1]), bytes([1]) == [1]]", "[bullish, bearish, bearish, bearish]", null, [], null);
check("shill [wholes(bytes(\"a\")), bytes(wholes([5])), decimals(bytes([5])), bytes(bytes([6]))]", "[[97], [5], [5.0], [6]]", null, [], null);
check("allin b = bytes(1)\nallin c = b\nrotate c[0] = 5\nshill [b, same(b, c), same(b, copy(b))]", "[[5], bullish, bearish]", null, [], null);
check("push(bytes(1), 2)", "", ?"rugged: push needs a list, got bytes (line 1)", [], null);
check("jb f(b: bytes): whole allin n: whole = 0; airdrop x in b jb rotate n += x bj; cashout n bj\nshill f(bytes([200, 100]))\nshill f(wholes(2))", "300", ?"rugged: f needs b to be a bytes list, got wholes (line 3)", [], null);
check("jb f(b: bytes, n: whole): bytes airdrop i in len(b) jb rotate b[i] = b[i] ^ n bj; cashout b bj\nshill f(bytes(\"gm\"), 255)\nshill f(bytes(2), 256)", "[152, 146]", ?"rugged: 256 doesn't fit in a bytes list (line 1)", [], null);
check("jb f(n: whole): bytes allin b = bytes(n); airdrop i in n jb rotate b[i] = i * i bj; cashout b bj\nshill f(4)\nshill f(17)", "[0, 1, 4, 9]", ?"rugged: 256 doesn't fit in a bytes list (line 1)", [], null);
check("mint P(b: bytes)\nshill P(bytes(1))\nshill P([1])", "P{b: [0]}", ?"rugged: P needs b to be a bytes list, got list (line 3)", [], null);
check("shill bytes(1).x", "", ?"rugged: index needs a num, got str (line 1)", [], null);
check("allin b: bytez = 1", "", ?"rugged: there's no type called 'bytez', did you mean 'bytes'? (line 1)", [], null);

// names
check("shill 1\njb hit(l)\n  cashout summ(l)\nbj", "", ?"rugged: 'summ' was never real, did you mean 'sum'? (line 3)", [], null);
check("shill 1; shill sun([1])", "", ?"rugged: 'sun' was never real, did you mean 'sin' or 'sum'? (line 1)", [], null);
check("allin score = 1\njb f() rotate scor = 2 bj", "", ?"rugged: can't rotate 'scor', you never went allin, did you mean 'score'? (line 2)", [], null);
check("jb f() rotate zzz = 2 bj", "", ?"rugged: can't rotate 'zzz', you never went allin (line 1)", [], null);
check("shill 1; ape bearish jb allin money = 1; shill mony bj", "", ?"rugged: 'mony' was never real, did you mean 'money'? (line 1)", [], null);
check("jb f(speed, by = sped) cashout by bj", "", ?"rugged: 'sped' was never real, did you mean 'speed' or 'seed'? (line 1)", [], null);
check("ape bullish jb allin inner = 1 bj; shill inner", "", ?"rugged: 'inner' was never real (line 1)", [], null);
check("fork \"m\" as m; jb f() cashout m.bo bj", "", ?"rugged: m didn't launch 'bo', did you mean 'box'? (line 1)", [("m", "launch jb box() cashout 1 bj")], null);
check("fork \"m\"; shill 1", "", ?"rugged: 'nope' was never real (line 2 of m)", [("m", "launch jb box()\n  cashout nope bj")], null);
check("degen jb shill 1; shill nope bj cooked e jb shill e bj", "1\nrugged: 'nope' was never real (line 1)", null, [], null);
check("degen jb allin f = jb () rotate nope = 1 bj; f() bj cooked e jb shill e bj", "rugged: can't rotate 'nope', you never went allin (line 1)", null, [], null);
check("degen jb 1 // 0 bj cooked e jb shill ee bj", "", ?"rugged: 'ee' was never real (line 1)", [], null);
check("shill 1; degen jb 1 bj cooked e jb shill gone bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; degen jb 1 bj cooked e jb 1 bj; shill gone", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() shill {\"a\": gone} bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() shill {gone: 1} bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() dyor bullish, gone bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() hodl gone jb 1 bj bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() hodl bearish jb gone bj bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() airdrop i in gone jb 1 bj bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() airdrop i in 2 jb gone bj bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() cashout not gone bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() cashout -gone bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() cashout jb () gone bj bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() cashout len(gone) bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() allin xs = [1]; rotate xs[gone] = 1 bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() allin xs = [1]; rotate xs[0] = gone bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() cashout [1, gone] bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() cashout 1 + gone bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() cashout gone and bullish bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() ape bullish jb 1 bj fade jb gone bj bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() jb g(x) cashout g(x) bj; cashout gone bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() mint P(x = gone) bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("shill 1; jb f() allin gone2 = gone bj", "", ?"rugged: 'gone' was never real (line 1)", [], null);
check("fork \"m\"; degen jb rotate half = 1 bj cooked e jb shill e bj; jb f() jb mine() cashout mine bj; mint P(x); cashout [mine, P, half] bj; shill len(f())", "rugged: 'half' belongs to m, so you can't rotate it (line 1)\n3", null, [("m", "launch allin half = 0.5")], null);
check("fork \"m\"; jb f() rotate half = 1 bj; shill 2", "2", null, [("m", "launch allin half = 0.5")], null);
check("allin hit = 1; allin hitts = 2; shill hitt", "", ?"rugged: 'hitt' was never real, did you mean 'hit' or 'hitts'? (line 1)", [], null);
check("allin hita = 1; allin hitb = 1; allin hitc = 1; allin hitd = 1; shill hitt", "", ?"rugged: 'hitt' was never real, did you mean 'hita', 'hitb' or 'hitc'? (line 1)", [], null);
check("allin money = 1; jb f(money) cashout mony bj", "", ?"rugged: 'mony' was never real, did you mean 'money'? (line 1)", [], null);
check("allin xs = wholes(100000); shill sum(xs)", "", ?"out of liquidity (line 1)", [], null);

// big angles
check("airdrop x in [7000000000000000.0, 1000001.0, -1000001.0, 16777215.5, 16777216.0, -123456789.25, 10000000000.0, 3000000000000.0, 100000000000000.0, -9007199254740991.0, 12345678901234567.0, 100000000000000000.0, -100000000000000000.0, 31415926535897930.0] jb shill [sin(x), cos(x)] bj\nallin x = 1.5\nairdrop i in 12 jb rotate x *= 100000000000000000.0; shill sin(x) + cos(x) * 2 bj", "[0.80760318643, -0.589726286736]\n[0.599147439014, 0.800638711481]\n[-0.599147439014, 0.800638711481]\n[-0.984406719104, 0.175907394339]\n[-0.779563673218, 0.626322983292]\n[-0.994035282475, -0.109058962009]\n[-0.487506025088, 0.873119622677]\n[-0.920249813987, -0.39133141946]\n[-0.209408307496, -0.977828287969]\n[0.013949324588, -0.999902703438]\n[-0.625700536959, -0.780063355151]\n[-0.464530104835, -0.885557328298]\n[0.464530104835, -0.885557328298]\n[0.946765006078, -0.321925493346]\n-0.577028072397\n0.521940279787\n-2.19023980587\n0.947340992205\n1.30015043334\n-1.41468725698\n1.00416239469\n-0.894144229737\n-1.25384496812\n2.1496499083\n-2.08767539934\n2.1101240809", null, [], null);

// names
check("shill 1; jb f() cashout key(\"left\") bj", "1", null, [], null);
check("shill key(\"left\")", "", ?"rugged: 'key' was never real (line 1)", [], null);
check("jb later() cashout soon bj; allin soon = 3; shill later()", "3", null, [], null);
check("shill [sum([1, 2]), sum([1, 2.5]), sum([]), sum(wholes([4, 5])), sum(decimals([1, 2])), sum(decimals(0)), sum([9007199254740991, 1])]", "[3, 3.5, 0, 9, 3.0, 0.0, 9007199254740992]", null, [], null);
check("shill sum([1, \"a\"])", "", ?"rugged: sum needs a num, got str (line 1)", [], null);
check("shill sum(5)", "", ?"rugged: sum needs a list, got num (line 1)", [], null);
check("shill [min([3, 1, 2]), max([3, 1.5]), min([2.0]), max(bytes([1, 9])), min([1, 1.0]), max([1, 1.0]), min(4, 2)]", "[1, 3, 2.0, 9, 1, 1, 2]", null, [], null);
check("shill max([])", "", ?"rugged: max needs something in the list (line 1)", [], null);
check("shill min([1, \"a\"])", "", ?"rugged: min needs a num, got str (line 1)", [], null);
check("shill min(\"a\")", "", ?"rugged: min needs a list, got str (line 1)", [], null);
check("shill min(1, 2, 3)", "", ?"rugged: min takes 1 to 2 args, got 3 (line 1)", [], null);
check("shill min()", "", ?"rugged: min takes 1 to 2 args, got 0 (line 1)", [], null);
check("shill [all([]), any([]), all([bullish, bullish]), all([bullish, bearish]), any([bearish, bullish]), any([bearish])]", "[bullish, bearish, bullish, bearish, bullish, bearish]", null, [], null);
check("shill any([1])", "", ?"rugged: any needs bullish or bearish, got num (line 1)", [], null);
check("shill all({\"a\": 1})", "", ?"rugged: all needs a list, got bag (line 1)", [], null);
check("jb sum(x) cashout 9 bj; shill sum([1, 2]); allin any = 4; shill any", "9\n4", null, [], null);
check("shill sum([1]); jb sum(x) cashout 9 bj", "", ?"rugged: 'sum' was never real (line 1)", [], null);
check("fork \"m\"; jb sum(x) cashout 9 bj; shill [add([1, 2]), sum([1, 2])]", "[3, 9]", null, [("m", "launch jb add(x) cashout sum(x) bj")], null);
check("fork \"m\"; shill [all(1), sum([1])]", "[7, 1]", null, [("m", "launch jb all(x) cashout 7 bj")], null);

Debug.print(debug_show count # " tests passed, " # debug_show failed # " failed.");
if (failed > 0) Runtime.trap("not wagmi");
