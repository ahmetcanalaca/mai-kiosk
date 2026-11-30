(() => {
  const fragmentPattern = /^#([A-Za-z0-9_-]{32})$/;
  if (location.pathname.endsWith('/share.html')) {
    location.replace('foto/' + (fragmentPattern.test(location.hash) ? location.hash : ''));
    return;
  }

  const status = document.getElementById('status');
  const photo = document.getElementById('photo');
  const configured = document.querySelector('meta[name="kiosk-share-backend"]')?.content.trim();
  let origin;
  try {
    const url = new URL(configured);
    if (url.protocol === 'https:' && url.href === `${url.origin}/`) origin = url.origin;
  } catch {
    // Missing or invalid setup is shown on the page rather than sending the token anywhere.
  }

  function showPhoto() {
    photo.replaceChildren();
    const fragment = location.hash;
    const token = fragmentPattern.exec(fragment)?.[1];
    if (!token) {
      status.textContent = 'Geçerli bir görsel bağlantısı bulunamadı.';
      return;
    }
    if (!origin) {
      status.textContent = 'Paylaşım sayfası henüz yapılandırılmamış.';
      return;
    }
    status.textContent = 'Görsel yükleniyor…';
    const image = new Image();
    image.alt = 'Kioskta oluşturulan ve paylaşılan görsel';
    image.referrerPolicy = 'no-referrer';
    image.onload = () => {
      if (location.hash !== fragment) return;
      photo.replaceChildren(image);
      status.textContent = '';
    };
    image.onerror = () => {
      if (location.hash === fragment) status.textContent = 'Görsel açılamadı. Bağlantının süresi dolmuş veya paylaşım sunucusuna ulaşılamıyor olabilir.';
    };
    image.src = `${origin}/s/${token}`;
  }

  window.addEventListener('hashchange', showPhoto);
  showPhoto();
})();
