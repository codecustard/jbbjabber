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
        const said = /called it in (\d+)$/.exec(out);
        if (!said) return 'With a top of ' + input + ', the last line should say "called it in" and the number of calls.';
        if (calls[calls.length - 1] !== input) return `With a top of ${input}, the bot's last call has to be ${input}.`;
        if (Number(said[1]) !== calls.length) return `With a top of ${input}, it made ${calls.length} calls but claims ${said[1]}.`;
        if (calls.length > 7) return `With a top of ${input}, it took ${calls.length} calls. The limit is 7.`;
        return null;
      },
      solutionFrom: ['allin call = low', 'allin call = (low + high) / 2'],
      hint: 'Every wrong call tells you "higher" or "lower". Call the middle and each answer throws away half the numbers. The middle of low and high is (low + high) / 2.',
      win: 'That trick is called binary search. It finds one name in a sorted list of a million in about 20 looks, and databases lean on the same idea. You built it in lesson 1.',
    },
  },
  {
    id: 'allin',
    title: 'Going all in',
    lead: 'A variable is a name for a value. Use allin to create one and rotate to change it. After that, the name works anywhere the value would.',
    points: [
      ['num', 'a number, like 5 or -200. Whole numbers stay whole, so 7 / 2 is 3. Write 7.0 / 2 to get 3.5.'],
      ['str', 'text, short for string. "5" is a str, even though it looks like a number.'],
      ['rotate x += 3', 'is short for rotate x = x + 3. It also works with -=, *=, /= and %=.'],
      ['input()', 'is what the user typed. It is always text, so wrap it in num( ) to do maths with it.'],
    ],
    demo: {
      code: 'allin coins = 5\nallin price = 20\nshill "worth: " + coins * price\n\nrotate coins += 3\nshill "bought the dip: " + coins * price\n\nshill type(coins)\nshill type("5")\nshill 7 / 2',
      python: 'coins = 5\nprice = 20\nprint("worth: " + str(coins * price))\n\ncoins += 3\nprint("bought the dip: " + str(coins * price))\n\nprint(type(coins))\nprint(type("5"))\nprint(7 // 2)',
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
];
LESSONS[1].build.code = LESSONS[1].demo.code;
LESSONS[1].build.input = '73';
LESSONS[1].build.solution = LESSONS[1].demo.code.replace(...LESSONS[1].build.solutionFrom);

const COMING = [
  ['To ape or to fade', 'Decisions', 'a buy and sell signal'],
  ['Diamond hands', 'Loops', 'FizzBuzz, the job interview classic'],
  ['jb and bj', 'Functions', 'a compound interest cope machine'],
  ['Bags', 'Lists and maps', 'a portfolio tracker'],
  ['Getting cooked', 'Handling errors', 'a portfolio that survives bad data'],
  ['Inside info', 'Functions as values', 'your own map and filter'],
  ['jbbj in jbbj', 'Final project', 'a small language, written in this one'],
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
