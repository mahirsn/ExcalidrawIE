# Geliştirme standardı

Bu projede çalışan her insan ve ajan için geçerlidir. `CLAUDE.md` ve `AGENTS.md` buraya bağlanır; kural tek yerde, burada değişir.

## Değişmeyen sınırlar

- `packages/` değişmez. Eklenen her şey `excalidraw-app/` altında kendi klasöründedir ve `modules.tsx` üzerinden bağlanır; upstream güncellemesi hiçbir zaman bozulmamalıdır.
- İçe aktarılan HTML ve belgeler güvenilmezdir. Sandbox gevşetilmez, belgeden kod çalıştırılmaz, okunan her alan sınırlarıyla süzülür.
- Kullanıcının belgesi, PDF'i ve ölçümü cihazda kalır. Test, canlı notta değil kopyada yapılır.
- Oynarken belgeye, geçmişe, kayda ve ortak çizime hiçbir kare yazılmaz.
- Yayınlanan ana paket 2,3 MiB'ı geçmez; yeni motorlar gerektiğinde yüklenir.

## Önce tasarım

Yeni bir arayüz parçası yazılmadan önce şunlar yanıtlanır:

1. Excalidraw'da bunu yapan bir şey zaten var mı? Varsa o kullanılır, ikincisi eklenmez.
2. Excalidraw'ın kendi özelliği gibi duruyor mu? Renk, ölçü ve ikonlar `DESIGN_SYSTEM.md`'den mi?
3. Kullanıldığı yerde mi? Hamburger menü son çaredir.
4. Çalışma alanını daraltıyor mu, çizimin önünü kapatıyor mu?
5. Daha az adımla olur mu? Az kullanılan ayar açılınca mı görünüyor?
6. Parmak ve S Pen için yeterince büyük mü? Üstüne yazmayı engelliyor mu?
7. Alışılmış bir davranışı bozuyor mu?

Her yeni ve değişen parça için:

- **İkon önce gelir.** Excalidraw'ın ikon seti kullanılır, emoji kullanılmaz. Yalnız ikonlu her düğmenin `title` ve `aria-label`'ı vardır. İkon tek başına anlaşılmıyorsa yazı kalır. Silme gibi geri dönüşü zor işler ayrı durur ve `--color-danger` rengindedir.
- **Panel nesnenin yanında açılır,** çizimin ortasında değil: `behaviors/beside.ts` ve `physics/Inspector.tsx`. Kendi düğmesini ya da o sırada gereken başka bir kontrolü kapatamaz. Dışarı dokunma ve Escape kapatır; ekran kenarı ve klavye hesaba katılır.
- **Sayılar** birimiyle gösterilir, elle tam yazılabilir; kaydırıcı ve hazır değerler yanında durur. Belge yalnızca kaydırıcı bırakılınca değişir. Motorun desteklemediği ayar gösterilmez.
- **Seçim ve mod ayrı görünür.** Dolu renk eldeki araçtır; açık yardımcı mod çerçeveyle belirtilir. Bir düğme eklenince ötekilerin yeri değişmez.
- **PDF ve mürekkep** değişince beyaz, siyah ve renkli zeminde piksel testi geçer (`e2e/ink.mjs`): ekranda, PDF'te, resimde ve koyu temada aynı sonuç.
- **Denenir:** dikey, yatay ve bölünmüş ekran, telefon, açık ve koyu tema, yakınlaştırılmış sayfa, geri alma. ADB ile taklit edilemeyen (gerçek S Pen basıncı, avuç içi) elle denenecek diye yazılır.

Ana dil Excalidraw'dır. Samsung Notes kalem ve PDF, Goodnotes belge yönetimi, PhET deney kontrolleri için yalnızca davranış örneğidir; görünümleri karıştırılmaz.

## Simülasyonlar

- Mekanik motorda hesaplanır. Formülle hareket eden bir çizim `analytical_visualization` sayılır ve fizik desteğinin kanıtı olarak gösterilmez.
- Yeni bir mekanik ancak şunlarla tamamdır: analitik karşılaştırma ve önceden yazılmış hata sınırı, birden çok zaman adımıyla kararlılık, serileştirme, geri alma, MCP'den kullanım, cihazda süre ölçümü. Eksik kalan `ENGINE_CAPABILITIES.md`'de yazılır.
- Malzeme ve sabitlerin kaynağı yazılır. kg/m² ile kg/m³ karıştırılmaz.
- `sound: true` ya da `status: "done"` doğruluk kanıtı değildir; yalnızca `outcome: "passed"` beklenen bir değerle karşılaştırılmıştır.
- Gereksiz kart ve arka plan yok; kontroller çizimin parçasıdır, üstünü kapatmaz.

## Ölçmeden söyleme

- Ölçülmeyen şey "çalışıyor" diye yazılmaz. Tarayıcı testi, gerçek cihaz ve kaynak koddan çıkarım ayrı ayrı belirtilir.
- El yazısı düz çizgiyle sınanmaz; gerçek kalem hareketi ekranda ölçülür.
- Bildirilen her hata önce yeniden üretilir, testi yazılır, sonra düzeltilir.

## Bağımsız değerlendirme

Önemli arayüz değişikliklerini, yapan değil, ayrı bağlamda çalışan bir ajan puanlar. İlk turda yalnızca gereksinimleri, referansları ve gerçek ekran görüntülerini görür; savunma görmez, tasarımı değiştirmez, yüksek puana zorlanmaz.

| Ölçüt                            | Puan |
| -------------------------------- | ---- |
| Excalidraw tasarım diline uyum   | 20   |
| Kullanılabilirlik ve sezgisellik | 20   |
| Tablet ve S Pen ergonomisi       | 15   |
| Görsel hiyerarşi                 | 10   |
| Parçaların tutarlılığı           | 10   |
| Ekran boylarına uyum             | 10   |
| Erişilebilirlik                  | 5    |
| Hareket ve geri bildirim         | 5    |
| Algılanan hız                    | 5    |

- Hedef en az 90. Kritik bir kullanım sorunu varken puan ne olursa olsun iş bitmiş sayılmaz.
- Sınanamayan ölçüte tahminî puan verilmez; doğrulanan puan ve kapsamı ayrı yazılır.
- Ölçütler puanı yükseltmek için değiştirilmez. En çok üç tur; kalanlar nedeniyle birlikte raporlanır.
- Ajan çalıştırılamadıysa bu açıkça yazılır; yapanın kendi görüşüne bağımsız değerlendirme denmez.
- Küçük değişiklikler toplu değerlendirilir. Ek ücretli servis onaysız açılmaz.

Sonuçlar `DESIGN_REVIEW.md`'ye, bulgular `UX_AUDIT.md`'ye, ekran matrisi `VISUAL_REGRESSION.md`'ye yazılır.

## Sıra

İhtiyaç → mevcut parçalar → tasarım → kod → işlev testleri → gerçek ekran görüntüleri (`e2e/gallery.mjs`) → bağımsız değerlendirme → önem sırasıyla düzeltme → yeniden puan → belge. Commit'ler küçük, tek konulu ve geri alınabilirdir.
