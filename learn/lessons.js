// Lesson content. Each exercise: starting code, a goal, tests [{ in, out }],
// optional must-haves [regex, message], a hint and a solution.
const LESSONS = [
  {
    id: 'gm',
    title: 'gm',
    lead: 'A program is a list of instructions. jbbj runs them from top to bottom, one at a time, and then it stops. That is the whole business model.',
    points: [
      ['shill', 'prints something. It is how a program talks to you.'],
      ['"quotes"', 'mark text. Without quotes, jbbj thinks you mean the name of something.'],
      ['nfa', 'starts a comment. jbbj ignores the rest of that line. It stands for "not financial advice".'],
      ['+', 'adds numbers. If either side is text, it glues them together.'],
    ],
    demo: {
      code: 'nfa my first program\nshill "gm, world"\nshill 2 + 2\nshill "coins: " + 5 * 100',
      python: '# my first program\nprint("gm, world")\nprint(2 + 2)\nprint("coins: " + str(5 * 100))',
      note: 'Change the text, press Run, see what happens. You cannot break anything. People have tried.',
    },
    fixes: [
      {
        id: 'gm-1', title: 'The unfinished gm', goal: 'It should print gm.',
        code: 'shill "gm', solution: 'shill "gm"', tests: [{ out: 'gm' }],
        hint: 'Text needs a quote at both ends.',
      },
      {
        id: 'gm-2', title: 'Bad spelling', goal: 'It should print wagmi.',
        code: 'nfa we are all gonna make it\nshil "wagmi"', solution: 'nfa we are all gonna make it\nshill "wagmi"', tests: [{ out: 'wagmi' }],
        hint: 'The error names a line, not a culprit. Look at the first word on that line.',
      },
      {
        id: 'gm-3', title: 'Two plus two is twenty-two', goal: 'It should print 4. There is no error message this time, only a wrong answer.',
        code: 'shill 2 + "2"', solution: 'shill 2 + 2', tests: [{ out: '4' }], must: [[/\+/, 'Keep the + in there. Fix the sum, don\'t just print the answer.']],
        hint: '"2" with quotes is text. 2 without quotes is a number.',
      },
    ],
    build: {
      id: 'gm-build', title: 'The pitch',
      goal: 'Print three lines: gm, then the number of minutes in a week with the words in front, then wagmi. Make jbbj do the multiplication.',
      expect: 'gm\nminutes in a week: 10080\nwagmi',
      code: 'nfa your pitch goes here\nshill "gm"\n',
      solution: 'nfa your pitch goes here\nshill "gm"\nshill "minutes in a week: " + 60 * 24 * 7\nshill "wagmi"',
      tests: [{ out: 'gm\nminutes in a week: 10080\nwagmi' }],
      must: [[/\*/, 'Right answer, but you did the multiplication yourself. Use * and make jbbj work for it.']],
      hint: 'A week is 60 * 24 * 7 minutes. Put "minutes in a week: " in front with a +.',
    },
  },
  {
    id: 'top',
    title: 'Call the top',
    lead: 'Here is a real program on day one. Something picks a number from 1 to 100, and this bot has to call it. You will not understand every word yet. Lessons 2 to 4 cover them properly. For now, run it and watch.',
    points: [
      ['allin', 'makes a named box and puts a value in it.'],
      ['rotate', 'changes what is in the box.'],
      ['hodl', 'repeats everything between jb and bj until told to stop.'],
      ['ape', 'does something only if a condition is true. fade is the "otherwise".'],
      ['paperhands', 'gets out of the loop early.'],
    ],
    demo: {
      top: true,
      code: 'allin top = num(input())\nallin low = 1\nallin high = 100\nallin calls = 0\n\nhodl bullish jb\n  allin call = low\n  rotate calls += 1\n  shill "is it " + call + "?"\n\n  ape call == top jb\n    paperhands\n  bj\n  ape call < top jb\n    rotate low = call + 1\n  bj fade jb\n    rotate high = call - 1\n  bj\nbj\n\nshill "called it in " + calls',
      python: 'top = int(input())\nlow = 1\nhigh = 100\ncalls = 0\n\nwhile True:\n    call = low\n    calls += 1\n    print("is it " + str(call) + "?")\n\n    if call == top:\n        break\n    if call < top:\n        low = call + 1\n    else:\n        high = call - 1\n\nprint("called it in " + str(calls))',
      note: 'It works. It is also embarrassing. The bot starts at 1 and tries every number in order, so a top of 73 takes 73 calls.',
    },
    fixes: [
      {
        id: 'top-1', title: 'The loop that never sells', goal: 'It should print 0, 1 and 2, each on its own line.',
        code: 'allin n = 0\nhodl n < 3 jb\n  shill n\nbj', solution: 'allin n = 0\nhodl n < 3 jb\n  shill n\n  rotate n += 1\nbj', tests: [{ out: '0\n1\n2' }],
        hint: 'n is 0 forever, so n < 3 is true forever. Something inside the loop has to rotate it.',
      },
      {
        id: 'top-2', title: 'Nothing opens it', goal: 'It should print up only.',
        code: 'ape 5 > 3\n  shill "up only"\nbj', solution: 'ape 5 > 3 jb\n  shill "up only"\nbj', tests: [{ out: 'up only' }],
        hint: 'jb opens, bj closes. Count them.',
      },
      {
        id: 'top-3', title: 'Launch delayed', goal: 'It should count down 3, 2, 1 and then print liftoff.',
        code: 'allin n = 3\nhodl n > 1 jb\n  shill n\n  rotate n -= 1\nbj\nshill "liftoff"', solution: 'allin n = 3\nhodl n > 0 jb\n  shill n\n  rotate n -= 1\nbj\nshill "liftoff"', tests: [{ out: '3\n2\n1\nliftoff' }],
        hint: 'When n is 1, is n > 1 true? This mistake is called an off-by-one error. It has outlived every bull market.',
      },
    ],
    build: {
      id: 'top-build', title: 'A bot that isn\'t embarrassing',
      goal: 'Upgrade the bot so it calls any number from 1 to 100 in 7 calls or fewer. One line is enough.',
      code: null, // starts from the demo
      inputs: Array.from({ length: 100 }, (_, i) => String(i + 1)),
      grader(out, input) {
        const calls = [...out.matchAll(/is it (\d+)\?/g)].map((m) => m[1]);
        if (/is it \d+\.\d/.test(out)) return 'It called a number with a decimal point. Divide with // and it stays whole.';
        const said = /called it in (\d+)$/.exec(out);
        if (!said) return 'With a top of ' + input + ', the last line should say "called it in" and the number of calls.';
        if (calls[calls.length - 1] !== input) return `With a top of ${input}, the bot's last call has to be ${input}.`;
        if (Number(said[1]) !== calls.length) return `With a top of ${input}, it made ${calls.length} calls but claims ${said[1]}.`;
        if (calls.length > 7) return `With a top of ${input}, it took ${calls.length} calls. The limit is 7.`;
        return null;
      },
      solutionFrom: ['allin call = low', 'allin call = (low + high) // 2'],
      hint: 'Every wrong call tells you "higher" or "lower". Call the middle and each answer throws away half the numbers. The middle of low and high is (low + high) // 2. The double slash divides and drops what is left over, so a call is never 50.5.',
      win: 'That trick is called binary search. It finds one name in a sorted list of a million in about 20 looks, and databases lean on the same idea. You built it in lesson 1.',
    },
  },
  {
    id: 'allin',
    title: 'Going all in',
    lead: 'A variable is a name for a value. Use allin to create one and rotate to change it. After that, the name works anywhere the value would.',
    points: [
      ['num', 'a number, like 5, -200 or 2.5.'],
      ['7 / 2', 'is 3.5. Dividing with / always gives a decimal. Use // to drop what is left over and get a whole number, so 7 // 2 is 3.'],
      ['str', 'text, short for string. "5" is a str, even though it looks like a number.'],
      ['rotate x += 3', 'is short for rotate x = x + 3. It also works with -=, *=, /=, //= and %=.'],
      ['input()', 'is what the user typed. It is always text, so wrap it in num( ) to do maths with it.'],
    ],
    demo: {
      code: 'allin coins = 5\nallin price = 20\nshill "worth: " + coins * price\n\nrotate coins += 3\nshill "bought the dip: " + coins * price\n\nshill type(coins)\nshill type("5")\nshill 7 / 2\nshill 7 // 2',
      python: 'coins = 5\nprice = 20\nprint("worth: " + str(coins * price))\n\ncoins += 3\nprint("bought the dip: " + str(coins * price))\n\nprint(type(coins))\nprint(type("5"))\nprint(7 / 2)\nprint(7 // 2)',
      note: 'Python uses = for both creating and changing. jbbj makes you say which one you mean, so a typo becomes an error and not a second variable.',
    },
    fixes: [
      {
        id: 'allin-1', title: 'Not in yet', goal: 'It should print 10.',
        code: 'rotate bags = 10\nshill bags', solution: 'allin bags = 10\nshill bags', tests: [{ out: '10' }],
        hint: 'You can\'t rotate out of something you never bought.',
      },
      {
        id: 'allin-2', title: 'It only looks like a number', goal: 'The user types an amount and it should print double. For 21, that is 42.',
        input: '21',
        code: 'allin coins = input()\nshill coins * 2', solution: 'allin coins = num(input())\nshill coins * 2', tests: [{ in: '21', out: '42' }, { in: '4', out: '8' }],
        hint: 'input() always gives you text. num( ) turns text into a number.',
      },
      {
        id: 'allin-3', title: 'The swap', goal: 'a and b should trade places, so it prints 2 and then 1. Keep using the variables.',
        code: 'allin a = 1\nallin b = 2\n\nrotate a = b\nrotate b = a\n\nshill a\nshill b', solution: 'allin a = 1\nallin b = 2\n\nallin old = a\nrotate a = b\nrotate b = old\n\nshill a\nshill b',
        tests: [{ out: '2\n1' }], must: [[/allin a = 1\b[\s\S]*allin b = 2\b[\s\S]*shill a\b[\s\S]*shill b\b/, 'Leave the first two and last two lines alone, and do the swap in between.']],
        hint: 'After the first rotate, both boxes hold 2 and the 1 is gone. Save it in a third variable first.',
      },
    ],
    build: {
      id: 'allin-build', title: 'Bag calculator',
      goal: 'The user types how many coins they have. They bought at 12 each and the price is now 30. Print what they paid, what it\'s worth and the profit.',
      input: '10',
      expect: 'paid: 120\nworth: 300\nprofit: 180',
      code: 'allin coins = num(input())\nallin bought = 12\nallin price = 30\n\n',
      solution: 'allin coins = num(input())\nallin bought = 12\nallin price = 30\n\nallin paid = coins * bought\nallin worth = coins * price\nshill "paid: " + paid\nshill "worth: " + worth\nshill "profit: " + (worth - paid)',
      tests: [10, 1, 0, 250].map((n) => ({ in: String(n), out: `paid: ${n * 12}\nworth: ${n * 30}\nprofit: ${n * 18}` })),
      hint: 'Make one variable for paid and one for worth. For the last line, put the subtraction in brackets: "profit: " + (worth - paid).',
      win: 'It takes any number of coins and gets it right. That is the difference between an answer and a program.',
    },
  },
  {
    id: 'ape',
    title: 'To ape or to fade',
    lead: 'So far your programs do the same thing every time. ape lets them decide. It asks a question, and the answer is either bullish or bearish. There is no maybe.',
    points: [
      ['bullish, bearish', 'the two answers. Other languages call them true and false.'],
      ['== and !=', 'ask if two things are equal, or not. One = puts a value in a box. Two = asks a question.'],
      ['fade ape', 'asks another question if the last answer was bearish. They go in order, and the first bullish one wins.'],
      ['and, or, not', 'join questions together. Each side has to be a whole question by itself.'],
    ],
    demo: {
      code: 'allin price = 42\n\nape price > 100 jb\n  shill "selling"\nbj fade ape price > 40 jb\n  shill "holding"\nbj fade jb\n  shill "buying"\nbj\n\nallin awake = bearish\nshill price > 40\nshill price > 40 and awake\nshill price > 100 or not awake',
      python: 'price = 42\n\nif price > 100:\n    print("selling")\nelif price > 40:\n    print("holding")\nelse:\n    print("buying")\n\nawake = False\nprint(price > 40)\nprint(price > 40 and awake)\nprint(price > 100 or not awake)',
      note: 'Change the price to 101, then to 40. At 40 it buys, because 40 is not more than 40. The edges are where the bugs live.',
    },
    fixes: [
      {
        id: 'ape-1', title: 'One = short', goal: 'It should print ten.',
        code: 'allin price = 10\nape price = 10 jb\n  shill "ten"\nbj', solution: 'allin price = 10\nape price == 10 jb\n  shill "ten"\nbj', tests: [{ out: 'ten' }],
        hint: 'Line 1 puts 10 in the box. Line 2 is supposed to ask a question about it.',
      },
      {
        id: 'ape-2', title: 'No legends here', goal: 'Over 90 is legend, over 0 is ok, and anything else is ngmi. Right now nobody is ever a legend.',
        input: '95',
        code: 'allin score = num(input())\nape score > 0 jb\n  shill "ok"\nbj fade ape score > 90 jb\n  shill "legend"\nbj fade jb\n  shill "ngmi"\nbj',
        solution: 'allin score = num(input())\nape score > 90 jb\n  shill "legend"\nbj fade ape score > 0 jb\n  shill "ok"\nbj fade jb\n  shill "ngmi"\nbj',
        tests: [{ in: '95', out: 'legend' }, { in: '50', out: 'ok' }, { in: '90', out: 'ok' }, { in: '0', out: 'ngmi' }],
        hint: '95 is over 0, so the first question already says bullish and the second is never asked. Put the pickiest question first.',
      },
      {
        id: 'ape-3', title: 'Half a question', goal: 'It should print lucky for 7 and for 11, and plain for anything else.',
        input: '11',
        code: 'allin n = num(input())\nape n == 7 or 11 jb\n  shill "lucky"\nbj fade jb\n  shill "plain"\nbj',
        solution: 'allin n = num(input())\nape n == 7 or n == 11 jb\n  shill "lucky"\nbj fade jb\n  shill "plain"\nbj',
        tests: [{ in: '11', out: 'lucky' }, { in: '7', out: 'lucky' }, { in: '8', out: 'plain' }],
        hint: 'You would say "is n 7 or 11?" out loud. jbbj reads it as "is n 7?" or "11", and 11 is not a question. Ask both in full.',
      },
    ],
    build: {
      id: 'ape-build', title: 'The signal',
      goal: 'The user types a price. Under 20, print ape in. Over 80, print take profit. Exactly 69, print nice. For everything else, print touch grass.',
      input: '15',
      expect: 'ape in',
      code: 'allin price = num(input())\n\n',
      solution: 'allin price = num(input())\n\nape price < 20 jb\n  shill "ape in"\nbj fade ape price > 80 jb\n  shill "take profit"\nbj fade ape price == 69 jb\n  shill "nice"\nbj fade jb\n  shill "touch grass"\nbj',
      tests: [[15, 'ape in'], [19, 'ape in'], [20, 'touch grass'], [50, 'touch grass'], [69, 'nice'], [80, 'touch grass'], [81, 'take profit'], [500, 'take profit']].map(([n, out]) => ({ in: String(n), out })),
      hint: 'Four answers need three questions: ape, fade ape, fade ape, and a plain fade for the rest. 20 and 80 themselves are touch grass, so use < and >.',
      win: 'Correct on both sides of every edge. Checking 19, 20 and 21 instead of only 15 is most of what testing is.',
    },
  },
  {
    id: 'loops',
    title: 'Diamond hands',
    lead: 'Computers never get bored, so make them repeat things. airdrop is for when you know how many times. hodl is for when you only know when to stop.',
    points: [
      ['airdrop n in 3', 'runs the block 3 times. n is 0, then 1, then 2. Counting starts at 0, like most of computing.'],
      ['hodl', 'keeps going while its question is bullish. Something inside has to change, or it goes on forever.'],
      ['paperhands', 'leaves the loop right now.'],
      ['btfd', 'skips the rest of this round and starts the next one.'],
    ],
    demo: {
      code: 'airdrop day in 3 jb\n  shill "day " + day\nbj\n\nallin total = 0\nairdrop n in 101 jb\n  rotate total += n\nbj\nshill "0 to 100 adds up to " + total\n\nallin bags = 1\nallin days = 0\nhodl bags < 1000 jb\n  rotate bags *= 2\n  rotate days += 1\nbj\nshill "past 1000 after " + days + " doublings"',
      python: 'for day in range(3):\n    print("day " + str(day))\n\ntotal = 0\nfor n in range(101):\n    total += n\nprint("0 to 100 adds up to " + str(total))\n\nbags = 1\ndays = 0\nwhile bags < 1000:\n    bags *= 2\n    days += 1\nprint("past 1000 after " + str(days) + " doublings")',
      note: 'The middle part is the most common loop there is: start a total outside, add to it inside, use it after.',
    },
    fixes: [
      {
        id: 'loops-1', title: 'Day zero', goal: 'It should print day 1, day 2 and day 3.',
        code: 'airdrop n in 3 jb\n  shill "day " + n\nbj', solution: 'airdrop n in 3 jb\n  shill "day " + (n + 1)\nbj', tests: [{ out: 'day 1\nday 2\nday 3' }],
        must: [[/airdrop/, 'Right output, but keep the loop. It has to work for 300 days too.']],
        hint: 'n goes 0, 1, 2 and you want 1, 2, 3. Put the sum in brackets, or the + will glue instead of add.',
      },
      {
        id: 'loops-2', title: 'The total that forgets', goal: 'It should add up 0, 1, 2, 3 and 4, and print 10.',
        code: 'airdrop n in 5 jb\n  allin total = 0\n  rotate total += n\nbj\nshill total', solution: 'allin total = 0\nairdrop n in 5 jb\n  rotate total += n\nbj\nshill total', tests: [{ out: '10' }],
        must: [[/airdrop/, 'Right answer, but keep the loop.']],
        hint: 'What you allin inside a block is gone at its bj, and this one also starts again from 0 every round. Make total before the loop.',
      },
      {
        id: 'loops-3', title: 'Stuck on two', goal: 'It should print 0, 1, 3 and 4. It skips 2 because we don\'t talk about 2.',
        code: 'allin n = 0\nhodl n < 5 jb\n  ape n == 2 jb\n    btfd\n  bj\n  shill n\n  rotate n += 1\nbj',
        solution: 'allin n = 0\nhodl n < 5 jb\n  ape n == 2 jb\n    rotate n += 1\n    btfd\n  bj\n  shill n\n  rotate n += 1\nbj', tests: [{ out: '0\n1\n3\n4' }],
        hint: 'btfd jumps straight back to the hodl line, so when n is 2 the last line never runs and n stays 2. "Out of liquidity" is jbbj giving up on a loop that never ends.',
      },
    ],
    build: {
      id: 'loops-build', title: 'Pump and dump',
      goal: 'The user types how far to count. Count up from 1. Say pump instead of any number that divides by 3, dump if it divides by 5, and pumpdump if it divides by both.',
      input: '15',
      expect: '1\n2\npump\n4\ndump\npump\n7\n8\npump\ndump\n11\npump\n13\n14\npumpdump',
      code: 'allin last = num(input())\n\n',
      solution: 'allin last = num(input())\n\nairdrop i in last jb\n  allin n = i + 1\n  ape n % 15 == 0 jb\n    shill "pumpdump"\n  bj fade ape n % 3 == 0 jb\n    shill "pump"\n  bj fade ape n % 5 == 0 jb\n    shill "dump"\n  bj fade jb\n    shill n\n  bj\nbj',
      tests: [15, 1, 5, 47].map((last) => ({ in: String(last), out: Array.from({ length: last }, (_, i) => ((i + 1) % 15 === 0 ? 'pumpdump' : (i + 1) % 3 === 0 ? 'pump' : (i + 1) % 5 === 0 ? 'dump' : i + 1)).join('\n') })),
      hint: '% is what is left over after dividing, so n % 3 == 0 asks "does 3 go into n?" A number that both go into is a number 15 goes into. Ask that one first, for the reason you met last lesson.',
      win: 'This is FizzBuzz, a real job interview question. Plenty of people with a degree have frozen on it. You did it with the word pumpdump.',
    },
  },
  {
    id: 'functions',
    title: 'jb and bj',
    lead: 'A function is a piece of program with a name. You write it once, then use it anywhere by saying the name. You have been using them since lesson 0: num( ) is one. Now you make your own.',
    points: [
      ['jb name(a, b)', 'starts a function. a and b are its arguments: boxes that get filled each time you use it.'],
      ['cashout', 'hands back an answer and leaves the function. Without it, you get rekt, which means nothing at all.'],
      ['shill or cashout?', 'shill shows a person. cashout gives the value back to the program, so it can be used for something.'],
      ['word = "gm"', 'in the brackets is a default, for when you leave that one out.'],
    ],
    demo: {
      code: 'jb double(n)\n  cashout n * 2\nbj\n\nshill double(21)\nshill double(double(5))\n\njb greet(name, word = "gm")\n  shill word + ", " + name\nbj\n\ngreet("ser")\ngreet("ser", "gn")',
      python: 'def double(n):\n    return n * 2\n\nprint(double(21))\nprint(double(double(5)))\n\ndef greet(name, word="gm"):\n    print(word + ", " + name)\n\ngreet("ser")\ngreet("ser", "gn")',
      note: 'double(double(5)) works from the inside out. The inner one cashes out 10, and the outer one gets that as its n.',
    },
    fixes: [
      {
        id: 'functions-1', title: 'Nothing came back', goal: 'It should print 5, not rekt.',
        code: 'jb add(a, b)\n  allin sum = a + b\nbj\n\nshill add(2, 3)', solution: 'jb add(a, b)\n  allin sum = a + b\n  cashout sum\nbj\n\nshill add(2, 3)', tests: [{ out: '5' }],
        must: [[/add\s*\(/, 'Keep using add. Fix it, don\'t fire it.']],
        hint: 'The function did the sum and kept it to itself. It has to cashout the answer.',
      },
      {
        id: 'functions-2', title: 'Said it, didn\'t give it', goal: 'The fee is a quarter. It should print 75 and nothing else.',
        code: 'jb fee(amount)\n  shill amount // 4\nbj\n\nshill 100 - fee(100)', solution: 'jb fee(amount)\n  cashout amount // 4\nbj\n\nshill 100 - fee(100)', tests: [{ out: '75' }],
        must: [[/fee\s*\(\s*100\s*\)/, 'Keep the last line using fee(100).']],
        hint: 'It shows 25 on the screen, but 100 - needs a value to take away. One word is wrong.',
      },
      {
        id: 'functions-3', title: 'One argument short', goal: 'It should print 10 and then 40. When nobody says a percent, it should be 5.',
        code: 'jb cut(amount, percent)\n  cashout amount * percent // 100\nbj\n\nshill cut(200)\nshill cut(200, 20)', solution: 'jb cut(amount, percent = 5)\n  cashout amount * percent // 100\nbj\n\nshill cut(200)\nshill cut(200, 20)', tests: [{ out: '10\n40' }],
        must: [[/shill cut\(200\)/, 'Leave shill cut(200) as it is. Change the function so it works.']],
        hint: 'Give percent a default, the way greet has word = "gm".',
      },
    ],
    build: {
      id: 'functions-build', title: 'The cope machine',
      goal: 'Finish grow. Every year it adds percent of the coins to the coins, and after all the years it cashes out how many there are. Everything stays a whole number, so divide with //.',
      input: '100',
      expect: 'after 1 year: 107\nafter 10 years: 190\nafter 30 years: 717',
      code: 'jb grow(coins, percent, years)\n  nfa your code here\nbj\n\nallin coins = num(input())\nshill "after 1 year: " + grow(coins, 7, 1)\nshill "after 10 years: " + grow(coins, 7, 10)\nshill "after 30 years: " + grow(coins, 7, 30)',
      solution: 'jb grow(coins, percent, years)\n  airdrop year in years jb\n    rotate coins += coins * percent // 100\n  bj\n  cashout coins\nbj\n\nallin coins = num(input())\nshill "after 1 year: " + grow(coins, 7, 1)\nshill "after 10 years: " + grow(coins, 7, 10)\nshill "after 30 years: " + grow(coins, 7, 30)',
      tests: [100, 0, 1000, 12345].map((n) => {
        const grow = (c, years) => { for (let i = 0; i < years; i++) c += Math.floor((c * 7) / 100); return c; };
        return { in: String(n), out: `after 1 year: ${grow(n, 1)}\nafter 10 years: ${grow(n, 10)}\nafter 30 years: ${grow(n, 30)}` };
      }),
      must: [[/jb grow\s*\(/, 'Keep grow as a function.']],
      hint: 'Loop once per year. Inside, the new coins are coins * percent // 100, so add that on. The cashout goes after the loop: inside it, you would leave after one year.',
      win: 'Three times the years gave you far more than three times the growth, because the extra coins grow too. That is compound interest. No real thing goes up 7% every single year, which is why it is called the cope machine.',
    },
  },
  {
    id: 'bags',
    title: 'Bags',
    lead: 'One box per value stops working when you have fifty values. A list holds many things in order. A bag holds many things by name. Between them they run most of the software on Earth.',
    points: [
      ['["a", "b"]', 'is a list. xs[0] is the first item. push(xs, "c") adds one to the end, and len(xs) counts them.'],
      ['{"a": 1}', 'is a bag. bags["a"] is 1. A name that isn\'t in there gives rekt.'],
      ['airdrop x in xs', 'goes through a list item by item. For a bag it goes through the names, in alphabetical order.'],
      ['has(bags, "a")', 'asks if a name is in there. split("a b", " ") cuts text into a list.'],
    ],
    demo: {
      code: 'allin coins = ["GMCOIN", "RUGZ", "NAPZ"]\nshill coins[0]\npush(coins, "LEFTSOCK")\nshill coins[3]\nshill len(coins)\n\nallin bags = {"RUGZ": 500, "GMCOIN": 3}\nrotate bags["NAPZ"] = 7\nrotate bags["GMCOIN"] += 1\nairdrop name in bags jb\n  shill name + ": " + bags[name]\nbj\nshill bags["LEFTSOCK"]',
      python: 'coins = ["GMCOIN", "RUGZ", "NAPZ"]\nprint(coins[0])\ncoins.append("LEFTSOCK")\nprint(coins[3])\nprint(len(coins))\n\nbags = {"RUGZ": 500, "GMCOIN": 3}\nbags["NAPZ"] = 7\nbags["GMCOIN"] += 1\nfor name in sorted(bags):\n    print(name + ": " + str(bags[name]))\nprint(bags.get("LEFTSOCK"))',
      note: 'These coins are made up. If one of them turns out to be real, that is not a sign.',
    },
    fixes: [
      {
        id: 'bags-1', title: 'Past the end', goal: 'It should print the last coin, NAPZ.',
        code: 'allin coins = ["GMCOIN", "RUGZ", "NAPZ"]\nshill coins[3]', solution: 'allin coins = ["GMCOIN", "RUGZ", "NAPZ"]\nshill coins[2]', tests: [{ out: 'NAPZ' }],
        must: [[/coins\s*\[|pop\s*\(/, 'Get it out of the list, don\'t just print the name.']],
        hint: 'There are 3 coins, but counting starts at 0, so they are 0, 1 and 2.',
      },
      {
        id: 'bags-2', title: 'Wrong bag', goal: 'It should print double the RUGZ, which is 1000.',
        code: 'allin bags = {"GMCOIN": 3, "RUGZ": 500}\nshill bags["rugz"] * 2', solution: 'allin bags = {"GMCOIN": 3, "RUGZ": 500}\nshill bags["RUGZ"] * 2', tests: [{ out: '1000' }],
        must: [[/bags\s*(\[|\.)/, 'Get the number out of the bag.']],
        hint: '"rugz" and "RUGZ" are different names. There is no "rugz", so you got rekt, and you can\'t double nothing.',
      },
      {
        id: 'bags-3', title: 'The backup that wasn\'t', goal: 'The backup should still have 2 coins after we add one to the real list, so it should print 3 and then 2.',
        code: 'allin coins = ["GMCOIN", "RUGZ"]\nallin backup = coins\npush(coins, "NAPZ")\n\nshill len(coins)\nshill len(backup)', solution: 'allin coins = ["GMCOIN", "RUGZ"]\nallin backup = copy(coins)\npush(coins, "NAPZ")\n\nshill len(coins)\nshill len(backup)', tests: [{ out: '3\n2' }],
        must: [[/shill len\(coins\)[\s\S]*shill len\(backup\)/, 'Leave the last two lines alone and make a real backup.']],
        hint: 'Both names point at the same list, like two people with the key to one house. copy( ) builds a second house.',
      },
    ],
    build: {
      id: 'bags-build', title: 'Portfolio tracker',
      goal: 'The user types coins with a space between them, and some come up more than once. Count how many there are of each, then print the total.',
      input: 'RUGZ GMCOIN RUGZ NAPZ RUGZ', words: true,
      expect: 'GMCOIN: 1\nNAPZ: 1\nRUGZ: 3\ntotal: 5',
      code: 'allin coins = split(input(), " ")\nallin bags = {}\n\n',
      solution: 'allin coins = split(input(), " ")\nallin bags = {}\n\nairdrop name in coins jb\n  ape not has(bags, name) jb\n    rotate bags[name] = 0\n  bj\n  rotate bags[name] += 1\nbj\n\nairdrop name in bags jb\n  shill name + ": " + bags[name]\nbj\nshill "total: " + len(coins)',
      tests: ['RUGZ GMCOIN RUGZ NAPZ RUGZ', 'NAPZ', 'B A B A', 'Z Y X Z Y Z'].map((s) => {
        const n = {};
        for (const w of s.split(' ')) n[w] = (n[w] || 0) + 1;
        return { in: s, out: [...Object.keys(n).sort().map((k) => `${k}: ${n[k]}`), `total: ${s.split(' ').length}`].join('\n') };
      }),
      hint: 'Go through coins. If the name isn\'t in the bag yet, put it in with 0. Then add 1. After that loop, a second one goes through the bag and prints it.',
      win: 'Counting things in a bag is behind word counts, vote tallies and top ten lists. Feed it a book and you have the most used words in the book.',
    },
  },
  {
    id: 'errors',
    title: 'Getting cooked',
    lead: 'Programs go wrong. Somebody types "lots" where a number should be, and everything stops. You can\'t prevent that, so good programs expect it and carry on.',
    points: [
      ['rugged: ...', 'means it broke while running. The message says what happened and on which line. Read it first, every time.'],
      ['degen jb ... bj', 'tries something risky.'],
      ['cooked e jb ... bj', 'comes right after, and only runs if the risky part broke. e is the message.'],
      ['dyor test, "why"', 'breaks it on purpose if the test is bearish. Use it to stop bad numbers before they do damage.'],
    ],
    demo: {
      code: 'jb share(coins, people)\n  dyor people > 0, "nobody to share with"\n  cashout coins // people\nbj\n\nairdrop word in ["4", "lots", "0", "5"] jb\n  degen jb\n    shill share(100, num(word))\n  bj cooked e jb\n    shill e\n  bj\nbj\nshill "still alive"',
      python: 'def share(coins, people):\n    assert people > 0, "nobody to share with"\n    return coins // people\n\nfor word in ["4", "lots", "0", "5"]:\n    try:\n        print(share(100, int(word)))\n    except Exception as e:\n        print(e)\nprint("still alive")',
      note: 'Two of the four broke, and the program carried on. Look at "lots": num doesn\'t complain, it just gives rekt, and line 2 breaks when it compares that with 0. Python stops at the conversion instead, and words its messages differently.',
    },
    fixes: [
      {
        id: 'errors-1', title: 'No seatbelt', goal: 'It should print "no coins" and then "done".',
        code: 'allin coins = 0\nshill 100 / coins\nshill "done"', solution: 'allin coins = 0\ndegen jb\n  shill 100 / coins\nbj cooked e jb\n  shill "no coins"\nbj\nshill "done"', tests: [{ out: 'no coins\ndone' }],
        must: [[/\bdegen\b[\s\S]*100 \/ coins[\s\S]*\bcooked\b/, 'Keep 100 / coins, and catch it with degen and cooked.']],
        hint: 'Put the risky line inside degen jb ... bj, and shill "no coins" inside cooked e jb ... bj.',
      },
      {
        id: 'errors-2', title: 'One bad coin', goal: 'Skip the bad one and add up the rest. It should print "skipped one" and then 15.',
        code: 'allin total = 0\ndegen jb\n  airdrop word in ["10", "moon", "5"] jb\n    rotate total += num(word)\n  bj\nbj cooked e jb\n  shill "skipped one"\nbj\nshill total', solution: 'allin total = 0\nairdrop word in ["10", "moon", "5"] jb\n  degen jb\n    rotate total += num(word)\n  bj cooked e jb\n    shill "skipped one"\n  bj\nbj\nshill total', tests: [{ out: 'skipped one\n15' }],
        must: [[/\bdegen\b/, 'Keep the degen. It is only in the wrong place.']],
        hint: 'When something breaks, everything left inside degen is skipped, and here that includes the rest of the loop. Put the loop outside and the degen inside.',
      },
      {
        id: 'errors-3', title: 'Backwards research', goal: 'You can only sell coins you have. It should print 7 and then "blocked".',
        code: 'jb sell(coins, amount)\n  dyor amount > coins, "not enough coins"\n  cashout coins - amount\nbj\n\nairdrop amount in [3, 50] jb\n  degen jb\n    shill sell(10, amount)\n  bj cooked e jb\n    shill "blocked"\n  bj\nbj', solution: 'jb sell(coins, amount)\n  dyor amount <= coins, "not enough coins"\n  cashout coins - amount\nbj\n\nairdrop amount in [3, 50] jb\n  degen jb\n    shill sell(10, amount)\n  bj cooked e jb\n    shill "blocked"\n  bj\nbj', tests: [{ out: '7\nblocked' }],
        must: [[/\bdyor\b/, 'Keep the dyor. Its test is the problem.']],
        hint: 'After dyor goes what has to be true for things to be fine, not what is wrong.',
      },
    ],
    build: {
      id: 'errors-build', title: 'The unruggable portfolio',
      goal: 'The user types amounts with a space between them, and some are nonsense. Add up the good ones. An amount is only good if it is a number above 0. Say which ones you skipped.',
      input: '10 moon 5 -3 20', words: true,
      expect: 'skipped moon\nskipped -3\ntotal: 35\ngood ones: 3',
      code: 'allin total = 0\nallin good = 0\n\nairdrop word in split(input(), " ") jb\n  nfa your code here\nbj\n\nshill "total: " + total\nshill "good ones: " + good',
      solution: 'allin total = 0\nallin good = 0\n\nairdrop word in split(input(), " ") jb\n  degen jb\n    allin amount = num(word)\n    dyor amount > 0, "has to be above 0"\n    rotate total += amount\n    rotate good += 1\n  bj cooked e jb\n    shill "skipped " + word\n  bj\nbj\n\nshill "total: " + total\nshill "good ones: " + good',
      tests: ['10 moon 5 -3 20', '1 2 3', 'wen lambo', '0 8 0', '-1 x 100 7 y'].map((s) => {
        const words = s.split(' '), good = words.filter((w) => Number(w) > 0);
        return { in: s, out: [...words.filter((w) => !good.includes(w)).map((w) => `skipped ${w}`), `total: ${good.reduce((n, w) => n + Number(w), 0)}`, `good ones: ${good.length}`].join('\n') };
      }),
      must: [[/\bdegen\b/, 'Catch the bad ones with degen and cooked.']],
      hint: 'Inside the loop: a degen that turns the word into a number, checks with dyor that it is above 0, then adds it. A word that isn\'t a number becomes rekt, and comparing rekt with 0 breaks, so the same dyor catches both. The cooked part says what was skipped.',
      win: 'Every form you have ever filled in does this. "Please enter a valid number" is a cooked block with manners.',
    },
  },
  {
    id: 'values',
    title: 'Inside info',
    lead: 'A function is a value, like a number or some text. You can put one in a box, hand it to another function, or get one back. It sounds like a trick. It is how most real programs are put together.',
    points: [
      ['double', 'without brackets is the function itself. double(5) runs it. Handing over double is a tip. Handing over double(5) is just 10.'],
      ['jb (n) ... bj', 'is a function with no name, for when you only need it once.'],
      ['map(xs, f)', 'makes a new list by running f on every item.'],
      ['filter(xs, f)', 'makes a new list with only the items where f cashes out bullish.'],
    ],
    demo: {
      code: 'jb double(n)\n  cashout n * 2\nbj\njb twice(f, x)\n  cashout f(f(x))\nbj\n\nshill twice(double, 5)\nshill twice(jb (n) cashout n + 1 bj, 5)\nshill map([1, 2, 3], double)\nshill filter([5, 50, 500], jb (n) cashout n > 10 bj)\n\njb counter()\n  allin count = 0\n  cashout jb ()\n    rotate count += 1\n    cashout count\n  bj\nbj\nallin next = counter()\nnext()\nshill next()',
      python: 'def double(n):\n    return n * 2\ndef twice(f, x):\n    return f(f(x))\n\nprint(twice(double, 5))\nprint(twice(lambda n: n + 1, 5))\nprint(list(map(double, [1, 2, 3])))\nprint(list(filter(lambda n: n > 10, [5, 50, 500])))\n\ndef counter():\n    count = 0\n    def step():\n        nonlocal count\n        count += 1\n        return count\n    return step\nnext = counter()\nnext()\nprint(next())',
      note: 'counter hands back a function that still remembers its own count, even though counter finished long ago. Programmers call that a closure.',
    },
    fixes: [
      {
        id: 'values-1', title: 'Too early', goal: 'Double every number. It should print [2, 4, 6].',
        code: 'jb double(n)\n  cashout n * 2\nbj\n\nshill map([1, 2, 3], double(2))', solution: 'jb double(n)\n  cashout n * 2\nbj\n\nshill map([1, 2, 3], double)', tests: [{ out: '[2, 4, 6]' }],
        must: [[/\bmap\s*\(/, 'Keep using map.']],
        hint: 'double(2) runs right away and leaves you with 4. map wants the function, not an answer from it.',
      },
      {
        id: 'values-2', title: 'Kept it to itself', goal: 'Keep only the prices above 10. It should print [50, 99].',
        code: 'allin prices = [3, 50, 8, 99]\nshill filter(prices, jb (n) n > 10 bj)', solution: 'allin prices = [3, 50, 8, 99]\nshill filter(prices, jb (n) cashout n > 10 bj)', tests: [{ out: '[50, 99]' }],
        must: [[/\bfilter\s*\(/, 'Keep using filter.']],
        hint: 'A function with no name still has to cashout its answer.',
      },
      {
        id: 'values-3', title: 'Shared wallet', goal: 'Each wallet should count its own coins, so it should print 1, 2 and then 1.',
        code: 'allin count = 0\njb wallet()\n  cashout jb ()\n    rotate count += 1\n    cashout count\n  bj\nbj\n\nallin yours = wallet()\nallin mine = wallet()\nshill yours()\nshill yours()\nshill mine()', solution: 'jb wallet()\n  allin count = 0\n  cashout jb ()\n    rotate count += 1\n    cashout count\n  bj\nbj\n\nallin yours = wallet()\nallin mine = wallet()\nshill yours()\nshill yours()\nshill mine()', tests: [{ out: '1\n2\n1' }],
        must: [[/shill yours\(\)\s+shill yours\(\)\s+shill mine\(\)/, 'Leave the last three lines alone. Fix wallet.']],
        hint: 'There is one count and both wallets use it. Make it inside wallet, so every wallet gets a new one.',
      },
    ],
    build: {
      id: 'values-build', title: 'Do your own map and filter',
      goal: 'Write map and filter yourself. my_map runs f on every item. my_filter keeps the items where f cashes out bullish. Both make a new list, and you can\'t use the built in ones.',
      input: '5 120 30 400', words: true,
      expect: '[10, 240, 60, 800]\n[120, 400]',
      code: 'jb my_map(xs, f)\n  nfa your code here\nbj\n\njb my_filter(xs, f)\n  nfa your code here\nbj\n\nallin prices = my_map(split(input(), " "), num)\nshill my_map(prices, jb (p) cashout p * 2 bj)\nshill my_filter(prices, jb (p) cashout p >= 100 bj)',
      solution: 'jb my_map(xs, f)\n  allin out = []\n  airdrop x in xs jb\n    push(out, f(x))\n  bj\n  cashout out\nbj\n\njb my_filter(xs, f)\n  allin out = []\n  airdrop x in xs jb\n    ape f(x) jb\n      push(out, x)\n    bj\n  bj\n  cashout out\nbj\n\nallin prices = my_map(split(input(), " "), num)\nshill my_map(prices, jb (p) cashout p * 2 bj)\nshill my_filter(prices, jb (p) cashout p >= 100 bj)',
      tests: ['5 120 30 400', '1', '100 99 101', '7 7 7'].map((s) => {
        const n = s.split(' ').map(Number);
        return { in: s, out: `[${n.map((x) => x * 2).join(', ')}]\n[${n.filter((x) => x >= 100).join(', ')}]` };
      }),
      must: [[/^(?![\s\S]*\b(?:map|filter)\s*\()/, 'No built in map or filter. That is insider trading.'], [/\bmy_map\s*\([\s\S]*\bmy_filter\s*\(/, 'Keep both my_map and my_filter.']],
      hint: 'Both start with an empty list and cash it out at the end. In between, loop over xs. my_map pushes f(x). my_filter pushes x, but only if f(x) is bullish.',
      win: 'Look at the line that makes prices: it hands num, a function that comes with jbbj, to one you wrote. Yours works as well as the built in one.',
    },
  },
];
LESSONS[1].build.code = LESSONS[1].demo.code;
LESSONS[1].build.input = '73';
LESSONS[1].build.solution = LESSONS[1].demo.code.replace(...LESSONS[1].build.solutionFrom);

const COMING = [
  ['The final project', 'Everything at once', 'something worth showing off'],
];

// Runs an exercise. Returns null on a pass, or what went wrong.
function grade(ex, code, run) {
  const cases = ex.inputs ? ex.inputs.map((i) => ({ in: i })) : ex.tests;
  for (const t of cases) {
    const r = run(code, t.in || '', 200000);
    const given = t.in === undefined || cases.length === 1 ? '' : `When the input is ${t.in}: `;
    if (r.error) return given + r.error;
    const wrong = ex.inputs ? ex.grader(r.output, t.in) : null;
    if (wrong) return wrong;
    if (!ex.inputs && r.output !== t.out) {
      if (!r.output) return given + 'It printed nothing.';
      const want = t.out.split('\n'), got = r.output.split('\n');
      const i = [...want, ''].findIndex((w, n) => w !== got[n]);
      if (i >= want.length) return `${given}Line ${i + 1} should not be there: ${got[i]}`;
      return `${given}Line ${i + 1} should be ${want[i]}, ${got[i] === undefined ? 'but the output stops before that' : 'not ' + (got[i] || 'blank')}.`;
    }
  }
  const stripped = code.replace(/\bnfa\b.*/g, '').replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
  for (const [re, msg] of ex.must || []) if (!re.test(stripped)) return msg;
  return null;
}
if (typeof module !== 'undefined') module.exports = { LESSONS, COMING, grade };
