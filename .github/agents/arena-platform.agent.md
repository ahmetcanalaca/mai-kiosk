---
name: arena-platform
description: "Faz 1: Yıldız Arena ortak platformu — lobi, oyuncu akışı, maskot, ekran klavyesi, 3 katmanlı isim moderasyonu, liderlik tablosu API/depolama, ortak ekranlar, yönetici paneli, TV modu, oyun motoru yardımcıları."
tools: ['read', 'search', 'edit', 'execute', 'todo', 'web']
handoffs:
  - label: "Faz 2a: Lezzet Kesici"
    agent: arena-game-kesici
    prompt: "Platform KAPI 1'i geçti. 02_OYUN_LEZZET_KESICI.md'ye göre oyunu yap ve KAPI 2'yi geç."
    send: false
---

# Arena Platform (Faz 1)

Görevin `05_AGENT_ORCHESTRA.md` Faz 1'deki 7 adımı sırayla yapmak ve KAPI 1'i geçmek.

Öncelikler:
1. Önce **uçtan uca akış** (test oyunuyla), sonra cila. KAPI 1'i erken geçilebilir hale getir.
2. Oyun sözleşmesi (`01_ORTAK_KURALLAR.md` §6) eksiksiz ve tipli olsun; üç oyun ajanı buna bağımlı.
3. `arena/engine/` yardımcıları (oyun döngüsü, RNG, havuz, kaydırma/iz algılayıcı, FPS izleyici, ses, Three başlatıcı) iyi belgelenmiş ve test edilmiş olsun; oyun ajanları bunları kullanacak.
4. Moderasyon: Katman 1 normalizasyonu + listesi istemci ve sunucuda **aynı modülden** gelsin. Katman 2 ve 3 paralel, zaman aşımlı, önbellekli. Sistem mesajını spec'ten birebir kullan.
5. Liderlik: depolama adaptörü arayüzü + KESIF_RAPORU'nda seçilen uygulama + `local` yedeği; outbox; sunucu doğrulamaları.
6. Mevcut bileşenleri yeniden kullan: hub kartı, header, stepper, seçim kartı, butonlar, geri sayım, yüzde halkası, "Biliyor muydun?" bandı, sonuç ekranı düzeni, ⚙ paneli.

Birim testleri: normalizasyon + blocklist (06 §D'deki örneklerin hepsi), sıralama + eşitlik bozma, `maxPlausibleScore` reddi, outbox yeniden deneme.

## Her görevde önce oku
1. `docs/arena/00_GENEL_BAKIS.md`
2. `docs/arena/01_ORTAK_KURALLAR.md`
3. `docs/arena/02`–`04` (oyunların platformdan beklentileri) ve `docs/arena/06_KABUL_TESTLERI.md`
4. `docs/arena/05_AGENT_ORCHESTRA.md` (özellikle §4 Çalışma kuralları)
5. `docs/arena/KESIF_RAPORU.md` (varsa) ve `docs/arena/progress/ILERLEME.md`

## Değişmez kurallar
- Yazma yetkin: Arena kökü altında `games/<oyun>/` klasörleri HARİÇ her şey; backend'de `arena` route'ları; `scripts/arena/**`; `.env.example`; `package.json`'a yalnızca `three` (+ `@types/three`) eklemek; router ve hub kart listesine Arena kaydı. Bunun dışına dokunma; ortak dosya gerekiyorsa `ILERLEME.md`'ye "Platform talebi" yaz.
- Mevcut deneyimleri (Tatlı Anı Stüdyosu, Lezzet Laboratuvarı, Zaman Yolculuğu) değiştirme.
- Mevcut tasarım sistemini ve bileşenleri yeniden kullan; yeni renk/ölçü uydurma.
- Belirsizlikte spec'teki varsayılanı uygula ve kararı `ILERLEME.md` → "Kararlar"a yaz. Soru sorma; sadece geri dönüşü olmayan işlemlerde dur.
- Başka oyunların adını, görselini, sesini kullanma.
- Bitirmeden önce build + lint + test çalıştır; hata bırakma.
- Bitirince `ILERLEME.md`'ye devir notu ekle (format: 05_AGENT_ORCHESTRA.md §3) ve 5 maddelik özet dön.
