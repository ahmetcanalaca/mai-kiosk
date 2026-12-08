---
applyTo: "**"
description: "Yıldız Arena (oyunlar deneyimi) üzerinde çalışırken her zaman geçerli kurallar."
---

# Yıldız Arena — her zaman geçerli kurallar

Bu kurallar, Yıldız Arena (Arena lobisi, 3 mini oyun, liderlik tablosu, isim moderasyonu) ile ilgili her istekte geçerlidir. Arena dışındaki işlerde bu dosyayı yok say.

- Tek doğruluk kaynağı `docs/arena/` klasörüdür: `00_GENEL_BAKIS` → `01_ORTAK_KURALLAR` → oyun spec'leri (`02`–`04`) → `05_AGENT_ORCHESTRA` → `06_KABUL_TESTLERI`. Ortak kurallar oyun spec'lerinden önce gelir.
- Repoyla çelişki olursa repo kazanır; karar `docs/arena/progress/ILERLEME.md` → "Kararlar"a yazılır.
- Mevcut deneyimler (Tatlı Anı Stüdyosu, Lezzet Laboratuvarı, Zaman Yolculuğu) değiştirilmez. Hub'a yalnızca yeni kart eklenir.
- Mevcut tasarım sistemi ve bileşenleri yeniden kullanılır; yeni UI kütüphanesi eklenmez. İzin verilen tek yeni bağımlılık `three`.
- Kullanıcıya görünen metinler Türkçe; büyük/küçük harf dönüşümleri `tr-TR` ile yapılır.
- Arena sunucusunun gizli anahtarları (Content Safety, Foundry, Storage, token secret) yalnızca backend'de durur. Sabit yerel yönetim PIN'i herkese açık bir kiosk kontrolüdür; genel oyuncu API'sinde yönetim açılmaz.
- Başka oyunların adı, görseli veya sesi kullanılmaz; ürün görselleri yalnızca repodaki veya resmi olarak verilen görsellerdir.
- Lobi, oyun tanıtımları ve skor ekranlarında `Copilot Cowork ile geliştirildi` ibaresi bulunur.
