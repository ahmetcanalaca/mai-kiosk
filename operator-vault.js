var OperatorVault = (() => {
  if (window.parent !== window) {
    try {
      if (window.parent.location.origin === location.origin && window.parent.OperatorVault) return window.parent.OperatorVault;
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
    }
  }

  const storageKey = 'mai-kiosk-foundry';
  const fields = ['endpoint', 'key', 'webIQKey', 'imageModel', 'labModel', 'voice'];
  const sessionFields = [...fields, 'blobSas'];
  const storedFields = fields.filter(field => !['key', 'webIQKey'].includes(field));
  const encode = bytes => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
  const decode = text => Uint8Array.from(atob(text), char => char.charCodeAt(0));
  const textEncoder = new TextEncoder();
  const textDecoder = new TextDecoder();
  const format = 'kiosk-vault-v1';
  const clean = (data, allowed) => Object.fromEntries(allowed.filter(field => typeof data?.[field] === 'string').map(field => [field, data[field]]));
  let session = null, pageVersion = 0;

  function record(raw) {
    let data;
    try { data = JSON.parse(raw || 'null'); }
    catch { throw new Error('Ayar kaydı okunamadı. Bu sitenin tarayıcı verilerini temizleyip tekrar kur.'); }
    if (data?.format && data.format !== format) throw new Error('Bu ayar kaydı bu sürümle açılamıyor.');
    return data;
  }
  async function keyFor(password, salt) {
    const material = await crypto.subtle.importKey('raw', textEncoder.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600_000 }, material,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  function checkPage(version, signal) {
    signal?.throwIfAborted();
    if (version !== pageVersion) throw new DOMException('Ayar oturumu kapandı.', 'AbortError');
  }
  async function write(key, salt, data, previous, version, signal) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, textEncoder.encode(JSON.stringify(clean(data, storedFields))));
    checkPage(version, signal);
    if (localStorage.getItem(storageKey) !== previous) throw new Error('Ayarlar başka bir sekmede değişti. Sayfayı yenile.');
    const raw = JSON.stringify({ format, salt: encode(salt), iv: encode(iv), encrypted: encode(new Uint8Array(encrypted)) });
    try { localStorage.setItem(storageKey, raw); }
    catch { throw new Error('Ayarlar kaydedilemedi. Tarayıcı depolama izinlerini kontrol et.'); }
    return raw;
  }

  window.addEventListener('pagehide', () => { pageVersion++; session = null; });
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });

  return {
    storageKey, fields,
    get unlocked() { return session !== null; },
    get hasPassword() { return record(localStorage.getItem(storageKey))?.format === format; },
    read() { return session ? { ...session.data } : null; },
    async open(password, { create, signal } = {}) {
      if (!window.isSecureContext || !crypto.subtle) throw new Error('Ayar kasası için HTTPS veya localhost kullan.');
      if (typeof password !== 'string' || password.length > 128 || !password.trim() || (create && password.length < 12)) {
        throw new Error(create ? 'En az 12 karakterli bir ayar parolası belirle.' : 'Ayar parolanı gir.');
      }
      const version = pageVersion, raw = localStorage.getItem(storageKey), saved = record(raw);
      if (create === (saved?.format === format)) throw new Error('Ayar kasası değişti. Sayfayı yenileyip tekrar dene.');
      if (create) {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const key = await keyFor(password, salt);
        const data = clean(saved, storedFields.filter(field => fields.includes(field)));
        const encrypted = await write(key, salt, data, raw, version, signal);
        checkPage(version, signal);
        session = { key, salt, data, raw: encrypted };
      } else {
        let salt, key, savedData;
        try {
          salt = decode(saved.salt);
          const iv = decode(saved.iv);
          if (salt.length !== 16 || iv.length !== 12) throw new Error('Invalid vault record');
          key = await keyFor(password, salt);
          const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, decode(saved.encrypted));
          savedData = JSON.parse(textDecoder.decode(clear));
        } catch { throw new Error('Parola yanlış veya ayar kasası açılamadı.'); }
        checkPage(version, signal);
        if (localStorage.getItem(storageKey) !== raw) throw new Error('Ayarlar başka bir sekmede değişti. Sayfayı yenile.');
        const data = clean(savedData, storedFields);
        const removedCredential = Object.keys(savedData || {}).some(field => !storedFields.includes(field));
        const current = removedCredential ? await write(key, salt, data, raw, version, signal) : raw;
        checkPage(version, signal);
        session = { key, salt, data, raw: current };
      }
    },
    async save(values) {
      if (!session) throw new Error('Ayarlar kilitli.');
      const current = session, version = pageVersion;
      const data = clean(values, sessionFields);
      const raw = await write(current.key, current.salt, data, current.raw, version);
      checkPage(version);
      session = { ...current, data, raw };
    },
  };
})();
