// Shout line from a scraped description. Cuts at a whole word, never mid-word.
// Before this, server.mjs did slice(0, 28), which cut "EMPATHY IS A FULL-SERVICE CREATIVE" to "...FULL-SERVICE CR".
export const SHOUT_MAX = 28;

export function trimShout(text, max = SHOUT_MAX) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const words = s.split(' ');
  let out = '';
  for (const w of words) {
    const next = out ? `${out} ${w}` : w;
    if (next.length > max) break;
    out = next;
  }
  // A single word longer than max: keep it whole rather than cut it mid-word.
  return out || words[0];
}
