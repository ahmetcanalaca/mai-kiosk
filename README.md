# mai-kiosk

Microsoft yapay zekâ demo kiosku. `index.html` doğrudan
tarayıcıda çalışır; derleme veya sunucu uygulaması gerekmez.

## Kullanım

### Copilot arayüzü

`python local_server.py` ile [localhost:8000/copilot/](http://localhost:8000/copilot/)
adresini açın (GitHub Pages: `/mai-kiosk/copilot/`). Klasik kiosk `/` adresinde
çalışmaya devam eder; **Ayarlar → Copilot** ile yeni arayüze geçebilirsiniz.

Fotoğraf Stüdyosu, Lezzet Laboratuvarı ve **Bir Isırıkla O Yıla Dön (Podcast)**
aynı sohbet arayüzündedir.
Sol menü ekran referanslarındaki **Home / Code** düzenini kullanır:
**Home** daima seçilidir, **Code** henüz kullanılamaz. Üç deneyim **Pinned** altında,
sohbet geçmişi **Recent** altında görünür. **Library → Outputs**, ortak örnek
listesindeki her senaryonun en güncel çıktısını sayfadan ayrılmadan gösterir.
**Recents**, Chat ve Cowork'te bu özellik eklendikten sonra tamamlanan son 20
üretimi ve revizyonu en yeniden eskiye sıralar; Demo çıktıları da saklanır ve
önizlemede Demo olarak belirtilir. Fotoğraf, ambalaj ve video filtreleri,
metin araması ve grid/liste görünümü kullanılabilir. Bir çıktıyı açıp
görseli veya videoyu görüntüleyebilir, indirebilir ve ilgili agent'a geçebilirsiniz.
Library kartlarında ilgili agent'ın ikonu ve birleştirilmiş çıktı başlığı
üstte, 16:9 önizleme altta bulunur. **Create something new** Agents sayfasını açar;
henüz yapılandırılmayan Shared ve bulut senkronizasyonu pasiftir.
Agents kartları yatay, kompakt düzendedir:
solda ikon, sağda agent adı, oluşturucu bilgisi ve tek satırlık açıklama bulunur.
Library'ye girip önceki sohbeti Recent'ten açmak mesajları ve seçimleri korur.
New, Search, Automations ve Plugins pasiftir.
Copilot ve Cowork ortak menüleri, ayarlar ve kontroller İngilizcedir; agent adları,
sohbetler, seçenekler ve üretilen içerik Türkçe kalır. Agents açılış metni
**Bir agent seç ve hemen konuşmaya başla.** şeklindedir.
Agent açılışında başlık, oluşturucu bilgisi, mesaj alanı ve başlangıç önerisi
referanstaki merkez yerleşimi kullanır; mobilde aynı düzen dar ekrana uyarlanır.
Mesaj alanının sağ altında referanstaki **Auto Medium** etiketi görünür;
bu bir model seçici değildir, Foundry dağıtımları Ayarlar'dan yönetilir.
Chat/Cowork ve klasik kiosk ilk kullanımda varsayılan olarak Demo açar.
Operatör ilk kez **Ayarlar**’a girdiğinde en az 12 karakterli bir parola belirler.
Sonraki açılışlarda Ayarlar için aynı parola istenir. Paneli kapatıp açmak
kilitlemez; sayfayı yenilemek veya yeni sekme açmak yeniden parola gerektirir.
**General**, **Connections** ve **Voice** ayarları kilit açılınca görünür.
General'ın ilk seçeneği **Preferred Interface: Copilot UI | Dark Kiosk UI**;
tercih tarayıcıda saklanır. Bu denetimle veya Copilot'un **Open Kiosk UI**
ikonuyla geçildiğinde aynı sekmedeki açık bağlantı oturumu kullanılır; parola,
API anahtarları ve SAS yeniden istenmez. **Apply & Launch** ve **Demo Mode**
mevcut arayüzü değiştirmez.
Agent kartları, sol menü, sohbet başlığı ve kütüphane aynı gradyan zeminli,
katmanlı kamera, laboratuvar şişesi ve radyo ikonlarını kullanır.
Fotoğraf Stüdyosu pembe, Lezzet Laboratuvarı mavi ve Zaman Yolculuğu yeşildir.
İkon ve gradyan renkleri açık/koyu temaya uyarlanır.
General'da Demo Mode anahtarı yoktur; **Full screen** varsayılan kapalıdır.
Demo/Canlı tercihi tarayıcıda saklanır. Kayıtlı Canlı mod yeni bir oturumda
ayar parolasını ister. Yenileme, sekmeyi kapatma veya arayüzü yeni sekmede
doğrudan açma ayrı bir oturum başlatır. Bağlantı anahtarları bu durumda
yeniden girilir. Parola penceresi
kapatılırsa sayfa Canlı modun kilitli olduğunu gösterir; Demo’ya otomatik geçmez.
fullscreen durumu tarayıcıyla senkron kalır. **Language → English** ve
**Theme → System** sabittir, değiştirilemez.
Connections alanları Demo'da da düzenlenebilir. Alttaki sabit **Apply & Launch**
bağlantıyı doğrular, kaydeder, canlı modu uygular ve popup'ı kapatır;
ikincil **Demo Mode** kayıtlı bağlantıyı silmeden Demo'yu açıp popup'ı kapatır.
İki buton da form kaydırılırken görünür kalır; model üretimi başlatmaz.
Sağ üstteki **Demo Mode** etiketine tıklamak doğrudan Connections sekmesini açar.
Voice sekmesinde model/ses kimliği seçilip ayrı kaydedilir; bu işlem API anahtarını
ve bağlantı alanlarını değiştirmez; devam eden üretim yoksa Voice ayrı kaydedilebilir.
`?ui=chat` ve `?ui=cowork` adresleri mevcut akış davranışlarını korur;
Home / Code, bu iki akış arasında geçiş anahtarı değildir.
Sol üstteki Apps ikonu ana root adresindeki klasik Kiosk UI'ı açar;
Home ve Agents butonları Copilot agent kataloğunda kalır.
Kiosk'un sağ kenarındaki dikey **Samples** butonu Copilot Library galerisini koyu
temada açar. Arama, tür filtresi, grid/liste ve görsel/video önizlemeleri aynı
arayüzü kullanır; kapatınca mevcut kiosk ekranına dönülür.
Kiosk'un sağ üst Ayarlar ikonu, Copilot ile aynı ayarlar panelini kiosk üzerinde
açar. Kiosk'taki **Demo Modu** etiketine tıklamak bu panelin Connections sekmesini açar.
Panel aynı Copilot sayfasını aynı kaynaklı bir iframe içinde kullanır;
bağlantı, ses, arayüz tercihi ve tam ekran ayarları ortaktır. Kapatmak kiosk
oturumunu ve sonucu korur, odağı paneli açan düğmeye döndürür; başlatma
butonları modu uygular. Üretim sürerken ayarlar kilitli,
sonuç hazır olduğunda veya üretim hatayla durduğunda açıktır.
Klasik kiosk ana ekranı doğrudan açılır; ziyaretçilerin Demo için parola girmesi gerekmez.
Klasik kioskta Canlı **Poz** ekranındaki **Fotoğrafı çek** düğmesi üç
saniyelik geri sayım başlatır. Çekim tamamlanınca kamera kapanır ve
fotoğraf önizlemesi açılır. **Tekrar çek** ile yeni poz verebilirsin.
Kamera açılamazsa **Örnek fotoğrafla devam et** önizlemeyi açar.
Her iki durumda da fotoğraf yalnızca **Tasarımı başlat** düğmesine
bastığında Foundry’ye gönderilir. Görsel hazır olduğunda sonuç ekranı
beklemeden açılır. QR paylaşım onayı ayrıdır.
Demo'da çekim yapılmaz; **Örnek sonucu göster** kayıtlı sonucu açar.
Klasik kioskta Tatlı Anı Stüdyosu'nun **Tema** ekranında altı tema bulunur.
Bir tema seçtikten sonra **Poz vermeye geç** düğmesi fotoğraf çekim ekranını açar.
Fotoğraf akışı hem **Chat** hem **Cowork** için klasik kiosk ile aynı sıradadır:
**Ofiste nasıl bir yıldızsın? → lezzet ruhun → tema → kamera/fotoğraf → üretim**.
Kamera ve dosya seçimi tema seçildikten sonra sunulur; fotoğrafı çekip
**Send** düğmesine basınca son üretim onayı gelir. Kamera izni reddedilirse
yeniden deneme, dosya ve örnek fotoğraf seçenekleri kullanılabilir.
Pencere veya sohbet kapatıldığında ve çekimden sonra kamera durdurulur.
**Cowork** üretim planını onaya sunar; çalışma alanında adımları ve indirilebilir
çıktıları gösterir. **Chat** akışı daha doğrudan ilerletir; canlı fotoğrafın
Foundry’ye gönderilmesi için her iki görünümde de onay gerekir.
Chat ve Cowork şıkları normal metin boyutunda, kompakt düğmelerdir;
yalnızca ürün seçeneklerinde ambalaj görseli gösterilir.
Diğer/Özel seçeneği bulunan adımlarda şıklara uymayan serbest metin doğrudan
özel yolun girdisi olur: podcast'te tarih ve an adı, Laboratuvarda Ar-Ge notu.
Seçenek veya ek metin sorusu tekrar sorulmaz; mevcut tarih, uzunluk ve içerik
doğrulamaları korunur. Diğer/Özel düğmesini seçmek mevcut iki adımlı akışı korur.
Chat ve Cowork üretim adımlarına tıklayınca adım çıktısı 11px metinle açılır.
Yazı adımında üretilen metin, görsel adımında gönderilen prompt ve küçük
çıktı önizlemesi gösterilir. Açılan adımlar ilerleme güncellemelerinde açık
kalır; hata veya durdurma halinde önceki adım çıktıları korunur.
Bu ayrıntılar yalnızca mevcut sohbetin belleğindedir; anahtarlar, SAS,
orijinal selfie ve özel mevcut yaş tahmini gösterilmez veya geçmişe kaydedilmez.
Çıktının altında **Change selections**, Laboratuvarda **Request revision**
ile aynı düğme satırındadır. Üretim ve Azure paylaşım hataları,
büyük uyarı panelleri yerine agent mesajı olarak sohbete eklenir.
Chat ve Cowork yanıtları aynı animasyonla sırayla görünür: 1,5 saniyelik üç
nokta beklemesinden sonra metin 80 ms aralıklarla 25 karakterlik parçalar halinde
açılır. Her yeni kullanıcı mesajının üstüne otomatik kaydırılır; kısa mesaj için
de yeterli alt boşluk bırakılır. Son kullanıcı girdisi üstte görünür kalırken
agent cevapları altında açılır ve ekranı yeniden kaydırmaz.
Henüz kullanıcı girdisi yoksa ilk agent cevabı esas alınır.
Metin açılırken sohbet aşağıya sürüklenmez.
Mesajların üzerinde agent adı ve ikonu tekrarlanmaz. Yanıt tamamlanmadan yeni
seçim alınmaz. Bağlantı modu değişikliği
yanıt zamanlayıcılarını temizler. Azaltılmış hareket tercihinde noktalar ve
imleç animasyonsuz gösterilir. Sohbet kaydırma çubuğu ince ve düşük kontrastlıdır.
Copilot podcast mesajı yalnızca oynatıcı, indirme ve sonuç aksiyonlarını içerir.
**Sources** düğmesi sağ paneli açar: **Citations** altında WebIQ dönem kaynakları,
**Outputs** altında çıktılar, hayal edilen sahne ve seslendirme metni bulunur.
QR görseli genel ikon boyutundan bağımsızdır; 240 piksele kadar büyür ve dar
ekranlarda mevcut alana sığar.

Demo modunda yeni görsel üretilmez ve kamera açılmaz; kayıtlı örnekler kullanılır.
Canlı üretimi Copilot **Settings** menüsünden Foundry bağlantısıyla açabilirsiniz.
Sohbetler ve kaynak selfieler yalnızca açık sayfada tutulur; yenileme veya
Demo/Canlı bağlantı modu değişikliği sohbetleri temizler.
Tamamlanan çıktıların görsel/video Blob'ları ve sınırlı başlık/agent bilgileri
aynı origin'deki `mai-kiosk-outputs` IndexedDB veritabanında saklanır.
Recents yenilemeden ve mod değişikliğinden sonra da korunur; kaynak selfie,
sohbet metni, API anahtarı, SAS ve paylaşım bağlantısı bu kayda eklenmez.
Bu kayıt buluta yüklenmez. Üretilen medya kişisel içerik barındırabilir;
güvenilir cihaz kullanın ve geçmişi kaldırmak için sitenin tarayıcı verilerini temizleyin.
Depolama kullanılamazsa üretim sonucu korunur, kaydedilemediği agent mesajıyla bildirilir.
Foundry ve WebIQ anahtarları ile Blob SAS, hem yerelde hem GitHub Pages'te
yalnızca açık sekmenin belleğinde kalır. Uygulama içindeki arayüz geçişi
aynı oturum kasasını kullanır. Anahtarlar ve SAS adres çubuğuna, QR'lara,
tarayıcı depolamasına veya çıktı geçmişine yazılmaz. Yalnızca gizli olmayan
bağlantı ayarları parola ile şifrelenerek saklanır. Eski kasa açıldığında
daha önce depoya yazılmış anahtarlar kaldırılır. Tarayıcı doğrudan servise
istek gönderdiği için yetkili kullanıcı kendi ağ isteklerini görebilir.
Parola unutulursa site verilerini temizleyip yeniden kurmak gerekir; bu işlem
tarayıcıdaki kayıtlı çıktıları da kaldırır.
Yerel `.env` varsa bağlantı formunda yalnızca kilit açıldıktan sonra yüklenir.

### Klasik kiosk

Yerelde `python local_server.py` çalıştırıp `http://localhost:8000/`
adresini açın. Demo modu Foundry anahtarı istemez ve model çağrısı yapmaz.
Demo kamera açmadan `samples/reference.jpeg` dosyasını gösterir. Fotoğraf
sonucu ise seçili temanın `samples/photo-<tema>.jpg` dosyasıdır. Kaynak fotoğrafı
değiştirmek kayıtlı sonuçları değiştirmez. Laboratuvar ve Podcast de
galerideki kayıtlı çıktıları kullanır.
Seçimler ve yeniden gösterme, bu hazır görselleri değiştirmez; arayüz bunu belirtir.
Laboratuvar adı, sloganı ve hikâyesi de gösterilen çıktının JSON kaydından okunur.
Örnek dosyalarının okunabilmesi için kiosk HTTP üzerinden açılmalıdır.

Laboratuvar akışı **Temel → Lezzet → An → Ar-Ge notu → Üretim** şeklindedir;
Chat ve Cowork da an seçiminden sonra aynı not sorusunu sorar.
Chat ve Cowork'ta ilk ve ikinci malzeme ayrı sorularda seçilir; ikinci soruda
**Tek malzemeyle devam et** seçeneği de vardır. Aynı malzeme iki kez seçilemez.
**Onlara Güveniyorum** not eklemeden devam eder. **Özel Not Ekle**, klasik
kioskta cihaz klavyesi ve masaüstü ekran klavyesiyle, sohbet arayüzünde mesaj
alanıyla en fazla 500 karakterlik bir not yazmayı sağlar. Canlı modda not,
ürün adı, slogan, hikâye ve görsel yönlendirmesini üreten LLM'e ek tasarım
tercihi olarak iletilir. Demo modunda not alınır ama kayıtlı çıktı değişmez.

Ana ekrandaki deneyim sırası **Tatlı Anı Stüdyosu → Lezzet Laboratuvarı →
Zaman Yolculuğu → Lezzet 2.0** şeklindedir.

### Lezzet 2.0

Klasik kiosk, Copilot Chat ve Cowork aynı seçimleri kullanır: **Ürün kategorisi
→ bir lezzet → bir süper güç → fotoğraf → sonuç**. Canlı modda klasik kiosk
fotoğraf adımına girince kamera açılır; dosya yükleme seçeneği yoktur.
Fotoğraf yalnızca üretim onayından sonra mevcut Foundry MAI görsel düzenleme
dağıtımına gider. Sonuç tek bir JPG'dir:
**Uçma** sahnesinde Ülker temalı robot çikolata mucidin üst çaprazında el sallar;
**Yerçekimi kontrolü** sahnesinde mucit ve küçük nesneler havada, robot yerde kalır;
**Buz** sahnesi İstanbul'da Galata Köprüsü'nün çevresindeki karlı sokakta geçer.
Üç güçte de resmi Ülker logosu ikinci referanstır; istem onu çikolata robotunun
önünde küçük, okunabilir bir rozet olarak konumlandırır.
Yeniden üretme kadrajı değiştirir. İcadın adı lezzet ve süper güçten türetilir.
Klasik kioskta üretim ve sonuç geçişi Tatlı Anı Stüdyosu'nun efektlerini kullanır.
Copilot'ta yalnızca standart işlem adımları gösterilir.

Demo, seçimlere göre cihazda temsili bir sahne çizer; kamera,
Foundry ve paylaşım servisini çağırmaz. Canlı sonuçta **Yükle ve QR oluştur**
(Copilot'ta **Upload & Create QR**) mevcut Azure Blob ayarını kullanır ve
onay verilirse yalnızca sonuç JPG'sini yükler; kaynak selfie paylaşılmaz.
Paylaşım hazır değilse klasik kiosktaki **Paylaşım ayarlarını aç** düğmesi
**Connections** sekmesine götürür. Sunucu SAS'ının süresi dolduysa
sunucu yapılandırmasında yenilenmesi veya geçerli bir container Create SAS'ının
Connections'ta bir kez kaydedilmesi gerekir. Aynı sekmedeki Copilot veya kiosk
bu ayarı paylaşır. Bağlantı olmasa da JPG indirilebilir.

Deneyimin iki arayüzdeki adını değiştirmek için `kiosk-engine.js` dosyasında
`EXPS.invention.name` değerini düzenle. `id` ve ekran adlarını değiştirme.
Gövde, fabrika ve süper güç istemleri `invention.js` içindedir.

### Nostalji Podcast · Zaman Yolculuğu

Kiosk seçim kartları ortak arka plan kullanır; buton görselleri CSS sepya filtresiyle
gösterilir. Copilot'taki Zaman Yolculuğu ürün butonlarında da aynı filtre uygulanır;
kaynak ürün görselleri ve üretime gönderilen referanslar değiştirilmez.

Klasik kiosk, Cowork ve Chat aynı sırayı kullanır:
**Ülker ürünü → dönem → an → selfie → isteğe bağlı detay → üretim**.
Detay adımında seçilen anın adıyla ek bilgi sorulur; boş bırakılarak devam edilebilir.
En fazla 240 karakterlik detay paylaşılabilir. Detay yoksa seçilen an, dönem ve
ürün üzerinden kurgusal sahne oluşturulur; paylaşılmamış kişisel bilgi varsayılmaz.
Dönem butonları 60’lardan 2010’lara uzanır; ayrı “Özel bir tarih” butonu yoktur.
Ana kartta deneyimin yaklaşık süresi **3 dk** gösterilir.
Hanımeller ve Çokoprens, bu deneyimdeki ürün seçeneklerine eklidir.
Ambalaj görselleri yerel `assets/hanimeller.png` ve `assets/cokoprens.png`
dosyalarından tüm arayüzlerde gösterilir; kaynakları Ülker'in resmi
[Hanımeller](https://www.ulker.com.tr/tr/markalar/hanimeller) ve
[Çokoprens](https://www.ulker.com.tr/tr/markalar/cokoprens) sayfalarıdır.
60’lar, 70’ler, 80’ler, 90’lar ve 2000’ler seçilebilir. Özel tarih doğal
dille de yazılabilir: `90 lar` → `01.01.1995`, `70 ler` → `01.01.1975`,
`Mayıs 1995` → `01.05.1995`, `23 Nisan 2004` → `23.04.2004`.
Yalnızca yıl verilirse 1 Ocak kullanılır; ay belirtilirse ayın ilk günü,
gün belirtilirse o gün korunur. Yıl eksikse tahmin edilmez.
Standart ifadeler yerelde çözülür; diğer ifadeler Demo kapalıyken aynı
Foundry metin modeli ve anahtarıyla JSON olarak ayrıştırılır (web araması yok).
Çözümlenen tarih 1944 ile bugün arasında takvim doğrulamasından geçer.
Chat/Cowork yazılan tarihi sonraki soruda gösterir; dönem düğmeleri aralık
seçimi olarak korunur. Klasik özel tarih alanı aynı çözümleyiciyi kullanır.
An seçenekleri okul çıkışı, aile ziyareti, ilk iş günü, yolculuk ve Diğer’dir.
Diğer için 80, kişisel anı için 240 karakter sınırı vardır. Masaüstünde
ekran klavyesi, mobilde cihaz klavyesi kullanılır. Diğer girişinde **Geri dön**
düğmesi daima görünür; yazılan metin klasik kioskta korunur. Cowork üretim planını;
Chat de canlı anının Foundry’ye gönderilmesini onaylatır.

Gerçek WebIQ servisine `POST https://api.microsoft.ai/v3/search/web` çağrısı
yapılır; Foundry `web_search`/Responses araması kullanılmaz.
İstek: `maxResults: 10`, `language: "tr"`, `region: "TR"`, `safeSearch: "off"`.
`contentFormat` ve `maxLength` gönderilmez; servisin varsayılanları kullanılır.
Sorgu seçilen tarihe göre örneğin `4 Nisan 1992 gazete manşetleri`,
dönem aralığında `1990-1999 gazete manşetleri` olur.
`x-apikey` yalnızca ayrı WebIQ anahtarını taşır; HTTP Host tarayıcı tarafından
`api.microsoft.ai` olarak belirlenir. Anahtar Connections'taki WebIQ alanında
veya yerel `.env` içinde `WEBIQ_API_KEY` ile yapılandırılır; Foundry anahtarı
WebIQ'ya gönderilmez. Boş veya maskeli anahtarla arama yapılmaz.
[WebIQ REST sözleşmesindeki](https://learn.microsoft.com/en-us/web-iq/reference/web-search)
erişim hataları açıkça gösterilir; başka bir arama servisine sessizce geçilmez.
Foundry metin modeli yalnızca dönen `webResults` içeriklerini kısa manşetlere
özetler; kaynaklar modelin ürettiği URL'lerden değil gerçek sonuçlardan alınır.
Ayrı ve katı bir kaynak doğrulama turu yapılmaz.
Bir veya iki kaynaklı haber doğrudan kullanılır; tek haber yeterlidir.
Eski dönemler için ansiklopedik kaynaklar da kabul edilir; birincil arşiv,
birebir yıl alıntısı ve kesin olay günü kanıtı zorunlu değildir.
Araştırma tamamlanmaz veya hiç kaynaklı haber bulunamazsa görsel/ses üretilmez;
yeniden deneme ve dönem değiştirme gerekir. AI kaynak değerlendirmesi hatasız
olma garantisi değildir; sonuçtaki bağlantılar bağımsız kontrol için açılabilir.

Selfiedeki yaklaşık **2026 yaşı** Foundry’de arka planda tahmin edilir;
kullanıcıya gösterilmez ve yaş sorusu/onayı yoktur. Seçilen dönemin orta yılı
ve yaklaşık doğum yılı üzerinden anlatım bağlamı için geçmiş yaş hesaplanır; imkânsız veya
10’dan küçük sonuçlar yaratıcı canlandırma için **10 yaşa** sabitlenir.
Bu gerçek tarihsel yaş iddiası değildir. Tek ve net bir yüz yoksa yeniden
selfie istenir; başarısızlıkta sahte yaş tahmini verilmez.

Çıktı **iki bölümlü, üç görselli, indirilebilir bir radyo tiyatrosudur**.
İlk bölüm **gazete için 8–10 saniye**: “Takvimler ... gösterirken, güneşli
bir yaz/kış gününde ülke gündemi oldukça hareketliydi.” benzeri kısa bir
giriş okunur; kaynaklı dönem haberleri yalnızca gazete görselinde ve kaynak
listesinde gösterilir, seslendirmeye eklenmez. İkinci bölüm **iki anı karesi
için toplam 15–20 saniye**: “O gün kahramanımız...” ile başlayan anı ve
duygusal kapanış için modele 14–18 kelimelik iki kısa cümle hedefi verilir;
bu hedefin dışındaki kelime sayıları üretimi durdurmaz.
Ses süreleri kayıt öncesinde ölçülür. Kısa seslerde görüntü/müzik bekletilir;
üst sınırı aşan sesler hızlandırılmaz veya kesilmez, açık hatayla durdurulur.
Gazete ve ilan gerçek arşiv malzemesi değildir.
**Anılar Gazetesi** karesinin manşetlerini, ürün ilanını, yazılarını ve tüm
yerleşimini MAI üretir; uygulama gazeteye yazı veya tasarım katmanı eklemez.
Modele seçilen tarih (gün/ay/yıl verilmişse aynen), bir veya iki kaynaklı haber
manşeti, özgün ürün reklam manşeti ve seçilen ürünün görseli iletilir.
Ürün referansı gerçek tarihî ambalaj/reklam iddiası değildir; kurgu açıklaması
da MAI tarafından gazetenin içine yazılır.
Görsel promptlarında ürün adı yerine genel bir atıştırmalık tanımı kullanılır;
anlatım ve görsel yönlendirmelerden taşınan seçili ürün adı da temizlenir.
Anı ve kapanış karelerinin her biri orijinal selfieyi ve seçilen ürünün
görselini referans alır; ürünün görünümü metinsel adından değil referanstan alınır.
Bu iki görselde hesaplanan sayısal yaş yerine seçilen yıldan bugüne geçen
yıl sayısıyla geçmiş görünüm istenir; içinde bulunulan yıl için gençleştirme
istenmez. Mekân, kıyafetler ve eşlik eden kişiler seçilen anıya göre oluşturulur;
yüz kimliği korunur. Ambalajın şekli ve oranları ürün referansıyla eşleşirken
atıştırmalık ve ambalaj sahnenin sıcak analog sepya paletine uyarlanır.
Üç görsel isteği aynı anda başlatılır; sonuçlar sahne sırasına göre yerleştirilir.
Chat/Cowork her görsel adımının durumunu ayrı gösterir. Bir istek hata verirse
diğerleri iptal edilir ve hepsi durmadan ses/video üretimine geçilmez;
servis reddi otomatik tekrar denenmez.
Kapanışta sahne devamlılığı önceki anının metinsel görsel yönlendirmesiyle
istenir; önceki üretilmiş fotoğraf ikinci referans olarak gönderilmez.
Görsel devamlılık talimatları yalnızca `memoryVisual` ve `endingVisual`
alanlarına aittir; seslendirilen anı ve kapanış metinleri teknik eşleştirme
ifadeleri yerine doğal olay ve duygu anlatımı içerir.
Tüm karelerde sepya görünüm ve hafif film greni korunur; titreme yerine sahne
boyunca belirgin pan ve sırayla yakınlaşma/uzaklaşma uygulanır; zoom %8’den
%20’ye çıkar veya tersine döner, yatay pan kadraj genişliğinin %5,6’sıdır. Hareket her yeni
fotoğrafta baştan başlar; azaltılmış hareket tercihinde pan ve zoom kapatılır.
Mikrofon açılışı yoktur.
**Kaynaklı dönem bilgileri**, **Hayal edilen sahne** ve seslendirme metni
ayrıca gösterilir; hava, kişisel sahne ve yüz dönüşümü yaratıcı tahmindir.
Video otomatik başlamaz. İptal veya hata önceki başarılı videoyu değiştirmez.
Demo yalnızca `samples/podcast/` altındaki gerçek kayıtlı MP4’ü oynatır.
Kütüphanede ayrıca kullanıcının sağladığı **Zaman Yolculuğu · Bayram Sofrasında
Biskrem Paylaşımı** videosu bulunur (`bayram-sofrasi-biskrem.mp4`, yaklaşık
28 saniye). Kapağı aynı videodan alınmıştır; yeniden üretim yapılmamıştır.
MP4 kapsayıcısı tarayıcıda doğru süre bilgisi için düzenlenmiş, görüntü ve ses
yeniden kodlanmadan korunmuştur.
Bu ek örnek varsayılan okul çıkışı Demo kaydını değiştirmez.
Güncel `radio-theater` kaydı yaklaşık 27 saniyedir: kurgu gazete, okul çıkışı
anı ve kapanış olmak üzere üç sepya kare, üç cümlelik yeni seslendirme ve
2000’ler için hazırlanmış özgün müzik içerir. Demo selfie yaş tahmini bu
kaydın metadata’sından okunur; model çağrısı yapılmaz. Kapanış karesi yalnızca
kaynak selfie referansıyla üretilmiştir; önceki kare ikinci referans olarak
gönderilmemiştir.
Yeni Demo kaydı `radio-theater-v1` biçiminde hazırlanmış olmalıdır; eski
mikrofonlu kayıt yeni deneyim gibi gösterilmez. MAI politika reddi gibi servis
hataları açıkça gösterilir ve başka bir görselle sessizce değiştirilmez.

Canlı video, üç ayrı Speech kaydının zamanlaması korunarak cihazda Web Audio,
Canvas ve MediaRecorder ile birleştirilir; ayrı bir video-modeli servisine
gönderilmez. H.264/AAC MP4 destekleniyorsa MP4, diğer uygun tarayıcılarda WebM
üretilir. Video kodlama sesin süresi kadar sürer; sekme açık tutulmalıdır.
Sekme arka plana geçerse eksik animasyonlu video döndürmek yerine açık hata
gösterilir. Selfie için kullanıcı kamera açabilir veya fotoğraf yükleyebilir;
mikrofon izni istenmez. Demo kamerayı açmaz ve kayıtlı örneği kullanır.

Her on yıl için 1940–2020 arasında bir kez hazırlanmış özgün enstrümantal döngü
`assets/podcast-music/` altında bulunur. Bunlar dönemlerden esinlenir; gerçek
arşiv kayıtları veya bilinen şarkılar değildir. `python tools/generate-podcast-music.py`
aynı besteleri yeniden üretir. Özel tarihte ilgili on yıl seçilir. Müzik videoya
karıştırılır, konuşma sırasında kısılır ve başta/sonda yumuşakça girip çıkar.
Kullanıcı başına yeni müzik servisi çağrısı veya müzik üretim ücreti yoktur.

Web araması dönem seçildiğinde yıl aralığının tamamını, özel tarihte ilgili
yılı ve varsa tarih sınırını, ayrıca genel an türünü araştırır.
Kişisel anı, Diğer metni, selfie veya yaş web aramasına gönderilmez.
Selfie yaş tahmini ve geçmiş yüzün üretilmesi için, anı ise hikâye ve görsel
üretimi için Foundry’ye; anlatım seslendirme için Speech’e gönderilir.
Hassas kişisel bilgi yazmayın. WebIQ, Foundry'den ayrı bir arama servisidir;
[WebIQ belgelerini](https://learn.microsoft.com/en-us/web-iq/reference/web-search)
ve kurumunuzun bu servis için veri işleme koşullarını değerlendirin.

Repo kökündeki `.env` dosyası varsa Demo anahtarı kapatılınca bağlantı formu otomatik
doldurulur. `FOUNDRY_ENDPOINT`, `FOUNDRY_API_KEY`,
`FOUNDRY_IMAGE_DEPLOYMENT`, `FOUNDRY_LAB_DEPLOYMENT` ve isteğe bağlı
`FOUNDRY_SPEECH_VOICE` ve `WEBIQ_API_KEY` alanlarını
`AD=değer` biçiminde yazın; değerler tek veya çift tırnak içine alınabilir.
Değişken genişletme ve satır sonu yorumları desteklenmez.
Dosyadaki bağlantı alanları tarayıcıda kayıtlı değerlerin önüne geçer; açılışta
seçilen anlatıcı sesi korunur. Boş bağlantı değerleri de
ilgili alanı temizler. `.env` Git tarafından yok sayılır; commit etmeyin.
Yerel sunucu yalnızca bu cihazdan erişilir, `.env` ve diğer gizli yolları
doğrudan sunmaz; form ayarları aynı origin üzerinden önbelleksiz okunur.
GitHub Pages bu yerel ayarları istemez. Bağlantıyı onaylamadan model çağrısı
yapılmaz. HTML'yi doğrudan açarsanız ayarları elle girebilirsiniz.

Canlı mod için Microsoft Foundry kaynak adresini (`https://<kaynak>.services.ai.azure.com`),
aynı kaynağın API anahtarını ve **Deployments** listesindeki tam görsel
dağıtım adını girin. Görsel modeli alanına katalog adı otomatik yazılmaz;
katalog adı ve dağıtım adı farklı olabilir. Tatlı Anı Stüdyosu
`/mai/v1/images/edits` isteğini tarayıcıdan doğrudan Foundry’ye gönderir;
fotoğraf üretimi Python’a bağlı değildir. `404` hatasında kaynağı ve
dağıtımın MAI görsel düzenlemeyi desteklediğini kontrol edin.
`400` hatasında uygulama tanıdığı biçim, boyut veya
içerik hatasını gösterir; ham servis yanıtı veya anahtar gösterilmez.
Görsel yanıtının tamamlanması için en fazla üç dakika beklenir. Zaman aşımı,
kesilen bağlantı ve Foundry’nin istek sınırı ayrı hatalar olarak gösterilir.
Tatlı Anı Stüdyosu, her onaylı Canlı fotoğraf üretiminden önce Foundry’ye
anahtarsız bir `HEAD` isteğiyle ulaşmayı dener. Bilgisayar uyandıktan sonra
ağ henüz bağlanmadıysa yalnızca bu kontrol, en fazla 45 saniye boyunca
tekrarlanır. Kontrol fotoğraf veya istem göndermez, arka planda çalışmaz
ve üretim isteğinin CORS iznini doğrulamaz. Foundry’ye ulaşılamazsa fotoğraf
gönderilmeden hata gösterilir; **Tekrar dene** aynı referansları korur.
Tatlı Anı Stüdyosu, yalnızca Foundry `429` döndürüp tarayıcıya okunabilir,
en fazla 15 saniyelik bir `Retry-After` veya `retry-after-ms` başlığı verdiğinde
aynı isteği bir kez yeniden gönderir. Yanıtı belirsiz kalan bağlantı hataları
ve zaman aşımları otomatik yeniden denenmez.
Lezzet Laboratuvarı için
aynı kaynaktaki `gpt-5.4-mini` dağıtımı varsayılan metin modelidir; bağlantı
ayarlarından başka bir dağıtım seçilebilir veya adı elle girilebilir.
Metin modeli Laboratuvar ve Podcast için gereklidir; yalnızca Fotoğraf
kullanılacaksa bu alan boş bırakılabilir. Podcast, `web_search` destekli bir
GPT dağıtımı gerektirir; araştırma `/openai/v1/responses` üzerinden yapılır.
Speech aynı Foundry uç noktası ve anahtarıyla `/tts/cognitiveservices/v1`
üzerinden SSML ve MP3 kullanır. Varsayılan
`speech_synthesis_voice_name` **`en-US-Harper:MAI-Voice-2-Flash`**’tır.
**Açılış ekranındaki Podcast anlatıcı sesi** alanından değiştirilir;
bu alan Demo anahtarı kapatılınca bağlantı ayarlarıyla birlikte görünür.
Copilot bağlantı ayarları da aynı anlatıcı tercihini kullanır.
Ses adı desteklenmiyorsa hata gösterilir; farklı bir sese
veya tarayıcı sesine sessizce dönülmez. Demo kaydının sesi değişmez.
GPT modelleri `/openai/v1/chat/completions`, adı `MAI-` ile başlayan metin
dağıtımları eski `/mai/v1/chat/completions` API'sini kullanır.
Canlı Laboratuvar önce LLM ile ad, slogan, hikâye ve İngilizce görsel yönlendirmesi
üretir; alanları ve uzunluklarını doğruladıktan sonra ambalaj görselini oluşturur.
Ürün adı lezzet çağrışımlarından türetilmiş, en fazla 16 karakterlik tek kısa
kelimedir; marka veya ürün türü ada eklenmez. Slogan 2–3 kelimedir.
Kelime sınırını aşan model yanıtları kesilmez; hata gösterilir ve görsel üretilmez.
Metin modeli hatasında cihazda hazırlanmış metne sessizce dönülmez; hata ekranı
gösterilir ve görsel çağrısı yapılmaz. Demo yalnızca statik örnek dosyalarını okur.

Laboratuvar ambalajları, Ülker'in [resmi sitesindeki logoyu](https://www.ulker.com.tr/documents/1200px-ulker_logo_2_svg.png)
yerel `assets/ulker-logo.png` dosyasından kullanır (`CONFIG.event.productLogo`).
Canlı üretimde logo, oranı korunarak PNG referansına yerleştirilir ve
`images/edits` çağrısına gönderilir; prompt logonun harflerini, renklerini ve
beyaz konturunu korumasını ister. Modelin logoyu birebir aktarması garanti değildir.
Promptta logo için ambalajın ön yüz genişliğinin %12–15'i hedeflenir;
ürün adı görselde öne çıkar. Üretilen görselde oran modelin çıktısına bağlıdır.
Logo yüklenemezse canlı üretim hata verir; temsili yazı logosuna dönülmez.
Demo için yeniden üretim yapılmaz; mevcut kayıtlı ambalaj gösterilir.

Laboratuvar sonucundaki **Revizyon İste**, mevcut tasarımı ve resmi logoyu görsel
referansları olarak kullanır. Kullanıcı en fazla 500 karakterle değişikliği yazar;
klasik kioskta ekran klavyesi, mobilde ve Cowork/Chat'te metin alanı kullanılır.
İstenmeyen ayrıntılar ve değiştirilmesi istenmeyen ad/slogan korunur; metin sınırları
revizyonda da doğrulanır. Klasik kiosk, revizyon sürerken ortada mevcut
ambalajı gösterir. Cowork revizyonu onaylatır, Chat doğrudan başlatır.
İşlem hata verir veya durdurulursa önceki sonuç korunur; sonraki revizyon en güncel
başarılı görseli referans alır. Demo modunda buton açıklamayla devre dışıdır.

Açılışta arayüzü seçin; örneklerle devam etmek için varsayılan **Demo Modu**
anahtarını açık bırakın. Üstteki etiket yalnızca Demo etkinse görünür.
Sağdaki kalıcı **Ayarlar** menüsünden
sesi açıp kapatabilir, tam ekrana geçebilir, modu değiştirebilir ve
**Örnek tasarımlar** galerisine gidebilirsiniz. Mod seçimini onaylamak ana ekrana
döner, kamerayı durdurur ve mevcut deneyimi sıfırlar; sonradan açılan mod
penceresini Escape ile kapatmak mevcut modu ve deneyimi korur. İşlem sürerken
mod değiştirme devre dışıdır.

Operatör parolası ayarları tarayıcıda saklanırken korur; sunucu tarafı
kimlik doğrulaması değildir. Canlı kullanımda sağlayıcıya istek göndermek için
Foundry ve WebIQ anahtarları tarayıcı belleğinde çözülür. Bu nedenle canlı modu
yalnızca güvendiğiniz cihazda ve kısıtlı anahtarlarla kullanın; paylaşılan
üretim anahtarları için bir sunucu aracısı gerekir. Doğrudan tarayıcı bağlantısı için Foundry
uç noktası, sayfanın origin’i ile `api-key` ve `Content-Type` başlıklarına CORS
izni vermelidir. Speech için ayrıca `Ocp-Apim-Subscription-Key` ve
`X-Microsoft-OutputFormat` başlıklarına ve Speech yoluna izin gerekir.
Uç nokta CORS’a izin vermiyorsa bu statik sürümde demo
modunu kullanın.

Canlı fotoğraf üretiminde referans fotoğraf Foundry’ye gider.
Hiçbir paylaşım servisi yapılandırılmasa da senaryolar ve cihazdan indirme çalışır.
Demo QR/linkleri seçili temanın
statik JPEG’ine, Laboratuvarın kayıtlı ambalajına veya Podcast MP4’üne doğrudan
gider; paylaşım sunucusu gerekmez.

### GitHub Pages’te doğrudan Blob QR

**Ayarlar → Connections → Azure Blob container SAS URL (optional)** alanına,
fotoğrafları anonim okumaya açık olan container için HTTPS-only, yalnız
**Create** izinli yükleme SAS’ını girin. **Paylaşımı kaydet** veya
**Apply & Launch** ile uygulayın. Function veya fotoğraf başına Read SAS gerekmez.

Ziyaretçi **Yükle ve QR oluştur** dediğinde kiosk yalnızca üretilen sonucu
rastgele bir dosya adıyla Azure Blob’a yükler. Yükleme başarılı olunca QR,
**o fotoğrafın doğrudan HTTPS adresini** gösterir; SAS içermez. Bu bağlantı
süreli değildir: görsel Azure’da erişilebilir olduğu sürece bağlantıyı
bilen herkes açabilir. Kiosk Azure erişim düzeyini değiştirmez.
[Blob CORS ve kurulum adımları](QR_PAYLASIM_MIMARISI.md#github-pages-ile-doğrudan-blob-qr).

### Azure Blob ile isteğe bağlı fotoğraf paylaşımı

Kiosk, Chat ve Cowork yalnızca kullanıcı **Yükle ve süreli bağlantı oluştur**
düğmesini seçtiğinde üretilen görseli aynı kaynaklı Python servisine gönderir.
Python, özel Azure container’ına yazar ve `/s/<rastgele-kimlik>` bağlantısı
döndürür. SAS tarayıcıya veya QR’a gönderilmez. Referans selfie, istemler ve
sohbet metni yüklenmez. Bu yol yalnızca Fotoğraf ve Laboratuvar’ın JPEG,
PNG veya WebP çıktıları içindir (en fazla 8 MB).

1. Özel bir Azure Blob container’ı için HTTPS’e kısıtlı, süreli bir **container
   SAS** oluşturun. En az yetkili seçenek **Read + Create** (`rc`); List ve
   Delete vermeyin. Tam SAS URL’sini yalnızca `local_server.py` sürecinin
   `AZURE_BLOB_CONTAINER_SAS_URL` değişkenine veya sunucunun git’e alınmayan
   `.env` dosyasına koyun. **Connections** sekmesindeki SAS alanı
   Python servisini yapılandırmaz; o alan doğrudan Blob yüklemesi içindir.
   QR veya ekran görüntüsüyle paylaşılmış bir SAS’ı iptal edin veya
   geçerliliğinin bitmesini bekleyip yeni SAS kullanın.
2. `python .\local_server.py --port 8000` ile sunucuyu başlatın. Ayarları
   değiştirdiğinizde terminalde `Ctrl+C` ile kapatıp yeniden başlatın.
   Normal kiosk `http://localhost:8000/` adresinde
   kalır. Python doğrudan Azure’a bağlandığı için tarayıcı Blob CORS kuralı
   gerekmez. Storage ağ kuralları Python’un çalıştığı makinenin Azure’a
   erişmesine izin vermelidir. GitHub Pages bu Python yolunu kullanmaz;
   yukarıdaki anonim okumaya açık Blob akışını kullanın.
3. Telefonda açılacak QR için `KIOSK_SHARE_PUBLIC_URL` değerini, sonuna yol
   eklemeden, telefondan ulaşılabilen HTTPS adresine ayarlayın. Bu durumda
   Python varsayılan `127.0.0.1:8001` adresinde **ayrı, salt okunur** bir
   servis açar (`--share-port` ile değiştirilebilir). HTTPS proxy’de yalnızca
   `/s/` yolunu **8001**’e yönlendirin; ana kiosk portu **8000**’i veya
   `/local-config` ve `/api/share` yollarını dışarı açmayın. Proxy erişim
   loglarında bağlantı kimliklerini saklamayın ve kesintisiz kullanım için
   istekleri oran sınırlayın. HTTPS adresi yoksa bağlantı yalnızca kiosk
   cihazında açılır; telefon QR’ı gösterilmez.

Bağlantıyı bilen kişi başka bir blob’a erişemez ve dosya yükleyemez, ancak
süre dolana kadar o görseli görebilir. Bağlantı en fazla 15 dakika geçerlidir
ve Python yeniden başlarsa geçersiz olur. Bu süre dosyanın Azure’dan silindiği
anlamına gelmez. Paylaşım başarısızsa cihazdan indirme çalışmaya devam eder;
QR çizimi başarısızsa mevcut bağlantıyı kullanabilirsiniz.

#### GitHub Pages’te telefon açılış sayfası (isteğe bağlı)

`foto/index.html` ve `share-page.js` statik dosyalardır. QR’ın
`https://<kullanıcı>.github.io/<repo>/foto/#<rastgele-kimlik>` biçiminde
bir bağlantı üretmesi için:

1. `foto/index.html` içindeki `kiosk-share-backend` meta alanının `content`
   değerine `KIOSK_SHARE_PUBLIC_URL` ile aynı **salt okunur HTTPS adresini**
   yazın. Bu adres gizli değildir; SAS burada hiçbir zaman yer almaz.
2. Kendi yönettiğiniz veya güvendiğiniz GitHub Pages sitesinde bu dosyaları
   yayınlayın. Python’un yerel `.env` dosyasına
   `KIOSK_SHARE_PAGE_URL=https://<kullanıcı>.github.io/<repo>/foto/`
   satırını ekleyip Python’u yeniden başlatın. Bu satıra `#` veya bir kimlik
   eklemeyin; sonraki QR’lar için Python kimliği otomatik üretir. Eski
   `share.html` bağlantıları `foto/` sayfasına yönlenir.

Pages yalnızca sayfayı sunar. Sayfa görseli Python’un salt okunur `/s/`
adresinden alır; fotoğraf ve SAS GitHub’a yüklenmez. `#` sonrasındaki kimlik
GitHub’a giden sayfa isteğinde bulunmaz. `/foto/1` gibi tahmin edilebilir
numaralar kullanılmaz: bağlantıyı bilen kişi sadece o görseli, en fazla
15 dakika boyunca açabilir. Python ve HTTPS erişimi ayakta kalmalıdır.
`.env` dosyasını veya gerçek SAS içeren test dosyalarını yayımlamayın.

Eski dosyaları temizlemek için Azure Portal’da **Lifecycle management**
altına yalnızca etkinlik container’ını hedefleyen bir silme kuralı ekleyin.
Örneğin `kiosk-results` container’ındaki bir günden eski dosyalar için:

```json
{
  "rules": [{
    "name": "deleteKioskResults",
    "enabled": true,
    "type": "Lifecycle",
    "definition": {
      "filters": {
        "blobTypes": ["blockBlob"],
        "prefixMatch": ["kiosk-results/"]
      },
      "actions": {
        "baseBlob": { "delete": { "daysAfterCreationGreaterThan": 1 } },
        "version": { "delete": { "daysAfterCreationGreaterThan": 1 } },
        "snapshot": { "delete": { "daysAfterCreationGreaterThan": 1 } }
      }
    }
  }]
}
```

Bu kural uygulama tarafından kurulmaz; mevcut policy’ye ilgili kuralı ekleyin,
diğer kuralları değiştirmeyin. Lifecycle gün bazlı ve asenkrondur; **bir saat
sonra silinme veya tam 24 saatte temizlenme garantisi yoktur**. Soft delete
açıksa silinen veriler onun retention süresince tutulabilir. Dosya silinirse,
link veya sunucudaki SAS biterse görsel erişilemez olur; SAS bitişi dosyayı silmez.
Blob kullanımı ücretsiz depolama garantisi sağlamaz.

## Canlı test örnekleri

`samples.html` her örnek kimliğinin en güncel çıktısını gösteren ortak galeridir:
altı fotoğraf teması, bir Podcast ve dört Lezzet Laboratuvarı kartı.
Laboratuvarda Vişkora, Fıstamel, Çivana (çilek ve Hindistan cevizi bisküvisi)
ve Portahve (portakal ve Türk kahveli çikolata barı) yer alır.
Galeri ana sayfayla aynı renkleri kullanır; ortak renkler `kiosk-theme.css`
dosyasında tanımlıdır. Deneyim ve arama filtreleri vardır; sürüm ayrımı yoktur.
Yeni denemeleri farklı dosya adlarıyla `samples/` altında saklayıp
`samples.js` içindeki `SAMPLE_ATTEMPTS` listesine ekleyin. Aynı senaryonun `id`
değerini koruyun; en sona eklenen kayıt öncekinin yerini galeride alır.
Farklı Laboratuvar tarifleri için `lab-wafer`, `lab-biscuit` ve `lab-chocolate`
gibi ayrı kimlikler kullanın; `lab` kimliği Demo'nun Vişkora çıktısını korur.
Eski çıktıları yalnızca
yeni çıktılar doğrulandıktan ve silme izni alındıktan sonra temizleyin.
Bu liste galeri ve Demo sonuçları için ortaktır. `path` uzantısız JPEG yoludur;
`raw` ve `prompt` alanları farklı konumdaki ham PNG ve JSON dosyalarını gösterebilir.
Fotoğraf kayıtlarının `productId` değeri görseldeki gerçek ürüne karşılık gelmelidir.
Güncel fotoğraf JPEG'leri `samples/photo-*.jpg`; kaynak PNG'leri ve Laboratuvar
örnekleri `samples/reference-photo/` altında saklanır. Podcast örneği
`samples/podcast/` altındadır; `video` MP4, `poster` ilk gazete karesinin yoludur.
Radyo tiyatrosu JSON kaydı `radio-theater-v1` formatında üç sıralı sahne,
seslendirme metni, sahne başlangıç zamanları ve yaklaşık yaş bilgisini saklar.
Eski deneme arşivleri ve yinelenen fotoğraf JPEG'leri temizlendi.
Her örneğin ham PNG, kioskta oluşturulan JPEG ve JSON kaydı bulunur.
Portrelerin üretim kayıtlarında o üretimde kullanılan referansın SHA-256
özeti saklanır. Demo kamera ekranındaki güncel `samples/reference.jpeg`
dosyası bu kayıtları veya sonuçları değiştirmez. Podcastin anı/kapanış kareleri örnek selfieyi
referans alır; Laboratuvar ambalajları kişi fotoğrafı kullanmaz. Yeni Laboratuvar
örneklerinde GPT'nin ürettiği metin ve görsel yönlendirmesi de JSON kaydında
saklanır. Anahtar bu örneklere eklenmez. Bu dosyalar herkese açık Pages
yayınına girdiğinden fotoğrafları ve üretilen sonuçları yalnızca ilgili
kişinin yayımlama izniyle bu klasöre koyun.

Kioskun koyu üst çubuğunda ve yeni görsellerin Microsoft/etkinlik imzasında
beyaz yazılı, kırmızı yıldızlı şeffaf Yıldız Holding logosu kullanılır
(`assets/yildiz-holding-logo-light.png`). Microsoft ve Yıldız Holding
logoları arada ayırıcı işaret olmadan yan yana durur. Fotoğraf çıktılarının
sol altında ürün minyatürü, ürün adı veya tema başlığı yoktur. Kayıtlı
fotoğraf ve ambalaj örneklerinde aynı imza kullanılır; ham görseller değişmez.
Reklam Yüzü, Uzay Yolculuğu ve Pop Art temalarında karakter bir eliyle ürünü
tutar, diğer eliyle gösterir. Minecraft temasında ise selfie ilk referans, özgün
ambalaj ikinci referanstır. Ambalaj, doğal oranı ve mevcut ürünlerin özgün
piksel ayrıntıları korunarak 1024×1024, opak beyaz zeminli bir PNG’ye yerleştirilir. Prompt,
ambalajı ilk sıraya koyar: kapalı paket öndeki çimen basamağında kadrajın
yaklaşık yarı genişliğini kaplar; önden görünür, keskin ve özgün yazıları
okunurdur. Selfie yalnızca benzerlik içindir. Kişinin yüzü, saçı ve vücudu
özgün bir blok karakter olarak yeniden oluşturulur; gerçek yüz fotoğrafı
karaktere yapıştırılmaz. Orman da blokludur, ambalaj ise pikselleştirilmez.
Kar Küresi ve Çikolata Fabrikası da aynı yöntemle hazırlanan gerçek
ambalajı ikinci referans olarak gönderir. Karakter kapalı paketi tek eliyle,
ön yüzü kameraya dönük ve etiketi kapanmayacak şekilde tutar. Prompt,
ambalajı açmadan özgün biçimi, renkleri, logosu ve yazıları korumayı ister.
Kar Küresi’nde Coco Star seçilirse örgü atkı, ambalaja uyan mavi ve yeşil
geniş şeritlerden oluşur; yüzü veya paketi kapatmaz.
Çikolata Fabrikası’nda Cocostar seçilirse çikolata üretim hattının etrafı
hindistan cevizi palmiyeleriyle çevrili bir seradır; diğer ürünlere bu
sahne uygulanmaz. 4:5 çıktı, kiosk imzası ve Demo örnekleri değişmez.
Uzay Yolculuğu, mor-mavi nebula ve kuyruklu yıldız sahnesini korur. Kıyafetin
göğsündeki tek Microsoft işareti için şeffaf PNG referansı gönderilir;
işaretin arkasında kutu veya rozet yoktur, sahnenin kendisi şeffaf değildir.
Chat ve Cowork’ta dosya seçildiğinde Gönder düğmesi fotoğraf okunup
açılana kadar bekler. Yeni seçim önceki eki değiştirir. Dosya açılamazsa
veya desteklenmiyorsa Foundry’ye gönderilmez; kullanıcı yeniden seçebilir.

Yerel kontroller: `node --test test_kiosk.js` ve
`python -m unittest -q test_local_server test_demo_cache`. Bu kontroller model çağrısı yapmaz.
Tarayıcı regresyonları için `npm install`, ardından
`npx playwright install chromium webkit` ve `npm test` çalıştırın.
`npm run test:browser` klasik kiosk, Chat ve Cowork akışlarını masaüstü ve
dokunmatik mobil ekranlarda sınar. Tarayıcı testleri gerçek Foundry çağrısı
yapmaz: başarılı/hatalı model yanıtlarını kontrollü olarak taklit eder;
kameranın açılması, izin hataları, onay, indirme ve ortak anahtar kullanımı
ayrıca denetlenir. Gerçek cihaz kamerası ve gerçek Foundry bağlantısı için
cihazda Canlı mod denemesi ayrıca gereklidir.
Windows üzerindeki Playwright WebKit Web Audio, Canvas captureStream ve
MediaRecorder sunmaz. Bu ortamda Canlı video, ücretli model çağrılarından önce
görünür bir destek hatasıyla durur; Demo MP4’ünde gerçek oynatma ve indirme
sınanır. Gerçek Safari/iOS video üretimi ayrıca cihaz üzerinde doğrulanmalıdır.

## GitHub Pages

Yayın kaynağı **Settings → Pages → Deploy from a branch → `main` / `(root)`**.
`index.html` bu dala girince kiosk `https://mustafaasiroglu.github.io/mai-kiosk/`
adresinden açılır. Alternatif `kiosk.html` adresi, ekran ve QR bağlantılarını
koruyarak köke yönlendirir. Eski `yildiz-ai-kiosk.html` dosyası bu adla
değiştirilmiştir; eski dosya adresini kullanan bağlantıları güncelleyin.