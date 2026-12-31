// list.jbbj, written for React.
import { createElement as h, memo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

const first = () => Array.from({ length: 1000 }, (_, id) => ({ id, words: `Thing ${id}` }));
function Line({ words }) {
  const [hits, setHits] = useState(0);
  return h('div', { className: 'row' }, h('p', { className: 'text' }, words), h('button', { type: 'button', className: 'button', onClick: () => setHits((n) => n + 1) }, hits));
}
const Still = memo(Line);
function All({ still }) {
  const [things, setThings] = useState(first), How = still ? Still : Line;
  return h('div', { className: 'column' },
    h('div', { className: 'row' },
      h('button', { type: 'button', className: 'button', onClick: () => setThings((ts) => ts.map((t, i) => (i === 500 ? { ...t, words: `${t.words}!` } : t))) }, 'Change one'),
      h('button', { type: 'button', className: 'button', onClick: () => setThings((ts) => [...ts.slice(1), ts[0]]) }, 'First to last')),
    h('ul', { className: 'list' }, things.map((t) => h('li', { key: t.id }, h(How, { words: t.words })))));
}
self.reactList = {
  start(at, still) { const root = createRoot(at); flushSync(() => root.render(h(All, { still }))); return () => root.unmount(); },
  press(el) { flushSync(() => el.click()); },
};
