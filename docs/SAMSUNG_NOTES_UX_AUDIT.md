# Samsung Notes UX denetimi

Amaç davranışı anlamak; kod veya görsel kopyalanmaz. Tablette ilk oturum 2026-12-22'de yapıldı; önce ADB ile, sonra gerçek S Pen ile.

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

Galaxy Tab S9 (SM-X710), Android 17, One UI 9, Samsung Notes 4.4.48.15, 2026-12-22. Belge: 300 sayfalık, 1,6 MB, metin ve çizgiden oluşan deneme PDF'i; Samsung Notes'un **PDF okuyucusunda** açıldı. Aynı PDF'in not içine eklenmiş hali denenmedi. Hareketler ADB ile üretildi; "kalem" yapay kalem girdisidir.

| Davranış | Gözlem |
| --- | --- |
| Açılış düzeni | Sayfa genişliğe tam sığmıyor, iki yanda gri boşluk var; sayfalar arasında dar boşluk; sağ altta "4/300" |
| Kaydırma | 800 piksel, 150 ms'lik aynı hareket üç kez: hareket başından durana kadar 1,23–1,25 s. Sayfaya yapışma görülmedi |
| Kaydırma akıcılığı | 700 karede 6 takılma (%0,86), 99. yüzdelik 9 ms |
| Bellek | Kaydırmadan sonra 789 MB PSS, 578 MB'ı grafik. Açılıştaki değer alınamadı |
| Sayfa sıralayıcı | Solda iki sütunlu panel, belge açık kalır; şimdiki sayfa çerçeveli; sayfa numarası yazılabilen bir alan; Select ve arama |
| Sayfa menüsü | Add page, Copy, Cut, Delete, Share, Save as. **Döndürme ve yer imi yok** |
| Görünüm | Vertical, Horizontal, 2-page horizontal |
| Yatay görünüm | Tek sayfa yüksekliğe sığar, bir kaydırma bir sayfa çevirir |
| Okuma ve düzenleme | PDF okuma modunda açılır, Edit ile araç çubuğu gelir; Save elle, çıkarken Cancel / Discard / Save sorulur |
| Araç çubuğu | Altta: kaydırma, kalem, vurgulayıcı, silgi, seçim, 5 renk, 3 kalınlık, geri al, şekil düzeltme, yinele, stil, yazı alanı, tuval kilidi, bant |
| Parmak ve kalem | Kalem seçiliyken parmak kaydırır, kalem yazar |
| Sayfa kenarı | Kalem sonraki sayfaya kadar inse de mürekkep sayfanın kenarında kesilir, öbür sayfada devam etmez |
| Çift dokunma | Kalem seçiliyken bir şey yapmadı. ADB'nin iki dokunuşu çift sayılmamış olabilir |

### Gerçek S Pen ile, boş notta

Hareketleri kullanıcı yaptı; ekran videosu ve kalem sensörü kaydedildi. Tek oturum, tek kişi.

| Davranış | Gözlem |
| --- | --- |
| Kalem verisi | Konum aralığının ortancası 2,07 ms (yaklaşık 480 Hz); basınç 0–4095 aralığında en çok 2818 |
| Avuç | El ekrandayken yazıldı; avuç iz bırakmadı, sayfayı kaydırmadı |
| Hover | Kalem yaklaşınca ucun yerinde küçük nokta |
| Düğmeyle silme | Silgi yarı saydam gri bir daire olarak görünür; bitince kaleme kendisi döner. Çizgi mi alan mı sildiği bu kayıttan ayırt edilemedi |
| Şekle dönüşme | Dairede son hareketten yaklaşık 0,45 s sonra, kalem ekrandayken. Dikdörtgen ve üçgen de düzeldi. Süre tek dairede ölçüldü |
| Sayfa kenarı | Taşan çizgi kenarda kesilir, kalem sayfaya dönünce aynı çizgi sürer |
| Yakınlaştırma | Sağ üstte yüzde ve sığdır düğmesi çıkar. En düşük %92, en yüksek %329 görüldü; sonunda %100'de durdu. Kesin sınırlar ölçülmedi |

### Bizim için sonuçlar

- Şekil için bekleme süremiz 500 ms (`shapes/index.ts`), Samsung'unkine yakın; değişmesi gerekmez.
- Yakınlaştırırken yüzde ve sığdır düğmesi gösterilecek.
- Silerken silginin boyu görünmeli.
- Panel solda, belgeyi kapatmadan; sayfa numarası yazılabilir.
- Döndürme ve yer imi Samsung'un okuyucusunda yok, bizde olacak.
- Otomatik kaydımız kalır; Samsung'un "kaydet / at" sorusu alınmaz.
- Çizginin sayfa kenarında kesilmesi karar ister: sonsuz tuvalde kenardan taşan çizgi bir özelliktir.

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

## Yalnızca kullanıcı bildirimi

Samsung forumlarında yazılanlar. Cihaza ve sürüme göre değişebilir; tablette bakılmadan karara dayanak olmaz.

| Bildirilen davranış | Kaynak |
| --- | --- |
| PDF'e sayfa eklemek için not stili "ayrı sayfalar" olmalı; ekleme sayfa sıralayıcıdan yapılıyor | [3] |
| Yatay düzende sayfayı sola çekip bırakınca yeni sayfa ekleniyor | [4] |
| Sayfa sıralayıcıda döndürme isteniyor; yani o sürümde yokmuş | [5] |
| Bazı PDF'lerde uzun takılma ve "yanıt vermiyor" uyarısı | [6] |

[3]: https://r1.community.samsung.com/t5/support/samsung-notes/td-p/25479349
[4]: https://us.community.samsung.com/t5/Samsung-Apps-and-Services/Feature-request-ability-to-turn-pages-in-Samsung-notes-like-a/td-p/2574707
[5]: https://r2.community.samsung.com/t5/Galaxy-Store-Apps-more/Feature-Suggestions-for-Improving-Samsung-Notes-App/m-p/20990420
[6]: https://us.community.samsung.com/t5/Tablets/Some-PDF-files-does-not-show-original-texts-in-Samsung-Notes/td-p/3488883

## İncelenmemiş, tablette ölçülecek

| # | Ne | Nasıl |
| --- | --- | --- |
| 1 | Ana sayfa düzeni; not içine eklenen PDF | Ekran görüntüsü, `uiautomator dump`; kullanıcının notları göründüğü için izinle |
| 2 | Belgenin başında ve sonunda esneme | `input swipe`, ekran kaydı |
| 3 | Yakınlaştırmanın kesin sınırları ve keskinleşme süresi | İnsan yapar, ekran kaydı |
| 4 | Sayfa kenarını geçen çizgi, iki sayfa yan yanayken | İnsan yapar, ekran görüntüsü |
| 6 | Silgi çizgi mi alan mı siliyor | İnsan yapar, kayıt |
| 7 | 1000 sayfalık ve taranmış PDF: açılış ve bellek | `dumpsys meminfo`, `dumpsys gfxinfo` |
| 8 | Kalem gecikmesi | Yavaş çekim kamera; ADB ile ölçülemez |
| 9 | Dönüşen şekli sonradan düzenleme | İnsan yapar, ekran kaydı |
