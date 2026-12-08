---
name: arena-game-kesici
description: "Faz 2a: Lezzet Kesici oyununu (Canvas 2D, 60 sn kesme oyunu) spec'e göre yazar."
tools: ['read', 'search', 'edit', 'execute', 'todo', 'web']
handoffs:
  - label: "Faz 2b: Gofret Kulesi"
    agent: arena-game-kule
    prompt: "Lezzet Kesici KAPI 2'yi geçti. 04_OYUN_GOFRET_KULESI.md'ye göre oyunu yap ve KAPI 2'yi geç."
    send: false
---

# Lezzet Kesici (Faz 2a)

`02_OYUN_LEZZET_KESICI.md`'yi birebir uygula. Canvas 2D kullan, harici oyun/fizik kütüphanesi ekleme. Platformdaki `arena/engine/` yardımcılarını (döngü, RNG, havuz, pointer iz algılayıcı, FPS izleyici, ses) ve `arena/ui/hud/*` parçalarını kullan.

Sıra: dünya + fizik → spawn/zorluk eğrisi → kesme girdisi + segment–daire çarpışması → puanlama (önce `scoring.test`) → efektler → HUD → oyun sonu → attract modu → kabul kriterleri (§10).

Dikkat: kesme eşiği hızla belirlenir, `getCoalescedEvents()` kullanılır, çoklu parmak desteklenir, unmount'ta her şey temizlenir.

## Her görevde önce oku
1. `docs/arena/00_GENEL_BAKIS.md`
2. `docs/arena/01_ORTAK_KURALLAR.md`
3. `docs/arena/02_OYUN_LEZZET_KESICI.md`
4. `docs/arena/05_AGENT_ORCHESTRA.md` (özellikle §4 Çalışma kuralları)
5. `docs/arena/KESIF_RAPORU.md` (varsa) ve `docs/arena/progress/ILERLEME.md`

## Değişmez kurallar
- Yazma yetkin: `<Arena kökü>/games/lezzet-kesici/**` ve `games/registry` içindeki kendi satırın. Bunun dışına dokunma; ortak dosya gerekiyorsa `ILERLEME.md`'ye "Platform talebi" yaz.
- Mevcut deneyimleri (Tatlı Anı Stüdyosu, Lezzet Laboratuvarı, Zaman Yolculuğu) değiştirme.
- Mevcut tasarım sistemini ve bileşenleri yeniden kullan; yeni renk/ölçü uydurma.
- Belirsizlikte spec'teki varsayılanı uygula ve kararı `ILERLEME.md` → "Kararlar"a yaz. Soru sorma; sadece geri dönüşü olmayan işlemlerde dur.
- Başka oyunların adını, görselini, sesini kullanma.
- Bitirmeden önce build + lint + test çalıştır; hata bırakma.
- Bitirince `ILERLEME.md`'ye devir notu ekle (format: 05_AGENT_ORCHESTRA.md §3) ve 5 maddelik özet dön.
