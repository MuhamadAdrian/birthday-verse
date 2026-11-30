import { copyFile, mkdir } from 'node:fs/promises';

const source = new URL('./dist/', import.meta.url);
const output = new URL('vercel/', source);
await mkdir(output, { recursive: true });

for (const filename of ['app.js', 'scene.js', 'style.css', 'og-birthday.png']) {
  await copyFile(new URL(filename, source), new URL(filename, output));
}
