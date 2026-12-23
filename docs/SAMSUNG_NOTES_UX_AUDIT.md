# Samsung Notes UX denetimi

Amaç davranışı anlamak; kod veya görsel kopyalanmaz. Tablette ilk oturum 2026-12-22'de yapıldı; önce ADB ile, sonra gerçek S Pen ile. 2026-12-23'te araç ayarları ekrandan, özellik listesi ve eşikler uygulama paketinden okundu.

- **Doğrulanmış:** tablette görüldü ve ölçüldü.
- **Paketten okunan:** uygulamanın metinlerinde, ayarlarında veya sınıflarında var. Ekranda nasıl çalıştığı görülmedi.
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
| Sayfa menüsü | Add page, Copy, Cut, Delete, Share, Save as. **Döndürme yok.** Yer imi bu menüde yok, ama pakette sayfa küçük resminin köşesinde bir yer imi alanı var |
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
- Yakınlaştırma yüzdesi için ayrı gösterge yok: Excalidraw'ın kendi sayacı kullanılır. Sığdırma sayfa panelindedir.
- Silerken silginin boyu görünmeli.
- Panel belgeyi kapatmadan açılır, sayfa numarası yazılabilir. Bizde sağda, çünkü solda kalem ayarları var.
- Döndürme Samsung'un okuyucusunda yok, bizde var.
- Otomatik kaydımız kalır; Samsung'un "kaydet / at" sorusu alınmaz.
- Çizgi sayfa kenarında kesilir (kullanıcının kararı); sonsuz tuvalde sınır yoktur.

## Araç ayarları, tablette görülen

| Araç | Ayarlar |
| --- | --- |
| Kalem | Dolma, kaligrafi, tükenmez, kurşun, kaligrafi fırçası; boy sürgüsü; sabit veya değişken kalınlık; kesik ve noktalı çizgi; düz çizgi; favoriler; renk paletleri |
| Vurgulayıcı | Vurgulayıcı ve keçeli kalem; boy; opaklık (%57 seçiliydi); düz çizgi; kalınlığı metne göre ayarlama |
| Silgi | Çizgi veya alan; yalnız vurgulayıcı; yalnız bant; tüm el yazısını sil |
| Araç çubuğu | Metin, kalem, vurgulayıcı, silgi, seçim, Note assist, 5 renk, 3 kalınlık, geri al, şekil düzeltme, yinele, stil değiştirme, kolay yazma alanı, tuval kilidi, bant, çubuğu düzenleme |

## Paketten okunan

Sürüm 4.4.48.15. El yazısı motoru, silme ve avuç algılama makine kodundadır. Oradan yalnız savrulma okundu.

| Konu | Bulgu |
| --- | --- |
| Süreler | Kısa basma 300 ms, basılı tutma 500 ms, uzun basılı tutma 1000 ms, art arda dokunma aralığı 300 ms |
| Savrulma | Android listelerinin eğrisi. Koddaki bir frenleme sabiti (3113,4) ölçümle uyuşmuyor: 5333 piksel/s için 0,69 s verir. Ekran yoğunluğuna göre hesaplanan standart sabit 1,09 s verir ve tablette ölçülen süreye uyar; bizde o kullanılır |
| Sayfa ekleme | Yazmak sayfa eklemez. Sonda çekip bırakınca, "+" ile veya yazılan metin taşınca eklenir |
| Kaydırma çubuğu | 24 dp geniş, en az 50 dp ve yolun onda biri uzun; kaydırınca gelir, 2,5 s kalır, 0,33 s'de söner. Çekerken yanında sayfa numarası yazar. Tuval kilitliyken ve içerik ekranı %5'ten az aşınca çıkmaz |
| Yakınlaştırma göstergesi | 2 s kalır; sayfa sığmışsa sığdır düğmesi sönüktür |
| Son konum | 30 gün açılmayan notta unutulur |
| Tuval kilidi | Yakınlaşmayı ve tek parmakla kaydırmayı kapatır |
| Yazarken | Kalem yazarken yumuşak kaydırma durur |
| Silgi | Türü çizgi olarak başlar. Alan silgisinin boyu ayarlanır; yoğun çizimde çizgi silgisi önerilir |
| Bant | Yazının üstünü örter; hepsi birden gizlenip gösterilebilir. Desenleri var |
| Lazer | Nokta, düz ve beyaz kenarlı; tek renk veya gökkuşağı |
| Seçim | Kement veya dikdörtgen; kısmen seçilenleri de alma seçeneği |
| Sayfalar | Dikey, yatay, iki sayfa yan yana; aşağı çekip bırakınca yeni sayfa; yer imi; sayfayı silmeden içini silme |
| Şablonlar | Çizgi, kare ve nokta (dar, geniş), nota, Oxford, yapılacaklar, haftalık ve aylık plan; PDF'ten kendi şablonu; bir sayfaya veya hepsine |
| Dışa aktarma | PDF vektör veya resim olarak |
| Ses | Kayıt, hız ayarı, kaydı yazılanlarla birlikte oynatma |
| El yazısı | Metne ve formüle çevirme, düzeltme, harfleri hizalama, kelimeleri kalemle itip yer açma |
| S Pen | Uzaktan: önceki ve sonraki sayfa, favori kalem, yakınlaştırma, silgi |

### Bizdeki karşılığı

| Özellik | Durum |
| --- | --- |
| Alan silgisi, silginin boyu, yalnız vurgulayıcıyı silme, düz çizgi, bant, kalem boyu sürgüsü, tuval kilidi, şablonlar, savrulma eğrisi | Var; gerçek tablette denenmedi |
| Kaydırma çubuğu, elle sayfa ekleme, sayfa sayfa görünüm, iki sayfa yan yana, sayfayı sürükleme ve temizleme, birkaç sayfa seçme ve kaydetme, sayfaya ayrı şablon, köşeden yer imi | Var; gerçek tablette denenmedi |
| PDF'te arama, metin seçme, kopyalama ve vurgulama, vurgulayıcı kalınlığını metne uydurma | Var; taranmış PDF'te metin yok |
| Ses kaydı ve yazıyla birlikte oynatma | Var; ekran kapalıyken kayıt denenmedi |
| Kalem türleri, favoriler, şekil düzeltme, lazer (düz, kenarlı, nokta; gökkuşağı), kement, sayfa düzenleme, yer imi | Var |
| Kesik ve noktalı çizgi (çizerken de), yazıya yer açma, kalemin yanında renkler, seçilen yazının menüsü (düzelt, kopyala, kes; gerisi Excalidraw'ın panelinde), kalem eldeyken parmakla açılan menü | Var; gerçek tablette denenmedi |
| PDF'ten kendi şablonu, sayfaları başka uygulamayla paylaşma | Var; şablonlar "Hepsini yedekle" ile yedeğe girer |
| Ses dosyası ekleme (Samsung'un ekleme menüsünde resim, PDF, ses kaydı ve ses dosyası var; başka dosya yok) | Var |
| Notta gezinme çubuğunu gizleme, yanlışlıkla geri gitmeyi engelleme, yeni notta son seçilen kâğıt | Var; ilk ikisi yalnızca Android'de, varsayılan kapalı |
| Kalem çubuğunu düzenleme: kalemlerin sırası ve hangilerinin görüneceği | Var; Excalidraw'ın kendi araç çubuğu olduğu gibi kalıyor |
| PDF olarak kaydetme: PDF sayfaları metni ve bağlantılarıyla olduğu gibi, mürekkep şekil olarak (vektör) | Var; yazılar, şekiller ve fotoğraflar resim olarak konur. Şifreli, bozuk veya 150 MB'tan büyük PDF'lerde bütün sayfa resim olur |
| Kalemin iki ekran karesi arasındaki bütün konumlarını kullanma | Var: Excalidraw karede yalnızca sonuncusunu alıyordu; eğriyi 0,3 pikselden çok değiştirenler çizgiye ekleniyor. S Pen'le denenmedi |
| Seçilen sayfaları resim olarak kaydetme ve paylaşma | Var; birkaç sayfa alt alta tek bir PNG olur |
| Yazıda web adresi, e-posta ve telefonu kendiliğinden tanıma | Var; dokununca nereye gittiğini gösterir. Tarih (takvim), posta adresi (harita) ve hesap makinesi bağlantıları yok; altı çizilmez |
| PDF'in kendi bağlantıları | Var: dokununca sayfaya gider ve dönüş yolu sunar; web adresi önce gösterilir, yalnızca http, https, mailto ve tel açılır |
| Kalem kenarda havada dururken kaydırma (`SmartHoverScrollHelper`: 200 dp/sn, kenarın 1/6'sı) | Samsung bunu yalnızca listelerde açıyor, notun içinde açan kod yok; eklenmedi |
| S Pen'in uzaktan komutları (Air actions): favori kalem, sayfa, geri al, yinele, yakınlaştırma, silgi; hareketler Samsung Notes'taki gibi | Var; gerçek S Pen'le denenmedi, Android ayarlarından açmak gerekebilir |
| Kolay yazma alanı: altta büyük yazılan kutu, kâğıtta küçük yazı; ileri, geri, alt satır (Samsung'da asıl mantık derlenmiş kütüphanede, ölçüler ve kendiliğinden ilerleme bizim kararımız) | Var; gerçek tablette denenmedi |
| Tam ekran: üst çubuk ve Android'in durum çubuğu gider, kalem çubuğu kalır, köşedeki düğme geri getirir (Samsung'da da okurken ve yazarken açılıyor) | Var; gerçek tablette denenmedi |
| Not listesinde favorileri üstte tutma, tarihe göre gruplama | Var; varsayılan kapalı |
| Eğik yazıyı düzeltme: satırları yataya getirme, başlarını hizalama | Var; hesapla yapılıyor, gerçek el yazısında denenmedi |
| El yazısını metne ve formüle çevirme, harfleri yeniden yazarak düzeltme | Açık bir model gerekir |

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
| 7 | 1000 sayfalık ve taranmış PDF: açılış ve bellek | `dumpsys meminfo`, `dumpsys gfxinfo` |
| 8 | Kalem gecikmesi | Yavaş çekim kamera; ADB ile ölçülemez |
| 9 | Dönüşen şekli sonradan düzenleme | İnsan yapar, ekran kaydı |
