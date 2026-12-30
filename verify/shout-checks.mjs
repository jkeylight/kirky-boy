// Scraped shout line: never cut mid-word (server-lib/shout.mjs). Pure check, no server needed.
// Run: node verify/shout-checks.mjs
import { trimShout, SHOUT_MAX } from '../server-lib/shout.mjs';
let pass = 0, fail = 0;
const check = (name, got, want) => { const ok = got === want; ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  [got "${got}"${ok ? '' : `, want "${want}"`}]`); };
check('the reported 28-char cut now ends on a whole word', trimShout('EMPATHY IS A FULL-SERVICE CREATIVE'), 'EMPATHY IS A FULL-SERVICE');
check('short line is unchanged', trimShout('We design for how it feels'), 'We design for how it feels');
check('exactly max length is kept', trimShout('x'.repeat(28)), 'x'.repeat(28));
check('one long word is kept whole, not cut', trimShout('SUPERCALIFRAGILISTICEXPIALIDOCIOUS'), 'SUPERCALIFRAGILISTICEXPIALIDOCIOUS');
check('extra spaces are collapsed', trimShout('  A   B  '), 'A B');
check('empty input gives empty string', trimShout(''), '');
check('result never exceeds max unless one word is longer', trimShout('ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN ELEVEN').length <= SHOUT_MAX, true);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
