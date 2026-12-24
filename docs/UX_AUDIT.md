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

## İkinci turun bulguları (v0.49.0)

| # | Bulgu | Önem | Durum |
| --- | --- | --- | --- |
| 1 | Telefonda laboratuvar yazıları okunmuyor | büyük | Değiştirildi: "Büyüt" çizimi üstte, kontrolleri altta 16 px yazıyla gösterir; belge değişmez |
| 2 | Sayfa panelinde ▲ 1 ▼ gezinme sanılıyor, yer imi iki yerde | büyük | Değiştirildi: taşıma tek düğmenin arkasında, yer imi yalnızca sayfanın köşesinde |
| 3 | Davranış paneli sıkışık, sözcükleri belirsiz | büyük | Değiştirildi: uzun seçenekler açılır liste, sekmeler "Etkileşim" ve "Animasyon" |
| 4 | Menüde Excalidraw'ın bağlantıları ve İngilizce satırları | büyük | Bırakıldı: Excalidraw'ın kendi menüsü ve çevirileri |
| 5 | Eğik düzlemde 17 kontrol birden | büyük | Bırakıldı: hepsi örneğin istenen içeriği |
| 6 | "Kontrol ekle" listesi yalnızca yazı | küçük | Değiştirildi: her kontrolün küçük resmi var |
| 7 | Telefonda "Çöp kutusu" kesik | küçük | Değiştirildi: sekmeler daha dar |
| 8 | Grafik başlığı çerçeveye yapışık, alttaki düğmeler çerçeveyi örtüyor | küçük | Değiştirildi: büyük kutunun köşesi küçüğünkiyle aynı; örnek, küçülmeyecekse alttaki düğmelerin arasına yerleşir |
| 9 | Karşılama yazıları ve fare ipuçları dokunmatikte de var | küçük | Fare ve tuş ipuçları dokunmatikte yok. Karşılama yazısı bırakıldı: notun nereye kaydedildiğini söyler |
| 10 | İngilizce arayüzde örneklerin yazıları Türkçe (tablette görüldü) | küçük | Değiştirildi: örnek, arayüzün dilinde eklenir |

"Değiştirildi" denenler henüz bağımsız olarak yeniden puanlanmadı.

## Üçüncü turun bulguları (v0.51.1)

| # | Bulgu | Önem | Durum |
| --- | --- | --- | --- |
| 1 | Telefonda laboratuvar ilk açılışta okunmuyor, "Büyüt" gerekiyor | büyük | Değiştirildi: yazıları okunmayacak kadar küçükse oynatınca büyük görünüm kendiliğinden açılır; elle küçültülünce küçük kalır |
| 2 | Sayfa panelinde yinelenen yer imi ve gezinme; telefonda alttaki düğmeleri örtüyor | büyük | Değiştirildi: yer imi süzgeci yalnızca yer imi varsa görünür, sayfa numarasının yanındaki yer imi kalktı, telefonda alttaki düğmeler panel açıkken gizli. Tablette kaldılar: paneli açıp kapatan da onlar |
| 3 | Menülerde Excalidraw'ın bağlantıları ve İngilizce satırları | büyük | Bırakıldı: Excalidraw'ın kendi menüsü ve çevirileri |
| 4 | Etkileşim ve menteşe panelleri sıkışık, simgesiz | büyük | Kısmen: yalnızca üstündeki satır için var olan satırlar içerlek ve çizgili. Simge eklenmedi |
| 5 | Eğik düzlemde 17 kontrol | büyük | Bırakıldı: hepsi örneğin istenen içeriği |
| 6 | Aynı simge birden çok anlamda, kalem şeridi yazısız | küçük | Açık |

Bu düzeltmeler bağımsız olarak puanlanmadı.
