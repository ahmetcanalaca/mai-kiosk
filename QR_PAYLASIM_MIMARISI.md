# Azure Blob fotoğraflarını QR ile paylaşma

## GitHub Pages ile doğrudan Blob QR

Bu akış, **anonim Blob okumasına zaten açık** bir Azure container kullanır. Kiosk yükleme için tek bir **Create SAS** kullanır; ziyaretçinin QR’ı doğrudan yüklenen dosyanın imzasız HTTPS adresini açar. Function, bağlantı kısaltıcı ve dosya başına Read SAS gerekmez.

1. Kullanımına izin verilen etkinlik container’ı için HTTPS-only, yalnız **Create** (`sp=c`, `sr=c`) SAS hazırla. Bu SAS yalnızca yükleme içindir. Dosyaların anonim okunabilmesi için Azure’da [**Blob** erişim düzeyi](https://learn.microsoft.com/en-us/azure/storage/blobs/anonymous-read-access-configure) yeterlidir; **Container** düzeyi listelemeye de izin verir. Uygulama bu ayarları değiştirmez.
2. **Storage account → Resource sharing (CORS) → Blob service** altında Pages origin’ine `PUT` izni ver (repo yolu ve `*` olmadan). **Allowed headers:** `content-type, if-none-match, x-ms-blob-type, x-ms-blob-cache-control, x-ms-version`. **Exposed headers:** `x-ms-error-code`. Telefon linki doğrudan Azure’da açar; bu navigasyon için `GET` CORS izni gerekmez. Telefonun Blob adresine erişebilmesi gerekir; SAS, Storage ağ kuralını değiştirmez.
3. Güncel kiosk sürümünü Pages’e yayımla. **Ayarlar → Connections → Azure Blob container SAS URL (optional)** alanına tam yükleme SAS URL’sini gir ve **Paylaşımı kaydet** veya **Apply & Launch** ile uygula. Bu işlem fotoğraf yüklemez.
4. Sonuçta **Yükle ve QR oluştur** düğmesine bas. Kiosk yalnızca üretilen görseli rastgele bir dosya adıyla yükler ve Azure `201 Created` döndürünce örneğin `https://ornekhesap.blob.core.windows.net/kiosk-fotolar/<dosya>.jpg` adresini QR’a koyar. Yükleme sorgusu ve anahtarlar bu adrese eklenmez.

**Public bağlantı süreli değildir.** Görsel Azure’da anonim olarak erişilebilir olduğu sürece başkalarına iletilebilir ve açılabilir. Yükleme SAS’ının sona ermesi eski QR’ları kapatmaz. Fotoğrafların Azure’dan silinmesini yönetmek için etkinlik container’ına özel bir **Data management → Lifecycle management** kuralı kullanın. `azure-photo-share` kaynak kodu ayrı bir okuyucu örneği olarak kalır; kiosk onu çağırmaz.

Foundry ve WebIQ anahtarları ile yükleme SAS’ı açık sekmenin belleğinde kalır. Uygulamanın arayüz geçişleriyle kiosk ve Copilot aynı ayarları kullanır; tekrar giriş gerekmez. Yenileme veya ayrı sekme yeni oturumdur. Gizli değerler adres çubuğuna, QR'a veya tarayıcı depolamasına yazılmaz; doğrudan çağrılar sırasında ilgili servise gönderilir.

Copilot sonucunda **Configure sharing** ile Connections’ı açın, gerekiyorsa geçerli Create SAS’ı **Paylaşımı kaydet** ile kaydedin, ardından aynı sonuçta **Upload & Create QR** düğmesine basın. Görseli yeniden üretmek gerekmez.

## Önerilen SaaS akışı

1. Kullanıcı paylaşımı onaylar. Tarayıcı yalnızca üretilen görseli backend’e gönderir; kaynak selfie paylaşım için yüklenmez. SaaS’ta yükleme ve üretim uç noktaları kimlik doğrulaması ister.
2. Backend görseli özel Blob container’a yazar ve `https://foto.example.com/f/<rastgele-kimlik>` gibi bir bağlantı döndürür. Kimliğin hangi görsele ait olduğu ve ne zaman sona ereceği kalıcı depoda tutulur. `/foto/1` gibi tahmin edilebilir kimlikler kullanılmaz.
3. Telefon bağlantıyı açtığında backend süreyi kontrol eder, Blob’dan fotoğrafı okur ve görseli **kendisi gönderir**. Azure’a yönlendirme yapmadığı için Blob SAS’ı telefona ulaşmaz. Bağlantıyı bilen herkes süre dolana kadar o görseli açabilir; bağlantı kopyalamayı önlemez ve yükleme ya da listeleme yetkisi vermez.

Önerilen bağlantı ömrü **en fazla 15 dakika**. Bağlantının sona ermesi Blob’daki dosyayı silmez; dosya saklama süresi ayrı bir Azure lifecycle kuralıyla yönetilir. HTTPS kullanın ve paylaşım kimliklerini erişim loglarında saklamayın.

**Gizli değerler:** Mevcut `Read + Create` container SAS’ı yalnızca sunucuda kalabilir. Azure’da barındırırken mümkünse [yönetilen kimlik ve en az yetkiyle](https://learn.microsoft.com/en-us/azure/storage/blobs/authorize-access-azure-active-directory) Blob’a bağlanın; böylece uygulamada SAS saklamak gerekmez. SaaS’ta ortak Foundry ve WebIQ anahtarlarını da backend’e taşıyın. Açık oturum kasası anahtarları kalıcı depoya yazmaz, fakat canlı çağrı sırasında tarayıcıdan gizlemez.

## Mevcut yerel paylaşım (isteğe bağlı)

`local_server.py` ve `blob_share.py`, onaylı fotoğrafı özel Blob’a yükleyip salt okunur `/s/<kimlik>` yolundan sunabiliyor. Fotoğraf sayfasının adresi örneğin `https://ornek.github.io/mai-kiosk/foto/#<kimlik>` olabilir. Sayfa görseli Python’un salt okunur HTTPS adresinden alır; fotoğraf GitHub’a yüklenmez ve `#` sonrasındaki kimlik GitHub’a giden sayfa isteğine eklenmez.

| Ayar | İşlevi |
|---|---|
| `AZURE_BLOB_CONTAINER_SAS_URL` | Yalnızca Python’da: özel container’ın tam SAS URL’si. `.env` dosyasını GitHub’a koymayın. |
| `KIOSK_SHARE_PUBLIC_URL` | Telefonun erişebildiği salt okunur HTTPS adresi. `foto/index.html` içindeki `kiosk-share-backend` alanı da aynı adresi kullanır. Ana kiosk, `/api/share` ve `/local-config` dışarı açılmaz. |
| `KIOSK_SHARE_PAGE_URL` | İsteğe bağlı: QR’ın açacağı `/mai-kiosk/foto/` sayfasının adresi. Bu adrese kimlik eklenmez; Python üretir. |

Mevcut link kayıtları RAM’de; Python yeniden başlarsa geçersiz olur. Üretimde bu eşlemeyi kalıcı depoya alın ve yerel Python sunucusu yerine bir HTTPS API barındırın. [Azure Static Web Apps + Azure Functions](https://learn.microsoft.com/en-us/azure/static-web-apps/apis-overview), kod GitHub’da kalırken arayüzü ve API’yi aynı adreste yayınlama seçeneğidir.

## Doğrudan GitHub Pages için alternatifler

[GitHub Pages statik dosya sunar](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). İstek geldiğinde özel Blob’a bağlanamaz, yeni paylaşım kimliği kaydedemez ve süresini doğrulayamaz. **Sadece Pages ile özel fotoğraf, girişsiz süreli QR ve SAS’ın tamamen gizli kalması birlikte sağlanamaz.**

| Seçenek | Ne sağlar, ne sağlamaz? |
|---|---|
| **Yalnızca Pages: demo + cihazdan indirme** | QR önceden yayımlanmış demo görsellerini açar. Gerçek fotoğraflar GitHub’a yüklenmez; kullanıcı çıktıyı kiosk cihazından indirir. Gizli anahtar veya backend gerekmez, ancak kişisel fotoğraf için telefon QR’ı olmaz. |
| **Pages + Microsoft Entra girişi** | Kurum içindeki yetkili kullanıcılar [PKCE ile giriş yaparak](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow) paylaşılan uygulama sırrı veya SAS olmadan Blob’u okuyabilir. Azure’da erişim ve CORS ayarlanır; her kullanıcıya yalnızca görmesi gereken verilere izin verilir. Girişsiz etkinlik QR’ının yerine geçmez. |
| **Pages + anonim okumaya açık Blob** | Kiosk onaylanan sonucu yalnız Create SAS ile yükler. Telefon dosyanın imzasız HTTPS adresini açar; süre Azure’daki erişime ve dosya saklama politikasına bağlıdır. |
| **Pages + harici salt okunur HTTPS API** | Mevcut `foto/` sayfası korunur; API fotoğrafı özel Blob’dan getirir ve SAS’ı gizler. Pages yalnızca sayfayı barındırır, bu yüzden çözüm tamamen statik değildir. |

**Link kısaltıcı, URL yönlendirmesi, Base64 veya SAS’ı `#` sonrasına koymak gizlilik sağlamaz.** Tarayıcı doğrudan Azure’a erişecekse kullandığı SAS görülebilir. GitHub Actions sırrını HTML veya JavaScript’e gömmek de onu yayımlamaktır.

**Karar:** Doğrudan imzasız QR yalnız anonim okumaya açık Blob’larda çalışır. Özel fotoğrafın girişsiz ve süreli bir bağlantıda açılması, SAS’ın da telefonda görünmemesi gerekiyorsa okuyucu servis gerekir. Ticari SaaS’ı [GitHub Pages kullanım sınırları](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) nedeniyle uygun bir uygulama barındırıcısında yayınlayın.
