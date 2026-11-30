import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { get, put } from '@vercel/blob';

const template = readFile(join(process.cwd(), 'dist/index.html'), 'utf8');
const idPattern = /^[A-Za-z0-9_-]{16}$/;
const bodyLimit = 8192;
const fields = [
  'preset', 'size', 'layers', 'topping', 'frosting', 'body', 'cream', 'candle',
  'candles', 'candleStyle', 'theme', 'table', 'lighting', 'cakeText', 'recipient',
  'sender', 'age', 'message', 'music', 'musicUrl', 'audioId',
];

function escapeHTML(value) {
  return value.replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function publicOrigin(url) {
  const configured = process.env.PUBLIC_SITE_URL;
  if (configured) {
    const base = new URL(configured);
    if (base.protocol === 'https:' || base.hostname === 'localhost') return base.origin;
  }
  return url.origin;
}

function hasBlobConfiguration() {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

function json(data, status) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function saveGift(request, url) {
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return json({ error: 'Invalid origin' }, 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return json({ error: 'JSON required' }, 415);
  }
  if (!hasBlobConfiguration()) return json({ error: 'Short links unavailable' }, 503);
  if (Number(request.headers.get('content-length')) > bodyLimit) return json({ error: 'Gift is too large' }, 413);
  const reader = request.body?.getReader();
  if (!reader) return json({ error: 'Gift required' }, 400);
  const decoder = new TextDecoder();
  let raw = '', size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > bodyLimit) {
      await reader.cancel();
      return json({ error: 'Gift is too large' }, 413);
    }
    raw += decoder.decode(value, { stream: true });
  }
  let data;
  try { data = JSON.parse(raw + decoder.decode()); }
  catch { return json({ error: 'Invalid gift' }, 400); }
  if (data?.v !== 2) return json({ error: 'Invalid gift' }, 400);
  const gift = { v: 2 };
  for (const key of fields) {
    if (typeof data[key] === 'string') gift[key] = data[key].slice(0, key === 'musicUrl' ? 450 : 280);
  }
  const id = randomBytes(12).toString('base64url');
  await put('birthday/' + id + '.json', JSON.stringify(gift), {
    access: 'private', contentType: 'application/json', addRandomSuffix: false,
  });
  return json({ id, url: new URL('/birthday/' + id, publicOrigin(url)).href }, 201);
}

async function renderPage(url, id) {
  let gift = null;
  let status = 200;
  if (id !== null) {
    if (!idPattern.test(id)) status = 404;
    else if (!hasBlobConfiguration()) status = 503;
    else {
      const result = await get('birthday/' + id + '.json', { access: 'private' });
      if (result?.statusCode === 200) gift = await new Response(result.stream).json();
      else status = 404;
    }
  }

  const base = publicOrigin(url);
  const canonical = new URL(gift ? '/birthday/' + id : '/', base).href;
  const image = new URL('/og-birthday.png', base).href;
  const title = gift ? 'A birthday surprise for you | BirthdayVerse' : 'BirthdayVerse | Create a 3D Birthday Surprise';
  const description = gift
    ? 'Open your personalized 3D birthday cake, blow out the candles, and make a wish.'
    : 'Design an interactive 3D birthday cake, write a personal wish, and share the celebration with someone special.';
  const tags = [
    '<title>' + title + '</title>',
    '<meta name="description" content="' + description + '">',
    '<link rel="canonical" href="' + escapeHTML(canonical) + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="BirthdayVerse">',
    '<meta property="og:title" content="' + title + '">',
    '<meta property="og:description" content="' + description + '">',
    '<meta property="og:url" content="' + escapeHTML(canonical) + '">',
    '<meta property="og:image" content="' + escapeHTML(image) + '">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="A pink birthday cake with three candles beside the words Make a wish">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + title + '">',
    '<meta name="twitter:description" content="' + description + '">',
    '<meta name="twitter:image" content="' + escapeHTML(image) + '">',
  ];
  if (id !== null) tags.push('<meta name="robots" content="noindex, follow">');
  if (gift) {
    const data = JSON.stringify(gift).replace(/</g, '\\u003c');
    tags.push('<script type="application/json" id="shared-gift">' + data + '</script>');
  }

  let html = (await template).replace(/<meta name="description"[^>]*>[\s\S]*?<\/title>/, tags.join('\n'));
  if (status !== 200) {
    const message = status === 404 ? 'This birthday link could not be found.' : 'Birthday links are temporarily unavailable.';
    html = html.replace(/<body>[\s\S]*<\/body>/, '<body><main class="studio"><h1>' + message + '</h1><a class="button primary" href="/">Go to BirthdayVerse</a></main></body>');
  }
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    try {
      if (request.method === 'POST') return await saveGift(request, url);
      if (request.method === 'GET') return await renderPage(url, url.searchParams.get('giftId'));
      if (request.method === 'HEAD') {
        const page = await renderPage(url, url.searchParams.get('giftId'));
        return new Response(null, { status: page.status, headers: page.headers });
      }
      return json({ error: 'Method not allowed' }, 405);
    } catch {
      return json({ error: 'Birthday links temporarily unavailable' }, 503);
    }
  },
};
