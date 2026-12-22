// Downloads the Salamander Grand Piano samples (CC-BY 3.0, Alexander Holm)
// from the Tone.js mirror into public/samples/salamander.
import { mkdir, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';

const BASE = 'https://tonejs.github.io/audio/salamander/';
const OUT = join(process.cwd(), 'public', 'samples', 'salamander');
const names = ['A0'];
for (let o = 1; o <= 7; o++) names.push(`C${o}`, `Ds${o}`, `Fs${o}`, `A${o}`);
names.push('C8');

await mkdir(OUT, { recursive: true });
for (const n of names) {
  const file = join(OUT, `${n}.mp3`);
  try { await access(file); continue; } catch { /* missing: download */ }
  const res = await fetch(`${BASE}${n}.mp3`);
  if (!res.ok) throw new Error(`Failed ${n}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const isMp3 = buf.subarray(0, 3).toString('latin1') === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
  if (!isMp3) throw new Error(`${n} is not an MP3`);
  await writeFile(file, buf);
  console.log(`saved ${n}.mp3 (${buf.length} bytes)`);
}
console.log(`${names.length} samples ready in ${OUT}`);
