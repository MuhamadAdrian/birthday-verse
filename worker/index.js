const limit = 15 * 1024 * 1024;
const types = new Set([
  'audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/aac',
  'audio/wav', 'audio/wave', 'audio/x-wav', 'audio/ogg', 'audio/opus',
  'audio/webm', 'audio/flac', 'audio/x-flac',
]);

async function saveAudio(request, bucket, origin) {
  const source = request.headers.get('Origin');
  if (source && source !== origin) return new Response(null, { status: 403 });
  const type = request.headers.get('Content-Type')?.split(';')[0].toLowerCase();
  if (!types.has(type)) return new Response('Unsupported audio format', { status: 415 });
  const length = Number(request.headers.get('Content-Length'));
  if (length > limit) return new Response('Audio exceeds 15 MB', { status: 413 });
  const reader = request.body?.getReader();
  if (!reader) return new Response('Audio required', { status: 400 });
  let size = 0;
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return new Response('Audio exceeds 15 MB', { status: 413 });
    }
    chunks.push(value);
  }
  if (!size) return new Response('Audio required', { status: 400 });
  const id = crypto.randomUUID().replaceAll('-', '');
  await bucket.put('audio/' + id, new Blob(chunks, { type }), { httpMetadata: { contentType: type } });
  return Response.json({ id }, { status: 201 });
}

async function getAudio(request, bucket, id) {
  const range = request.headers.get('Range')?.match(/^bytes=(\d*)-(\d*)$/);
  const headers = new Headers({
    'Cache-Control': 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  });
  const key = 'audio/' + id;
  const info = await bucket.head(key);
  if (!info) return new Response(null, { status: 404 });
  info.writeHttpMetadata(headers);
  let start = 0, end = info.size - 1;
  if (range) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
    } else if (range[2]) {
      start = Math.max(0, info.size - Number(range[2]));
    }
    if (start > end || start >= info.size) {
      headers.set('Content-Range', 'bytes */' + info.size);
      return new Response(null, { status: 416, headers });
    }
    headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + info.size);
  }
  const length = end - start + 1;
  headers.set('Content-Length', String(length));
  if (request.method === 'HEAD') return new Response(null, { status: range ? 206 : 200, headers });
  const object = await bucket.get(key, range ? { range: { offset: start, length } } : {});
  if (!object) return new Response(null, { status: 404 });
  return new Response(object.body, { status: range ? 206 : 200, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/audio' && request.method === 'POST') {
      if (!env.BUCKET) return new Response('Audio storage unavailable', { status: 503 });
      return saveAudio(request, env.BUCKET, url.origin);
    }
    const audio = url.pathname.match(/^\/api\/audio\/([a-f0-9]{32})$/);
    if (audio && ['GET', 'HEAD'].includes(request.method)) {
      if (!env.BUCKET) return new Response('Audio storage unavailable', { status: 503 });
      return getAudio(request, env.BUCKET, audio[1]);
    }

    const route = { '/': '/index.html', '/birthday': '/index.html', '/birthday/': '/index.html' }[url.pathname] || url.pathname;
    const asset = Object.hasOwn(assets, route) && assets[route];
    if (!asset || !['GET', 'HEAD'].includes(request.method)) return new Response('Not found', { status: 404 });
    return new Response(request.method === 'HEAD' ? null : asset.body, {
      headers: { 'Content-Type': asset.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' },
    });
  },
};
