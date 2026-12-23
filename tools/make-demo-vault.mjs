// Fills demo-vault/Daily with eight weeks of sample daily notes ending today, so the widgets have
// something to show. Run on a computer:  node tools/make-demo-vault.mjs
// Then copy the demo-vault folder into iCloud Drive (or "On My iPhone") and bookmark it in Scriptable.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'demo-vault');
const daily = path.join(root, 'Daily');
fs.rmSync(daily, { recursive: true, force: true });
fs.mkdirSync(daily, { recursive: true });

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// A small repeatable random, so every run gives the same pattern.
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const today = new Date();
let weight = 176;
for (let back = 55; back >= 0; back--) {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
  const props = [];
  if (rnd() < 0.6) props.push('gym: true');
  if (rnd() < 0.8) props.push('read: true');
  if (rnd() < 0.7) props.push('outside: true');
  if (back > 0) props.push(`calories: ${1700 + Math.round(rnd() * 8) * 100}`, `protein: ${90 + Math.round(rnd() * 6) * 10}`);
  if (rnd() < 0.5 || back === 0) {
    weight = Math.round((weight - 0.15 + (rnd() - 0.5)) * 10) / 10;
    props.push(`weight: ${weight}`);
  }
  let body = `# ${iso(d)}\n`;
  if (back === 0) {
    const fri = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 3);
    body += `\n## Admin\n- [ ] Renew the car registration due:${iso(d)}\n- [ ] Send the quarterly report !!\n\n## Home\n- [ ] Back up the photo library !\n- [ ] Water the plants\n- [x] Take out the recycling\n\n## Travel\n- [ ] Book flights for the spring trip due:${iso(fri)}\n`;
  } else if (back === 1) {
    body += `\n## Errands\n- [ ] Order a new bike tyre\n- [x] Post the parcel\n`;
  } else if (back === 3) {
    body += `\n- [ ] Reply to the landlord\n`;
  }
  fs.writeFileSync(path.join(daily, `${iso(d)}.md`), `---\n${props.join('\n')}\n---\n${body}`);
}
console.log(`Wrote 56 daily notes to ${daily}`);
