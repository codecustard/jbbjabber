import Char "mo:core/Char";
import Float "mo:core/Float";
import Int "mo:core/Int";
import Nat "mo:core/Nat";
import Nat32 "mo:core/Nat32";
import Order "mo:core/Order";
import Text "mo:core/Text";
import VarArray "mo:core/VarArray";

/// Decimals as text and back, the maths functions, and random numbers. All worked out here,
/// bit for bit as in js/jbbj.js, so a program gives the same answers in both.
module {
  let exact = 9_007_199_254_740_992; // 2^53: whole numbers up to here fit in a decimal
  let two32 = 4_294_967_296.0;

  // ---- exact values ----

  func bits(n : Nat) : Nat {
    var left = n;
    var k = 0;
    while (left >= 0x1_0000_0000_0000_0000) { left /= 0x1_0000_0000_0000_0000; k += 64 };
    while (left > 0) { left /= 2; k += 1 };
    k;
  };
  // x times 2 to the power of n.
  func scale(x : Float, n : Int) : Float {
    var r = x;
    var k = Int.abs n;
    while (k >= 32) { r := if (n > 0) r * two32 else r / two32; k -= 32 };
    while (k > 0) { r := if (n > 0) r * 2.0 else r / 2.0; k -= 1 };
    r;
  };

  /// num / den, as the nearest decimal. A tie goes to the even one.
  public func ratio(num : Nat, den : Nat) : Float {
    if (num == 0) return 0.0;
    func at(s : Int) : (Nat, Nat, Nat) {
      let n = if (s > 0) num * 2 ** Int.abs s else num;
      let d = if (s < 0) den * 2 ** Int.abs s else den;
      (n / d, n % d, d);
    };
    // Enough places after the point for 53 bits, or as many as there can be.
    var s : Int = 53 - (bits num - bits den : Int);
    if (s <= 1074) { if (at(s).0 >= exact) s -= 1 } else s := 1074;
    let (q, r, d) = at s;
    let up = r * 2 > d or (r * 2 == d and q % 2 == 1);
    scale(Int.toFloat(if up q + 1 else q), -s);
  };
  public func fromInt(n : Int) : Float {
    let a = Int.abs n;
    if (a <= exact) return Int.toFloat n;
    let r = ratio(a, 1);
    if (n < 0) -r else r;
  };
  // A finite x that's 0 or more, as num / den.
  func parts(x : Float) : (Nat, Nat) {
    var m = x;
    var e : Int = 0;
    while (m >= 9_007_199_254_740_992.0) { m /= 2.0; e += 1 };
    while (m < 1_000_000.0 and m != Float.floor m) { m *= two32; e -= 32 };
    while (m != Float.floor m) { m *= 2.0; e -= 1 };
    let n = Int.abs(Float.toInt m);
    if (e >= 0) (n * 2 ** Int.abs e, 1) else (n, 2 ** Int.abs e);
  };
  /// The whole number a decimal with nothing after its point is.
  public func toInt(x : Float) : Int {
    let n : Int = parts(Float.abs x).0 / parts(Float.abs x).1;
    if (x < 0.0) -n else n;
  };
  /// Halves go up.
  public func round(x : Float) : Int {
    let f = Float.floor x;
    toInt(f) + (if (x - f >= 0.5) 1 else 0);
  };
  public func isWhole(x : Float) : Bool { x == Float.floor x };
  public func isFinite(x : Float) : Bool { x - x == 0.0 };

  /// Compares a whole number with a decimal exactly.
  public func compare(n : Int, x : Float) : Order.Order {
    if (Int.abs n <= exact) return Float.compare(Int.toFloat n, x);
    let f = Float.floor x;
    let c = Int.compare(n, toInt f);
    if (c == #equal and f < x) #less else c;
  };

  // ---- text ----

  func zeros(n : Nat) : Text { var s = ""; for (_ in Nat.range(0, n)) s #= "0"; s };
  func pad(s : Text, n : Nat) : Text { if (s.size() >= n) s else zeros(n - s.size() : Nat) # s };
  func cut(s : Text, from : Nat, to : Nat) : Text {
    var i = 0;
    var r = "";
    for (c in s.chars()) { if (i >= from and i < to) r #= Text.fromChar c; i += 1 };
    r;
  };

  // x as p digits, and which power of ten the first one is.
  func digits(x : Float, p : Nat) : (Nat, Int) {
    let (num, den) = parts x;
    var k : Int = 0;
    if (num >= den) k := (Nat.toText(num / den)).size() - 1 : Int else {
      var n = num;
      while (n < den) { n *= 10; k -= 1 };
    };
    let up : Int = p - 1 - k;
    let a = if (up > 0) num * 10 ** Int.abs up else num;
    let b = if (up < 0) den * 10 ** Int.abs up else den;
    let d = (a * 2 + b) / (b * 2);
    if (d == 10 ** p) (d / 10, k + 1) else (d, k);
  };
  // Those digits, written the way JavaScript writes a number.
  func written(d : Nat, k : Int) : Text {
    var n = d;
    while (n % 10 == 0) n /= 10;
    let s = Nat.toText n;
    let len = s.size();
    if (k >= 0 and k < 21) {
      let whole = Int.abs k + 1;
      return if (len <= whole) s # zeros(whole - len : Nat) else cut(s, 0, whole) # "." # cut(s, whole, len);
    };
    if (k < 0 and k >= -6) return "0." # zeros(Int.abs k - 1 : Nat) # s;
    cut(s, 0, 1) # (if (len > 1) "." # cut(s, 1, len) else "") # "e" # (if (k < 0) "-" else "+") # Nat.toText(Int.abs k);
  };

  func value(d : Nat, p : Nat, k : Int) : Float {
    let e : Int = k - p + 1;
    if (e >= 0) ratio(d * 10 ** Int.abs e, 1) else ratio(d, 10 ** Int.abs e);
  };
  // The fewest digits that are still this number.
  func shortest(x : Float) : Text {
    var p = 1;
    loop {
      let (d, k) = digits(x, p);
      if (p >= 17 or value(d, p, k) == x) return written(d, k);
      p += 1;
    };
  };

  /// How shill shows a decimal: up to 12 digits.
  public func toText(x : Float) : Text {
    if (x == 0.0) return "0.0";
    let a = Float.abs x;
    let s = if (isWhole a and a < 1_000_000_000_000_000.0) Int.toText(toInt a) # ".0" else {
      let (d, k) = digits(a, 12);
      // This close to 0, numbers are so far apart that fewer digits say the same.
      if (k < -307) shortest(value(d, 12, k)) else written(d, k);
    };
    if (x < 0.0) "-" # s else s;
  };
  /// With a set number of digits after the point.
  public func fixed(x : Float, places : Nat) : Text {
    let a = Float.abs x;
    let s = if (a >= 1_000_000_000_000_000_000_000.0) {
      return (if (x < 0.0) "-" else "") # shortest a;
    } else {
      let (num, den) = parts a;
      let n = Nat.toText((num * 10 ** places * 2 + den) / (den * 2));
      if (places == 0) n else {
        let t = pad(n, places + 1);
        cut(t, 0, t.size() - places : Nat) # "." # cut(t, t.size() - places : Nat, t.size());
      };
    };
    if (x < 0.0 and Text.contains(s, #predicate(func c = c != '0' and c != '.'))) "-" # s else s;
  };

  /// Reads "12", "-3" or "0.5", all digits with an optional sign and point. null if it's
  /// anything else. #big if it's more than a number can be.
  public func fromText(s : Text) : ?{ #num : Int; #dec : Float; #big } {
    var n = 0;
    var used = 0; // digits in n, not counting zeros in front
    var whole = 0; // digits before the point
    var after = 0; // and after it
    var skipped = 0; // the ones past what can matter, before the point
    var sticky = false;
    var point = false;
    var negative = false;
    var first = true;
    for (c in s.chars()) {
      if (first and (c == '-' or c == '+')) negative := c == '-' else if (c == '.') {
        if (point or whole == 0) return null;
        point := true;
      } else if (c >= '0' and c <= '9') {
        let d = Nat32.toNat(Char.toNat32 c - 48);
        if (point) after += 1 else whole += 1;
        if (used >= 1_200) {
          if (d > 0) sticky := true;
          if (point) after -= 1 else skipped += 1;
        } else { n := n * 10 + d; if (n > 0) used += 1 };
      } else return null;
      first := false;
    };
    if (whole == 0) return null;
    if (not point) {
      if (s.size() > 78) return null;
      return ?#num(if negative -n else n);
    };
    if (after == 0 and not sticky and used < 1_200) return null;
    if (sticky) { n := n * 10 + 1; after += 1 };
    if (used + skipped > after + 400) return ?#big;
    if (after > used + 400) return ?#dec(if negative -0.0 else 0.0);
    let x = ratio(n * 10 ** skipped, 10 ** after);
    ?#dec(if negative -x else x);
  };
  // ---- maths ----
  //
  // The method and its numbers are from fdlibm, which comes with this notice:
  //
  //   Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
  //   Developed at SunPro, a Sun Microsystems, Inc. business.
  //   Permission to use, copy, modify, and distribute this
  //   software is freely granted, provided that this notice
  //   is preserved.

  // 2 / pi, 24 bits at a time. There's enough of it for the biggest number there is.
  let slices : [Float] = [
    10680707.0, 7228996.0, 1387004.0, 2578385.0, 16069853.0, 12639074.0, 9804092.0, 4427841.0, 16666979.0,
    11263675.0, 12935607.0, 2387514.0, 4345298.0, 14681673.0, 3074569.0, 13734428.0, 16653803.0, 1880361.0,
    10960616.0, 8533493.0, 3062596.0, 8710556.0, 7349940.0, 6258241.0, 3772886.0, 3769171.0, 3798172.0,
    8675211.0, 12450088.0, 3874808.0, 9961438.0, 366607.0, 15675153.0, 9132554.0, 7151469.0, 3571407.0,
    2607881.0, 12013382.0, 4155038.0, 6285869.0, 7677882.0, 13102053.0, 15825725.0, 473591.0, 9065106.0,
    15363067.0, 6271263.0, 9264392.0, 5636912.0, 4652155.0, 7056368.0, 13614112.0, 10155062.0, 1944035.0
  ];
  // The same as turn below, for numbers over a million. x times 2 / pi is worked out like by
  // hand, in columns of 24 bits, so nothing gets rounded. Whole turns don't matter, so the
  // columns that only hold those are left out.
  func spins(x : Float) : (Int, Float, Float) {
    let lot = 16777216.0;
    let bit24 = 1.0 / lot;
    var z = Float.abs x;
    var at = 0;
    while (z >= lot) { z := z * bit24; at += 1 };
    let a = Float.floor z;
    z := (z - a) * lot;
    let b = Float.floor z;
    z := (z - b) * lot;
    let c = Float.floor z;
    let d = (z - c) * lot;
    func part(i : Int) : Float { if (i < 0) 0.0 else slices[Int.abs i] };
    func column(s : Int) : Float { a * part s + b * part(s - 1) + c * part(s - 2) + d * part(s - 3) };
    var over = 0.0;
    var scale = bit24 * bit24 * bit24 * bit24 * bit24 * bit24 * bit24;
    let rest = VarArray.repeat<Float>(0.0, 7);
    var i : Int = 6;
    while (i >= 0) {
      let n = column(at + i) + over;
      over := Float.floor(n * bit24);
      rest[Int.abs i] := (n - over * lot) * scale;
      scale := scale * lot;
      i -= 1;
    };
    var n = (column(at - 1) + over) % 4.0;
    if (rest[0] >= 0.5) { n += 1.0; rest[0] -= 1.0 };
    // What's left of a quarter turn, as hi + lo, and that times pi / 2.
    var hi = 0.0;
    i := 6;
    while (i >= 0) { hi += rest[Int.abs i]; i -= 1 };
    var lo = rest[0] - hi;
    for (j in rest.keys()) if (j > 0) lo += rest[j];
    let p = hi * 1.5707963267948966;
    let s = hi * 134217729.0;
    let h = s - (s - hi);
    let l = hi - h;
    let q = ((h * 1.5707963407039642 - p) + h * (-1.3909067675399456e-08) + l * 1.5707963407039642) + l * (-1.3909067675399456e-08);
    let r = q + hi * 6.123233995736766e-17 + lo * 1.5707963267948966;
    let y = p + r;
    let y1 = r - (y - p);
    if (x < 0.0) (-(Float.toInt n), -y, -y1) else (Float.toInt n, y, y1);
  };
  // x as a number of quarter turns, plus what's left as two parts.
  func turn(x : Float) : (Int, Float, Float) {
    if (x > 1.0e6 or x < -1.0e6) return spins x;
    let n = Float.floor(x * 0.6366197723675814 + 0.5);
    let a = x - n * 1.5707963267341256;
    let b = n * 6.077100506303966e-11;
    let r = a - b;
    let w = n * 2.0222662487959506e-21 - ((a - r) - b);
    let y0 = r - w;
    (Float.toInt n, y0, (r - y0) - w);
  };
  func sine(x : Float, y : Float) : Float {
    let z = x * x;
    let v = z * x;
    let r = 8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)));
    x - ((z * (0.5 * y - v * r) - y) + v * 1.66666666666666324348e-1);
  };
  func cosine(x : Float, y : Float) : Float {
    let z = x * x;
    let h = 0.5 * z;
    let w = 1.0 - h;
    let r = z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11)))));
    w + (((1.0 - w) - h) + (z * r - x * y));
  };
  func wave(x : Float, shift : Int) : Float {
    let (n, a, b) = turn x;
    let k = ((n + shift) % 4 + 4) % 4;
    let s = if (k % 2 == 1) cosine(a, b) else sine(a, b);
    if (k >= 2) -s else s;
  };
  public func sin(x : Float) : Float { wave(x, 0) };
  public func cos(x : Float) : Float { wave(x, 1) };

  func twos(n : Int) : Float { scale(1.0, n) };
  public func exp(x : Float) : Float {
    if (x > 709.782712893384) return 1.0 / 0.0;
    if (x < -745.1332191019411) return 0.0;
    let f = Float.floor(x * 1.44269504088896338700 + 0.5);
    let hi = x - f * 6.93147180369123816490e-1;
    let lo = f * 1.90821492927058770002e-10;
    let r = hi - lo;
    let t = r * r;
    let c = r - t * (1.66666666666666019037e-1 + t * (-2.77777777770155933842e-3 + t * (6.61375632143793436117e-5 + t * (-1.65339022054652515390e-6 + t * 4.13813679705723846039e-8))));
    let y = 1.0 - ((lo - (r * c) / (2.0 - c)) - hi);
    let n = Float.toInt f;
    if (n > 1000) y * twos(1000) * twos(n - 1000) else if (n < -1000) y * twos(-1000) * twos(n + 1000) else y * twos n;
  };
  public func log(given : Float) : ?Float {
    if (given <= 0.0) return null;
    var x = given;
    var n = 0.0;
    while (x >= 18446744073709551616.0) { x /= 18446744073709551616.0; n += 64.0 };
    while (x < 1.0 / 18446744073709551616.0) { x *= 18446744073709551616.0; n -= 64.0 };
    while (x >= 1.4142135623730951) { x /= 2.0; n += 1.0 };
    while (x < 0.7071067811865476) { x *= 2.0; n -= 1.0 };
    let f = x - 1.0;
    let s = f / (2.0 + f);
    let z = s * s;
    let w = z * z;
    let h = 0.5 * f * f;
    let r = w * (3.999999999940941908e-1 + w * (2.222219843214978396e-1 + w * 1.531383769920937332e-1)) + z * (6.666666666666735130e-1 + w * (2.857142874366239149e-1 + w * (1.818357216161805012e-1 + w * 1.479819860511658591e-1)));
    ?(n * 6.93147180369123816490e-1 - ((h - (s * (h + r) + n * 1.90821492927058770002e-10)) - f));
  };
  let arcs = [3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.11111104054623557880e-1, 9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2, 4.97687799461593236017e-2, -3.65315727442169155270e-2, 1.62858201153657823623e-2];
  func arc(given : Float) : Float {
    let (x, hi, lo) = if (given >= 2.4375) (-1.0 / given, 1.5707963267948966, 6.123233995736766e-17) else if (given >= 1.1875) ((given - 1.5) / (1.0 + 1.5 * given), 0.982793723247329, 1.3903311031230998e-17) else if (given >= 0.6875) ((given - 1.0) / (given + 1.0), 0.7853981633974483, 3.061616997868383e-17) else if (given >= 0.4375) ((2.0 * given - 1.0) / (2.0 + given), 0.4636476090008061, 2.2698777452961687e-17) else (given, 0.0, 0.0);
    let z = x * x;
    var s = 0.0;
    var i = 11;
    while (i > 0) { i -= 1; s := arcs[i] + z * s };
    hi - ((x * z * s - lo) - x);
  };
  public func atan2(y : Float, x : Float) : Float {
    if (x == 0.0 and y == 0.0) return 0.0;
    let a = if (x == 0.0) 1.5707963267948966 else arc(Float.abs(y / x));
    let b = if (x < 0.0) 3.141592653589793 - (a - 1.2246467991473532e-16) else a;
    if (y < 0.0) -b else b;
  };

  // ---- random ----

  /// Random numbers from a seed: the same seed gives the same numbers. This is sfc32, by
  /// Chris Doty-Humphrey, in the public domain. Gives 0 to size - 1, all equally likely.
  public func dice(seed : Int) : Nat -> Nat {
    let two64 = 0x1_0000_0000_0000_0000;
    let n = Int.abs((seed % two64 + two64) % two64);
    var a = Nat32.fromNat(n % 0x1_0000_0000);
    var b = Nat32.fromNat(n / 0x1_0000_0000);
    var c : Nat32 = 0x6a62626a;
    var d : Nat32 = 1;
    func next() : Nat {
      let t = a +% b +% d;
      d +%= 1;
      a := b ^ (b >> 9);
      b := c +% (c << 3);
      c := (c << 21) | (c >> 11);
      c +%= t;
      Nat32.toNat t;
    };
    for (_ in Nat.range(0, 15)) ignore next();
    func(size : Nat) : Nat {
      let big = size > 0x1_0000_0000;
      let all = if big exact else 0x1_0000_0000;
      let fair = all - (all % size) : Nat;
      loop {
        let r = if big { let high = next() / 2048; high * 0x1_0000_0000 + next() } else next();
        if (r < fair) return r % size;
      };
    };
  };
};
