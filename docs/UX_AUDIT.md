# Arayüz denetimi

Dayanak: v0.47.0'ın gerçek tarayıcıda çekilmiş 147 ekran görüntüsü (`e2e/gallery.mjs`; tablet, telefon, geniş ekran, koyu tema). Görüntüler depoda tutulmaz, Actions'taki `gallery` paketinden iner.

| # | Bulgu | Önem | Durum |
| --- | --- | --- | --- |
| 1 | Düzenlerken ortada duran "Yerçekimi" çubuğu ölçümleri örtüyor | büyük | Düzeltildi: sahne ayarlarında; yerçekimi kontrolü olan sahnede hiç yok |
| 2 | Kontrol paneli büyük, komşularını örtüyor; Excalidraw'ın özellik şeridi de açık | büyük | Düzeltildi: şeridin yerinde tek dar panel, az gerekenler "Daha fazla" altında |
| 3 | Oynat ve Başa dön hem çubukta hem çizimde | büyük | Düzeltildi: örnekten çıkarıldı. Kullanıcı isterse kendi düğmesini ekleyebilir |
| 4 | Menüde sosyal bağlantılar ve çevrilmemiş satırlar | büyük | Bırakıldı: Excalidraw'ın kendi menüsü ve çevirileri; değiştirmek güncellemeleri bozar |
| 5 | Telefonda açık menü kalemleri örtüyor | büyük | Test hatası: menü sayfa yenilenince açık kalıyordu; test düzeltildi |
| 6 | Düzenleme çubuğunda ana eylem belli değil, ipucu altında kesiliyor | büyük | Düzeltildi: Kaydet dolgulu ve sonda, ipucu gizli |
| 7 | "Kontrol ekle" listesi yalnızca yazı | büyük | Açık |
| 8 | Telefonda laboratuvar yazıları 4-5 px | büyük | Açık: tam ekran ya da tek sütun gerekir |
| 9 | Sayfa düğmeleri 28×32, pencere sekmeleri 24 px yüksek | küçük | Düzeltildi: 36 px. Sayfa listesindeki sıra düğmesi açık |
| 10 | Grafik başlığı çerçeveye yapışık; sol alttaki düğmeler çerçevenin altını örtüyor | küçük | Açık |
