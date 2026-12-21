// Builds preview/index.html: the README on GitHub's dark background, images inlined.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const root = new URL('..', import.meta.url);
let html = await readFile(new URL('README.md', root), 'utf8');
for (const [, path] of [...html.matchAll(/src="(profile\/cards\/.+?\.svg)"/g)]) {
  const svg = await readFile(new URL(path, root));
  html = html.replace(path, `data:image/svg+xml;base64,${svg.toString('base64')}`);
}
await mkdir(new URL('preview/', root), { recursive: true });
await writeFile(new URL('preview/index.html', root), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Profile preview</title>
<style>body{margin:0;padding:24px 16px;background:#0d1117}main{max-width:846px;margin:auto}img{max-width:100%;height:auto;vertical-align:middle}p{margin:0 0 16px}</style>
<main>${html}</main>`);
console.log('preview/index.html written');
