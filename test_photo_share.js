const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { test } = require('node:test');
const { registerPhotoShare, storageSettings } = require('./azure-photo-share/photo-share');

const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');
const start = Date.UTC(2026, 10, 25);
const noLogs = { error: assert.fail };
const request = (body, headers = { 'content-type': 'image/png' }) => new Request('https://fixture.invalid/api/share', { method: 'POST', headers, body });
const get = (id, query) => ({ params: { id }, query: new URLSearchParams(query) });

function routes(photos, now) {
  const registered = {};
  registerPhotoShare({ http: (name, entry) => { registered[name] = entry; } }, photos, now);
  return registered;
}

test('Azure upload allows only an authenticated POST and returns a short, durable, expiring download link', async () => {
  const blobs = new Map();
  let time = start, reads = 0;
  const photos = () => ({
    getBlockBlobClient: name => ({
      async upload(body, size, options) {
        assert.deepEqual(options.conditions, { ifNoneMatch: '*' });
        assert.equal(size, body.length);
        blobs.set(name, { body, metadata: options.metadata, contentType: options.blobHTTPHeaders.blobContentType, contentLength: size, etag: '"fixture"', createdOn: new Date(time) });
      },
      async getProperties() {
        if (!blobs.has(name)) throw Object.assign(new Error(), { statusCode: 404, code: 'BlobNotFound' });
        return blobs.get(name);
      },
      async downloadToBuffer(offset, count, options) {
        const blob = blobs.get(name);
        assert.deepEqual(options.conditions, { ifMatch: blob.etag });
        reads++;
        return blob.body.subarray(offset, offset + count);
      },
    }),
  });
  const { photoUpload } = routes(photos, () => time);
  assert.deepEqual({ ...photoUpload, handler: undefined }, {
    route: 'api/share', methods: ['POST'], authLevel: 'function', handler: undefined,
  });
  const uploaded = await photoUpload.handler(request(image), noLogs);
  assert.equal(uploaded.status, 201);
  const { url, expires, localOnly } = uploaded.jsonBody;
  assert.match(url, /^\/s\/[A-Za-z0-9_-]{32}$/);
  assert.equal(localOnly, false);
  assert.equal(Date.parse(expires), start + 900_000);
  const id = url.slice(3);
  const [blobName] = blobs.keys();
  assert.match(blobName, /^[a-f0-9]{64}$/);
  assert.ok(!blobName.includes(id), 'Storage logging the blob name does not disclose its bearer link');

  const { photoDownload } = routes(photos, () => time);
  assert.equal(photoDownload.authLevel, 'anonymous');
  assert.deepEqual(photoDownload.methods, ['GET']);
  const page = await photoDownload.handler(get(id), noLogs);
  assert.equal(page.status, 200);
  assert.ok(page.body.includes(`href="${url}?download=1"`));
  assert.match(page.body, /Fotoğrafı indir/);
  assert.equal(reads, 0, 'Viewing the download page does not load the private image bytes');
  const file = await photoDownload.handler(get(id, 'download=1'), noLogs);
  assert.deepEqual(file.body, image);
  assert.equal(file.headers['Content-Type'], 'image/png');
  assert.match(file.headers['Content-Disposition'], /^attachment;.*\.png"$/);
  assert.match(file.headers['Cache-Control'], /no-store/);
  assert.equal((await photoDownload.handler(get('a'.repeat(32)), noLogs)).status, 404);
  time = Date.parse(expires);
  for (const query of ['', 'download=1']) assert.equal((await photoDownload.handler(get(id, query), noLogs)).status, 404);
  assert.equal(reads, 1, 'An expired link does not fetch private image bytes');
});

test('direct SAS short links prove the configured target and cannot outlive the blob lifetime cap', async () => {
  const container = 'https://kiosktest.blob.core.windows.net/results';
  let time = start, read = false;
  const photos = () => ({
    url: container,
    getBlockBlobClient: () => ({
      async getProperties() {
        return { metadata: { shareuntil: String(start + 24 * 60 * 60_000) }, contentType: 'image/png', contentLength: image.length, etag: '"fixture"', createdOn: new Date(start) };
      },
      async downloadToBuffer() { read = true; return image; },
    }),
  });
  const { photoTarget, photoDownload } = routes(photos, () => time);
  assert.equal(photoTarget.route, 'api/share/target');
  assert.deepEqual((await photoTarget.handler(null, noLogs)).jsonBody, { target: createHash('sha256').update(container).digest('hex') });
  const id = 'a'.repeat(32);
  const verified = await photoDownload.handler(get(id, 'status=1'), noLogs);
  assert.deepEqual(verified.jsonBody, { expires: new Date(start + 900_000).toISOString() });
  assert.equal(read, false, 'Verifying the link does not download the photo');
  time += 900_000;
  for (const query of ['status=1', 'download=1', '']) assert.equal((await photoDownload.handler(get(id, query), noLogs)).status, 404);
  assert.equal(read, false);
});

test('Azure upload rejects oversized or non-image bodies before storage and sanitizes managed identity errors', async () => {
  const errors = [];
  let touched = 0;
  const { photoUpload } = routes(() => {
    touched++;
    throw Object.assign(new Error('secret-fixture-would-have-been-in-the-service-error'), { statusCode: 403 });
  });
  assert.equal((await photoUpload.handler(request(Buffer.from('not a PNG')), noLogs)).status, 415);
  assert.equal((await photoUpload.handler(request(image, { 'content-type': 'image/png', 'content-length': '8388609' }), noLogs)).status, 413);
  assert.equal((await photoUpload.handler(request(Buffer.alloc(8388609)), noLogs)).status, 413);
  assert.equal(touched, 0);
  const failed = await photoUpload.handler(request(image), { error: text => errors.push(text) });
  assert.equal(failed.status, 502);
  assert.deepEqual(failed.jsonBody, { code: 'storage_identity' });
  assert.equal(touched, 1);
  assert.doesNotMatch(errors.join(' '), /secret-fixture/);
});

test('Function storage settings accept only an unsigned Storage account endpoint and a container name', () => {
  const env = { PHOTO_STORAGE_URL: 'https://kiosktest.blob.core.windows.net', PHOTO_STORAGE_CONTAINER: 'kiosk-fotolar' };
  assert.deepEqual(storageSettings(env), { url: env.PHOTO_STORAGE_URL, container: env.PHOTO_STORAGE_CONTAINER });
  for (const suffix of ['/folder', '?sig=fixture', '#fragment']) {
    assert.throws(() => storageSettings({ ...env, PHOTO_STORAGE_URL: env.PHOTO_STORAGE_URL + suffix }), /without SAS/);
  }
  assert.throws(() => storageSettings({ ...env, PHOTO_STORAGE_CONTAINER: 'kiosk-fotolar/ready' }), /container name/);
});
