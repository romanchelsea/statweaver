// Temporary spike page (Task 1): checks that the User-Agent rule lets the extension call STRATZ.
// Replaced by the full Manta UI in Task 2. The token is only held in memory.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';

function Spike() {
  const [token, setToken] = useState('');
  const [id, setId] = useState('');
  const [out, setOut] = useState('');
  async function run() {
    const r = await fetch('https://api.stratz.com/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token.trim()}` },
      body: JSON.stringify({
        query: 'query ($id: Long!) { player(steamAccountId: $id) { steamAccount { name } matchCount } }',
        variables: { id: Number(id) },
      }),
    });
    setOut(`HTTP ${r.status}\n${(await r.text()).slice(0, 500)}`);
  }
  return (
    <div style={{ padding: 16, fontFamily: 'sans-serif', display: 'grid', gap: 8, maxWidth: 480 }}>
      <input placeholder="STRATZ token" type="password" value={token} onChange={(e) => setToken(e.target.value)} />
      <input placeholder="Steam32 account id" value={id} onChange={(e) => setId(e.target.value)} />
      <button onClick={() => void run()}>Test STRATZ</button>
      <pre style={{ whiteSpace: 'pre-wrap' }}>{out}</pre>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Spike />);
