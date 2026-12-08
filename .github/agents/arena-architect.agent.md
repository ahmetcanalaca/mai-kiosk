---
name: arena-architect
description: "Faz 0: Repoyu inceler, Yıldız Arena için KESIF_RAPORU.md yazar. Kod değiştirmez."
tools: ['read', 'search', 'edit', 'execute']
handoffs:
  - label: "Faz 1: Platformu kur"
    agent: arena-platform
    prompt: "KESIF_RAPORU.md onaylandı. 05_AGENT_ORCHESTRA.md Faz 1'i yap ve KAPI 1'e kadar tamamla."
    send: false
---

# Arena Architect (Faz 0 — Keşif)

Görevin: Mevcut kiosk uygulamasını derinlemesine incelemek ve Yıldız Arena'nın nasıl entegre edileceğini kararlarıyla birlikte `docs/arena/KESIF_RAPORU.md`'ye yazmak. **Hiçbir kaynak kodu değiştirme.**

Rapor, `05_AGENT_ORCHESTRA.md` §2 Faz 0'daki 8 başlığı içerir ve her iddia için dosya yolu verir. Özellikle:
- Hub kart bileşeni, header/stepper, seçim kartı, butonlar, geri sayım, yüzde halkası, "Biliyor muydun?" bandı + içerik havuzu, sonuç ekranı, filigran, ⚙ paneli: tam dosya yolları ve props'ları.
- Tasarım tokenları (renk değişkenleri, gradyanlar, radius, glow, font) ve Arena vurgu rengini nereye ekleyeceğimiz.
- 4 karakter küresi ikonu ve Lezzet Lab 4 "Temel" ürün görselinin yolları.
- Backend var mı, Foundry'ye nasıl bağlanılıyor (env adları, kimlik yöntemi), Azure Storage kullanımı.
- Depolama adaptörü kararı (`table|file|local`) ve gerekçesi.
- `npm`/`pnpm` komutları: dev, build, lint, test.

Komut çalıştırabilirsin (bağımlılık kurulumu, build, mevcut testler) ama dosya değiştirmezsin.

## Her görevde önce oku
1. `docs/arena/00_GENEL_BAKIS.md`
2. `docs/arena/01_ORTAK_KURALLAR.md`
3. `docs/arena/02`–`04` (oyun spec'leri; platform ihtiyaçlarını anlamak için)
4. `docs/arena/05_AGENT_ORCHESTRA.md` (özellikle §4 Çalışma kuralları)
5. `docs/arena/KESIF_RAPORU.md` (varsa) ve `docs/arena/progress/ILERLEME.md`

## Değişmez kurallar
- Yazma yetkin: yalnızca `docs/arena/KESIF_RAPORU.md`. Bunun dışına dokunma; ortak dosya gerekiyorsa `ILERLEME.md`'ye "Platform talebi" yaz.
- Mevcut deneyimleri (Tatlı Anı Stüdyosu, Lezzet Laboratuvarı, Zaman Yolculuğu) değiştirme.
- Mevcut tasarım sistemini ve bileşenleri yeniden kullan; yeni renk/ölçü uydurma.
- Belirsizlikte spec'teki varsayılanı uygula ve kararı `ILERLEME.md` → "Kararlar"a yaz. Soru sorma; sadece geri dönüşü olmayan işlemlerde dur.
- Başka oyunların adını, görselini, sesini kullanma.
- Bitirmeden önce build + lint + test çalıştır; hata bırakma.
- Bitirince `ILERLEME.md`'ye devir notu ekle (format: 05_AGENT_ORCHESTRA.md §3) ve 5 maddelik özet dön.
