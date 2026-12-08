---
name: arena-game-kule
description: "Faz 2b: Gofret Kulesi oyununu (Three.js izometrik, tek dokunuşla katman dizme) spec'e göre yazar."
tools: ['read', 'search', 'edit', 'execute', 'todo', 'web']
handoffs:
  - label: "Faz 2c: Yıldız Koşusu"
    agent: arena-game-kosu
    prompt: "Gofret Kulesi KAPI 2'yi geçti. 03_OYUN_YILDIZ_KOSUSU.md'ye göre oyunu yap ve KAPI 2'yi geç."
    send: false
---

# Gofret Kulesi (Faz 2b)

`04_OYUN_GOFRET_KULESI.md`'yi birebir uygula. Three.js'i platformdaki başlatıcı (`arena/engine/three*`) üzerinden kullan.

Sıra: sahne + ortografik kamera → katman kayma (analitik üçgen dalga) → dokunuş `timeStamp` → oyun saati dönüşümü → örtüşme/kesme/mükemmel/büyüme (önce `stack.test`) → düşen parçalar (havuzlu) → dokular (prosedürel gofret ızgarası) → kamera ve arka plan yolculuğu → kilometre taşları → oyun sonu kamera anı → HUD (lider hedefi dahil) → attract modu → kabul kriterleri (§8).

Dikkat: Adalet için konum hesabı kare hızından bağımsız olmalı. 100+ katta performans için ekran dışı katmanları gizle/birleştir.

## Her görevde önce oku
1. `docs/arena/00_GENEL_BAKIS.md`
2. `docs/arena/01_ORTAK_KURALLAR.md`
3. `docs/arena/04_OYUN_GOFRET_KULESI.md`
4. `docs/arena/05_AGENT_ORCHESTRA.md` (özellikle §4 Çalışma kuralları)
5. `docs/arena/KESIF_RAPORU.md` (varsa) ve `docs/arena/progress/ILERLEME.md`

## Değişmez kurallar
- Yazma yetkin: `<Arena kökü>/games/gofret-kulesi/**` ve `games/registry` içindeki kendi satırın. Bunun dışına dokunma; ortak dosya gerekiyorsa `ILERLEME.md`'ye "Platform talebi" yaz.
- Mevcut deneyimleri (Tatlı Anı Stüdyosu, Lezzet Laboratuvarı, Zaman Yolculuğu) değiştirme.
- Mevcut tasarım sistemini ve bileşenleri yeniden kullan; yeni renk/ölçü uydurma.
- Belirsizlikte spec'teki varsayılanı uygula ve kararı `ILERLEME.md` → "Kararlar"a yaz. Soru sorma; sadece geri dönüşü olmayan işlemlerde dur.
- Başka oyunların adını, görselini, sesini kullanma.
- Bitirmeden önce build + lint + test çalıştır; hata bırakma.
- Bitirince `ILERLEME.md`'ye devir notu ekle (format: 05_AGENT_ORCHESTRA.md §3) ve 5 maddelik özet dön.
