# Yol haritası

Her aşama kendi başına yayınlanabilir ve geri alınabilir. Sıra bağımlılığa göredir: ana sayfa depolamaya, büyük PDF sayfa modeline, fizik aşama 5'teki ölçüme dayanır.

| # | Aşama | İçerik | Bitti sayılması için | Durum |
| --- | --- | --- | --- | --- |
| 0 | İnceleme ve plan | Bu belgeler, motor ölçümü |  | ✅ |
| 1 | MCP düzeltmeleri | Kilitlememe, frame, grup, ok bağlama, hizalama, çoğaltma, sıra, tek seferde toplu değişiklik | Sunucu testleri, ChatGPT'de deneme | ✅ yeni araçlar ChatGPT'de denenmedi |
| 2 | Depolama | `DocumentStore`, göç, çökmeye dayanıklı kayıt, dosya temizliği, yedek al/geri yükle | Yarım kalan yazma, dolu kota ve göç testleri; eski çizim kaybolmuyor | ✅ gerçek tablette denenmedi |
| 3 | Ana sayfa | Üç tür, klasörler, arama, favori, çöp, küçük resim, çoklu seçim, kaldığı yer | Telefon ve tablet ekranında uçtan uca test | ✅ gerçek tablette denenmedi |
| 4 | Sayfa modeli ve PDF | Sayfa ekle/sil/çoğalt/sırala/döndür, orijinalden çizim, sanallaştırma, küçük resim paneli, metin arama ve seçme, yer imi | 300 ve 1000 sayfalık belge Tab S9'da ölçüldü | Özellikler tamam; 300 ve 1000 sayfa Tab S9'da ölçülecek |
| 5 | Fizik prototipi | Çizgi + daire = sarkaç; oynat, duraklat, sıfırla, kalemle çek bırak | PDF üstünde de çalışıyor; kare süresi ölçüldü | Var, PDF üstünde de; kare 17 ms (GitHub'ın bilgisayarı, tablette ölçülmedi) |
| 6 | Fizik genişletme | Çift sarkaç, yay, eğik düzlem, çarpışma, Newton beşiği, iz ve vektörler, MCP araçları | Bilinen sonuçlarla karşılaştırma testleri | Çift sarkaç, yay, eğik düzlem, çarpışma, Newton beşiği, iz, hız okları, nesne kuralları, yerçekimi ve MCP'den kural yazma var; MCP kısmı sunucuya kurulmadı |
| 7 | Kalem kalitesi | Gecikme ölçümü, kısmi silgi, hover, avuç reddi | Samsung Notes ile yan yana ölçüm |  |
| 8 | Davranışlar | Sürükle-yerleştir, aşamalar, düğmeler; MCP araçları | Güvenilmeyen belge kod çalıştıramıyor | Sürükle-yerleştir, düğmeler, aşamalar var, MCP'den de yazılıyor; MCP kısmı sunucuya kurulmadı |
| 9 | MCP görüntü ve çoklu belge | Simülasyon görüntüsü, hata raporu, paylaşılan belge kapsamı | İzin verilmeyen belge görünmüyor |  |

Samsung Notes'un ilk ölçümleri yapıldı (`SAMSUNG_NOTES_UX_AUDIT.md`); kalanlar orada yazılı.

## Şimdilik yapılmayacaklar

Bulut senkronizasyonu, hesap, optik, devre ve kimya motorları.

## Bilinen kusurlar

- Android ekranı baştan kurunca süren PDF aktarımı kesiliyor. PDF belgesi yeniden açılınca aktarım baştan başlar; menüden eklenen PDF'i yeniden seçmek gerekir (aşama 4'te).
- Ajan kendi yaptığını geri alabiliyor, ama ajanın yaptığı insanın geri al tuşuna düşmüyor (araştırılacak).
