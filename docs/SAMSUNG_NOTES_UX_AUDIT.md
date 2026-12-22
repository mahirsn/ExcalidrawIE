# Samsung Notes UX denetimi

Amaç davranışı anlamak; kod veya görsel kopyalanmaz. Tablette henüz **hiçbir ölçüm yapılmadı**.

- **Doğrulanmış:** tablette görüldü ve ölçüldü.
- **Kısmen doğrulanmış:** Samsung'un kendi sayfasında yazıyor, cihazda bakılmadı. Eski sürümü anlatıyor olabilir.
- **İncelenmemiş:** bilmiyoruz; karar buna dayandırılmaz.

## Çalışma yöntemi

Geliştirme telefonda kalır, tablet kablosuz ADB ile bağlanır.

| Yöntem | Artısı | Eksisi |
| --- | --- | --- |
| **Telefon + kablosuz ADB** | Oturum, anahtarlar ve sunucu erişimi yerinde. Ekran görüntüsü, kayıt, arayüz ağacı ve kare süreleri tabletten alınır | Aynı ağ gerekir (telefonun hotspot'u yeter), bir kez eşleştirme |
| Oturumu tablete taşımak | Tek cihaz | Ortam, anahtarlar ve bağlam yeniden kurulur; Claude ile Samsung Notes aynı ekranı ve belleği paylaşır, ölçümü bozar |

ADB gerçek kalem basıncını ve elin hissini üretemez. Kalemle yapılacak hareketleri bir insan yapar, ADB kaydeder.

## Doğrulanmış

Henüz yok.

## Kısmen doğrulanmış

| Davranış                                                      | Kaynak  |
| ------------------------------------------------------------- | ------- |
| Sayfa stili iki tür: ayrı sayfalar ve sonsuz kaydırmalı sayfa | [1] [2] |
| Kaydırma yönü seçilebiliyor                                   | [1]     |
| Klasör ve alt klasör                                          | [1]     |
| PDF üstüne yazılır, PDF'nin metni değiştirilemez              | [1]     |
| Sayfa sıralama: menü → Sort pages, uzun bas ve sürükle        | [2]     |
| Şablonlar: geniş ve dar çizgi, kareli, yapılacaklar listesi   | [2]     |
| Silgi iki tür: çizgi çizgi ve alan                            | [2]     |
| Kalem düğmesi basılıyken geçici silgi                         | [2]     |
| Kalem ayarı yıldızla favorilere eklenir                       | [2]     |
| Yıldızlı notlar listenin üstünde tutulabilir                  | [2]     |
| Dışa aktarma: PDF, Word, PowerPoint, resim, metin             | [1] [2] |

[1]: https://www.samsung.com/us/support/answer/ANS10001384/
[2]: https://insights.samsung.com/2025/03/27/10-tips-for-increased-productivity-with-samsung-notes/

## İncelenmemiş, tablette ölçülecek

| # | Ne | Nasıl |
| --- | --- | --- |
| 1 | Araç çubuğu, sayfa paneli ve ana sayfa düzeni | Ekran görüntüsü, `uiautomator dump` |
| 2 | Kaydırma: süzülme süresi, sayfaya yapışma, kenarda esneme | `input swipe` ile aynı hareket, ekran kaydı |
| 3 | Yakınlaştırma sınırları, bırakınca davranış, keskinleşme süresi | İnsan yapar, ekran kaydı |
| 4 | Sayfa kenarını geçen çizgi | İnsan yapar, ekran görüntüsü |
| 5 | Parmak kaydırırken kalemin yazması, avuç reddi | İnsan yapar, `getevent` + kayıt |
| 6 | Hover imleci, düğme, silgi geçişi | İnsan yapar, kayıt |
| 7 | 300+ sayfalık PDF açılışı ve bellek | `dumpsys meminfo`, `dumpsys gfxinfo` |
| 8 | Kalem gecikmesi | Yavaş çekim kamera; ADB ile ölçülemez |
| 9 | Şekle dönüştürme bekleme süresi ve düzenleme | İnsan yapar, ekran kaydı |
