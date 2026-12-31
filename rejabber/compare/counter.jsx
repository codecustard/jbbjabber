// counter.jbbj, written for React.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <div className="column">
      <h1>{count}</h1>
      <button onClick={() => setCount(count + 1)}>Press me</button>
    </div>
  );
}

createRoot(document.getElementById('page')).render(<Counter />);
