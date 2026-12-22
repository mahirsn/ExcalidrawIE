# Yol haritası

Her aşama kendi başına yayınlanabilir ve geri alınabilir. Sıra bağımlılığa göredir: ana sayfa depolamaya, büyük PDF sayfa modeline, fizik aşama 5'teki ölçüme dayanır.

| # | Aşama | İçerik | Bitti sayılması için | Durum |
| --- | --- | --- | --- | --- |
| 0 | İnceleme ve plan | Bu belgeler, motor ölçümü |  | ✅ |
| 1 | MCP düzeltmeleri | Kilitlememe, frame, grup, ok bağlama, hizalama, çoğaltma, sıra, tek seferde toplu değişiklik | Sunucu testleri, ChatGPT'de deneme | sürüyor |
| 2 | Depolama | `DocumentStore`, göç, çökmeye dayanıklı kayıt, dosya temizliği, yedek al/geri yükle | Yarım kalan yazma, dolu kota ve göç testleri; eski çizim kaybolmuyor |  |
| 3 | Ana sayfa | Üç tür, klasörler, arama, favori, çöp, küçük resim, çoklu seçim, kaldığı yer | Telefon ve tablet ekranında uçtan uca test |  |
| 4 | Sayfa modeli ve PDF | Sayfa ekle/sil/çoğalt/sırala/döndür, orijinalden çizim, sanallaştırma, küçük resim paneli, metin arama ve seçme, yer imi | 300 ve 1000 sayfalık belge Tab S9'da ölçüldü |  |
| 5 | Fizik prototipi | Çizgi + daire = sarkaç; oynat, duraklat, sıfırla, kalemle çek bırak | PDF üstünde de çalışıyor; kare süresi ölçüldü |  |
| 6 | Fizik genişletme | Çift sarkaç, yay, eğik düzlem, çarpışma, Newton beşiği, iz ve vektörler, MCP araçları | Bilinen sonuçlarla karşılaştırma testleri |  |
| 7 | Kalem kalitesi | Gecikme ölçümü, kısmi silgi, hover, avuç reddi | Samsung Notes ile yan yana ölçüm |  |
| 8 | Davranışlar | Sürükle-yerleştir, aşamalar, düğmeler; MCP araçları | Güvenilmeyen belge kod çalıştıramıyor |  |
| 9 | MCP görüntü ve çoklu belge | Simülasyon görüntüsü, hata raporu, paylaşılan belge kapsamı | İzin verilmeyen belge görünmüyor |  |

Samsung Notes ölçümleri tablet bağlanınca, 4. ve 7. aşamaların kararlarından önce yapılır.

## Şimdilik yapılmayacaklar

Bulut senkronizasyonu, hesap, sesli not (yalnız yeri ayrılır), optik, devre ve kimya motorları.

## Bilinen kusurlar

- Android ekranı baştan kurunca PDF aktarımı yarım kalıyor (aşama 2 ve 4'te).
- MCP'de geri alma yok; ajanın yaptığı, insanın geri al tuşuna düşmüyor (araştırılacak).
