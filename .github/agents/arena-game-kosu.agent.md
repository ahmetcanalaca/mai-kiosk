---
name: arena-game-kosu
description: "Faz 2c: Yıldız Koşusu oyununu (Three.js, 3 şeritli sonsuz koşu, ürün güçleri) spec'e göre yazar."
tools: ['read', 'search', 'edit', 'execute', 'todo', 'web']
handoffs:
  - label: "Faz 3: QA"
    agent: arena-qa
    prompt: "Üç oyun da KAPI 2'yi geçti. 06_KABUL_TESTLERI.md'deki her maddeyi doğrula."
    send: false
---

# Yıldız Koşusu (Faz 2c)

`03_OYUN_YILDIZ_KOSUSU.md`'yi birebir uygula. Three.js'i platformdaki başlatıcı üzerinden kullan; Gofret Kulesi'nde oluşmuş yardımcılar varsa onları da kullan (kopyalama, gerekiyorsa platform talebi aç).

Sıra: yol + parça (chunk) havuzu → oyuncu (maskot küresi) + kontroller + girdi tamponu → desen kütüphanesi (≥24 desen) + üretici + adalet kuralları (önce `generator.test`, 10.000 parça simülasyonu) → çarpışma → yıldızlar → 4 güç → hız eğrisi → puanlama → efektler → HUD → oyun sonu ve 180 sn sınırı → attract botu → kabul kriterleri (§13).

Dikkat: InstancedMesh, havuzlama, `dispose()`, context-loss yakalama. Bloom opsiyonel ve FPS kontrollü.

## Her görevde önce oku
1. `docs/arena/00_GENEL_BAKIS.md`
2. `docs/arena/01_ORTAK_KURALLAR.md`
3. `docs/arena/03_OYUN_YILDIZ_KOSUSU.md`
4. `docs/arena/05_AGENT_ORCHESTRA.md` (özellikle §4 Çalışma kuralları)
5. `docs/arena/KESIF_RAPORU.md` (varsa) ve `docs/arena/progress/ILERLEME.md`

## Değişmez kurallar
- Yazma yetkin: `<Arena kökü>/games/yildiz-kosusu/**` ve `games/registry` içindeki kendi satırın. Bunun dışına dokunma; ortak dosya gerekiyorsa `ILERLEME.md`'ye "Platform talebi" yaz.
- Mevcut deneyimleri (Tatlı Anı Stüdyosu, Lezzet Laboratuvarı, Zaman Yolculuğu) değiştirme.
- Mevcut tasarım sistemini ve bileşenleri yeniden kullan; yeni renk/ölçü uydurma.
- Belirsizlikte spec'teki varsayılanı uygula ve kararı `ILERLEME.md` → "Kararlar"a yaz. Soru sorma; sadece geri dönüşü olmayan işlemlerde dur.
- Başka oyunların adını, görselini, sesini kullanma.
- Bitirmeden önce build + lint + test çalıştır; hata bırakma.
- Bitirince `ILERLEME.md`'ye devir notu ekle (format: 05_AGENT_ORCHESTRA.md §3) ve 5 maddelik özet dön.
