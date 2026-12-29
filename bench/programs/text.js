const WORDS = ['moon', 'diamond', 'hands', 'paper', 'airdrop', 'degen', 'ape', 'bag', 'liquidity', 'whale', 'shill', 'gm'];
let answer = '';
function work() {
  const picked = [];
  let s = 7;
  for (let i = 0; i < 4000; i++) {
    s = s * 16807 % 2147483647;
    picked.push(WORDS[s % 12]);
  }
  const story = picked.join(' ');

  const counts = new Map(), turned = [];
  for (const word of story.toUpperCase().split(' ')) {
    if (counts.has(word)) counts.set(word, counts.get(word) + 1);
    else counts.set(word, 1);
    turned.push([...word].reverse().join(''));
  }

  let vowels = 0, check = 0;
  for (const c of turned.join('-')) {
    if (c === 'A' || c === 'E' || c === 'I' || c === 'O' || c === 'U') vowels++;
    check = (check * 31 + c.codePointAt(0)) % 1000003;
  }
  let line = '';
  for (const k of [...counts.keys()].sort()) line += k + '=' + counts.get(k) + ' ';
  answer = `${line}${vowels} ${check}`;
}
bench(work, () => answer);
