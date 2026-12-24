# Bağımsız tasarım değerlendirmesi

Değerlendiren ayrı bir ajandır: kendi bağlamında, önce gereksinimleri ve gerçek ekran görüntülerini gördü, geliştirenin savunmasını görmedi, hiçbir şeyi değiştirmedi. İlk iki deneme (Fable) sonuç vermeden takıldı ve durduruldu; aşağıdaki sonuç Sonnet'indir.

## Tur 1: v0.47.0, 24 Aralık 2026

| Ölçüt                            | Ağırlık | Doğrulanabilen | Puan          |
| -------------------------------- | ------- | -------------- | ------------- |
| Excalidraw diline uyum           | 20      | 20             | 13            |
| Kullanılabilirlik ve sezgisellik | 20      | 20             | 12            |
| Görsel hiyerarşi                 | 10      | 10             | 7             |
| Bileşen tutarlılığı              | 10      | 10             | 6             |
| Tablet ve S Pen ergonomisi       | 15      | 10             | 6             |
| Farklı ekranlar                  | 10      | 10             | 5             |
| Erişilebilirlik                  | 5       | 3              | 2             |
| Animasyon ve geri bildirim       | 5       | 0              | doğrulanamadı |
| Algılanan hız                    | 5       | 0              | doğrulanamadı |

**51 / 83, hedef olan 90'ın altında.** İşi engelleyen kritik sorun bulunmadı. Bulgular ve yapılanlar: `UX_AUDIT.md`.

Doğrulanamayan: elde gerçek S Pen, avuç reddi, geçişler, hız, klavye odağı, ekran okuyucu.

## Tur 2: v0.49.0, 24 Aralık 2026

Yeni bir Sonnet ajanı, önce kendi puanını verdi, ilk raporu ancak sonra açtı.

| Ölçüt                            | Ağırlık | Doğrulanabilen | Puan          |
| -------------------------------- | ------- | -------------- | ------------- |
| Excalidraw diline uyum           | 20      | 20             | 16            |
| Kullanılabilirlik ve sezgisellik | 20      | 20             | 15            |
| Görsel hiyerarşi                 | 10      | 10             | 8             |
| Bileşen tutarlılığı              | 10      | 10             | 7             |
| Tablet ve S Pen ergonomisi       | 15      | 9              | 7             |
| Farklı ekranlar                  | 10      | 10             | 6             |
| Erişilebilirlik                  | 5       | 3              | 2             |
| Animasyon ve geri bildirim       | 5       | 3              | 2             |
| Algılanan hız                    | 5       | 0              | doğrulanamadı |

**63 / 85 (yaklaşık %74), hedef olan 90'ın altında.** İşi engelleyen kritik sorun yok. İki turun doğrulanabilen puanı farklıdır (83 ve 85), bu yüzden yüzdeler yaklaşık karşılaştırılır.

## Tur 3: v0.51.1, 24 Aralık 2026

Üçüncü ve son tur. Yeni bir Sonnet ajanı, önce kendi puanını verdi, eski raporları ancak sonra açtı. Dikey tablet, geniş ekran, yan telefon ve koyu temaya yalnızca kısmen baktı.

| Ölçüt                            | Ağırlık | Doğrulanabilen | Puan          |
| -------------------------------- | ------- | -------------- | ------------- |
| Excalidraw diline uyum           | 20      | 20             | 17            |
| Kullanılabilirlik ve sezgisellik | 20      | 20             | 16            |
| Görsel hiyerarşi                 | 10      | 10             | 8             |
| Bileşen tutarlılığı              | 10      | 10             | 7             |
| Tablet ve S Pen ergonomisi       | 15      | 9              | 7             |
| Farklı ekranlar                  | 10      | 10             | 7             |
| Erişilebilirlik                  | 5       | 3              | 2             |
| Animasyon ve geri bildirim       | 5       | 3              | 2             |
| Algılanan hız                    | 5       | 0              | doğrulanamadı |

**66 / 85 (yaklaşık %78). Hedef olan 90'a ulaşılmadı.** İşi engelleyen kritik sorun yok. Tur sınırı dolduğu için bundan sonraki düzeltmeler yeniden puanlanmayacak.

## Tur 4: v0.61.0 öncesi (3e2dbc6'dan önceki ekranlar), 24 Aralık 2026

Yeni bir ajan; önceki raporları ve kodu görmedi, yalnız ekran görüntülerine ve ölçümlere baktı.

| Ölçüt                            | Ağırlık | Yargılanabilen | Puan          |
| -------------------------------- | ------- | -------------- | ------------- |
| Excalidraw diline uyum           | 20      | 18             | 14            |
| Kullanılabilirlik ve sezgisellik | 20      | 15             | 11            |
| Tablet ve S Pen ergonomisi       | 15      | 8              | 5,5           |
| Görsel hiyerarşi                 | 10      | 10             | 8             |
| Bileşen tutarlılığı              | 10      | 10             | 6,5           |
| Farklı ekranlar                  | 10      | 10             | 6,5           |
| Erişilebilirlik                  | 5       | 3              | 1,5           |
| Animasyon ve geri bildirim       | 5       | 1              | 1             |
| Algılanan hız                    | 5       | 0              | doğrulanamadı |

**54 / 75 (%72).** Kritik sorun yok.

Bunun üzerine yapılanlar:

- Gereksiz yazılar kalktı: boş notun ortasındakiler, not türlerinin açıklamaları, örneklerdeki "düzenlenebilir", deneme çubuğundaki ipucu, dalga ve ajan açıklamaları.
- Excalidraw'ın Türkçesinde eksik olan sözler eklendi (yalnız onun çevirisi yoksa).
- Yatay telefonda "Kontrol ekle" araçların üstünde bitiyor ve kayıyor; kontrol ayarı sahnenin yanında duruyor.
- Telefonda oynarken "Kontroller" ve "Ölçümler" ayrı görünüm.
- Davranış paneli, seçilen şeyi en az örten yerde duruyor.
- Özellik listesi uzadı, satır satır, düğmelerden çizgiyle ayrı.
- Başa sarma ile geri alma ayrı simge; sayfa temizleme simgesi koyu temada görünüyor; ana sayfa düğmesi menüyle aynı boyda.

Bilerek kalanlar: dar tablette yan panelin araçların üstüne açılması Excalidraw'ın kendi davranışı. "Bunlarda biten çizgiler kablodur", "Gazın yerini bunun içine çiz" ve "Birlikte değişsin istediklerine de dokun" başka yerden öğrenilemeyen bir işi söylüyor.

Açık: ondalık virgül, açılır listelerin görünüşü, örneklerin önizlemesi, sayfa panelinin iki satırlık araçları.
