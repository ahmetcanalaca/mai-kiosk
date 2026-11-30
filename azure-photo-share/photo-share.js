const { createHash, randomBytes } = require('node:crypto');

const maxBytes = 8 * 1024 * 1024;
const lifetimeMs = 15 * 60 * 1000;
const extensions = new Map([['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp']]);
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

class StorageConfigurationError extends Error {}

function storageSettings(env) {
  const url = env.PHOTO_STORAGE_URL?.trim();
  const container = env.PHOTO_STORAGE_CONTAINER?.trim();
  if (!/^https:\/\/[a-z0-9]{3,24}\.blob\.core\.windows\.net\/?$/.test(url || '') ||
      !/^[a-z0-9](?:[a-z0-9]|-(?!-)){1,61}[a-z0-9]$/.test(container || '')) {
    throw new StorageConfigurationError('A Blob account URL without SAS and a container name are required.');
  }
  return { url, container };
}

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function imageMatches(image, type) {
  if (type === 'image/jpeg') return image.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (type === 'image/png') return image.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  return type === 'image/webp' && image.length >= 12 &&
    image.toString('ascii', 0, 4) === 'RIFF' && image.toString('ascii', 8, 12) === 'WEBP';
}

function json(status, jsonBody) {
  return { status, headers: privateHeaders, jsonBody };
}

function unavailable(status = 404) {
  return {
    status,
    headers: { ...privateHeaders, 'Content-Type': 'text/plain; charset=utf-8' },
    body: status === 404 ? 'Fotoğraf bulunamadı veya bağlantının süresi doldu.' : 'Fotoğraf şu anda indirilemiyor.',
  };
}

function storageFailure(error, context, operation) {
  const status = error?.statusCode;
  const code = error instanceof StorageConfigurationError ? 'share_cloud_config'
    : error?.code === 'ContainerNotFound' ? 'storage_container'
    : status === 401 || status === 403 || error?.name === 'CredentialUnavailableError' ? 'storage_identity'
    : 'storage_response';
  context.error(`Photo sharing ${operation} failed (${code}).`);
  return code;
}

function phonePage(id) {
  return {
    status: 200,
    headers: { ...privateHeaders, 'Content-Type': 'text/html; charset=utf-8' },
    body: `<!doctype html>
<html lang="tr">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kiosk fotoğrafın</title>
<style>
  :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
  main { max-width: 32rem; margin: 15vh auto; padding: 1.5rem; text-align: center; }
  a { display: inline-block; padding: .8rem 1.2rem; color: white; background: #185abd; border-radius: .6rem; }
</style>
<main>
  <h1>Kiosk fotoğrafın</h1>
  <p>Süreli bağlantı kapanmadan fotoğrafını cihazına kaydet.</p>
  <a href="/s/${id}?download=1">Fotoğrafı indir</a>
</main>
</html>`,
  };
}

function registerPhotoShare(app, photos, now = Date.now) {
  app.http('photoUpload', {
    route: 'api/share',
    methods: ['POST'],
    authLevel: 'function',
    handler: async (request, context) => {
      const type = request.headers.get('content-type');
      if (!extensions.has(type)) return json(415, { code: 'image_type' });
      if (Number(request.headers.get('content-length')) > maxBytes) return json(413, { code: 'image_size' });
      let image;
      try { image = Buffer.from(await request.arrayBuffer()); }
      catch { return json(400, { code: 'image_invalid' }); }
      if (image.length > maxBytes) return json(413, { code: 'image_size' });
      if (!imageMatches(image, type)) return json(415, { code: 'image_type' });

      const id = randomBytes(24).toString('base64url');
      const expires = now() + lifetimeMs;
      try {
        const blob = photos().getBlockBlobClient(digest(id));
        await blob.upload(image, image.length, {
          conditions: { ifNoneMatch: '*' },
          blobHTTPHeaders: { blobContentType: type, blobCacheControl: 'private, no-store' },
          metadata: { shareuntil: String(expires) },
        });
      } catch (error) {
        return json(502, { code: storageFailure(error, context, 'upload') });
      }
      return json(201, { url: `/s/${id}`, expires: new Date(expires).toISOString(), localOnly: false });
    },
  });

  app.http('photoTarget', {
    route: 'api/share/target',
    methods: ['GET'],
    authLevel: 'anonymous',
    handler: async (_request, context) => {
      try {
        return json(200, { target: digest(photos().url.replace(/\/$/, '')) });
      } catch (error) {
        return json(502, { code: storageFailure(error, context, 'target') });
      }
    },
  });

  app.http('photoDownload', {
    route: 's/{id}',
    methods: ['GET'],
    authLevel: 'anonymous',
    handler: async (request, context) => {
      const { id } = request.params;
      if (!/^[A-Za-z0-9_-]{32}$/.test(id || '')) return unavailable();
      try {
        // The public capability is not stored in the blob name or metadata.
        const blob = photos().getBlockBlobClient(digest(id));
        const { metadata, contentType, contentLength, etag, createdOn, lastModified } = await blob.getProperties();
        const expires = Math.min(Number(metadata?.shareuntil), (createdOn ?? lastModified)?.getTime() + lifetimeMs);
        const extension = extensions.get(contentType);
        if (!Number.isSafeInteger(expires) || expires <= now() || !extension || !etag ||
            !Number.isInteger(contentLength) || contentLength < 1 || contentLength > maxBytes) return unavailable();
        if (request.query.get('status') === '1') return json(200, { expires: new Date(expires).toISOString() });
        if (request.query.get('download') !== '1') return phonePage(id);

        const body = await blob.downloadToBuffer(0, contentLength, { conditions: { ifMatch: etag } });
        if (expires <= now()) return unavailable();
        if (body.length !== contentLength || !imageMatches(body, contentType)) {
          context.error('Photo sharing download returned invalid image bytes.');
          return unavailable(502);
        }
        return {
          status: 200,
          headers: {
            ...privateHeaders,
            'Content-Type': contentType,
            'Content-Disposition': `attachment; filename="kiosk-fotografi.${extension}"`,
          },
          body,
        };
      } catch (error) {
        if (error?.statusCode === 412 || (error?.statusCode === 404 && error.code !== 'ContainerNotFound')) return unavailable();
        storageFailure(error, context, 'download');
        return unavailable(502);
      }
    },
  });
}

module.exports = { registerPhotoShare, storageSettings };
