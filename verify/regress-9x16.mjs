import fs from 'node:fs';
const base = JSON.parse(fs.readFileSync('/home/user/kirkyboy-app/out/jobs/1798609229867-fr4skh.json', 'utf8'));
const payload = { ...base, presetId: '9:16', durationSec: 5, fps: 30 };
delete payload.error;
const res = await fetch('http://localhost:5174/api/export', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(3600000) });
if (!res.ok) { console.log('HTTP', res.status, (await res.text()).slice(0, 300)); process.exit(1); }
fs.writeFileSync('/home/user/kirkyboy-app/verify/results/regress-9x16-after.mp4', Buffer.from(await res.arrayBuffer()));
console.log('ok', res.headers.get('x-kirkyboy-job'));
