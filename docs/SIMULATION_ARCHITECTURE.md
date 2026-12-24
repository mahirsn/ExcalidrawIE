# Simülasyon mimarisi

Bir simülasyon, çizimdeki sıradan Excalidraw nesneleridir. Çerçevenin `customData.scene` alanı onu sahne yapar, parçaların `customData.physics`, `behavior` ve `control` alanları kuralları taşır. Hiçbiri belgeden kod çalıştırmaz.

## Bugünkü katmanlar

| Katman | Dosya | İşi |
| --- | --- | --- |
| Nesneden sahneye | `physics/scene.ts`, `scenes/things.ts` | Daire, kutu ve çizgiyi gövde, zemin, çubuk, ip, yay olarak okur |
| Çözücü | `physics/engine.ts` | Planck; 1/960 s adım, 12'den çok gövdede 1/480 s |
| Sıvı | `physics/fluid.ts`, `physics/materials.ts` | Batan alan ve ağırlık merkezi, yoğunluk tablosu |
| Grup | `physics/scene.ts` | Bir gruptaki şekiller ve çizgiler tek cisimdir; biri sabitse hepsi sabittir |
| İp | `physics/rope.ts` | Boyu değişmez, sarkar, gerilir; kütlesizdir: yaslandığı şeyi itmez, yükü köşe taşımaz |
| Makara | `physics/pulley.ts` | Çizilen ipin tekerleğe değdiği yerler; çözücüde `PulleyJoint` |
| Animasyon | `animation/timeline.ts` | Zamanın saf fonksiyonu: ileri, geri ve her cihazda aynı yer |
| Uzaktan etki | `physics/mutual.ts` | Kütle çekimi ve yükler, 1/r² |
| Işık | `optics/trace.ts`, `optics/layer.ts` | Işın izleme; sahnede oturumun, sahne dışında çizimin anlık yerlerinden |
| Dalga | `waves/tank.ts`, `waves/scene.ts` | Dalga denklemi, 200 hücrelik ızgara; duvarlar hücrelerin arasında |
| Devre | `circuits/solve.ts`, `circuits/scene.ts` | Düğüm gerilimleri; kablolar çizimden çıkar, sığa yamuk kuralıyla |
| Alan | `fields/electric.ts`, `fields/magnetic.ts` | Nokta yüklerin alanı ve çizgileri; bölgede Lorentz kuvveti, Boris dönüşüyle |
| Mıknatıs | `fields/magnets.ts` | İki kutuplu mıknatıs ve sayfaya dik sonsuz tel; kuvvet kutuplara uygulanır, tork ondan çıkar |
| Bobin | `fields/coil.ts`, `circuits/scene.ts` | Beş Gauss halkası; akı ve bobinin kendi alanı aynı halkalardan, öz indüktans ve indüksiyon devrenin denkleminde |
| Isı | `heat/heat.ts`, `heat/scene.ts` | Her cismin enerjisi izlenir; sıcaklık, eriyen ve buharlaşan pay ondan okunur |
| Gaz | `gas/gas.ts`, `gas/scene.ts` | Esnek çarpışan diskler; basınç ile sıcaklık onlardan okunur |
| Oynatıcı | `scenes/player.ts` | 1/120 s'lik saat, durum, 500 m uzaklaşanı durdurma |
| Oturum | `scenes/session.ts` | Kontroller, bağlar, formüller, alıştırmalar |
| Ölçer | `scenes/measure.ts` | Her adımı ölçer; ekransız kopyada ve ekrandaki sahnede aynı kod |
| Prova | `scenes/rehearse.ts` | Test sırasında kullanıcının yapacaklarını yapar |
| Sahne sahibi | `scenes/host.ts` | Ekrana çizer, eli dinler, canlı testi yürütür |
| Yetenek listesi | `scenes/capabilities.ts` | Neyin gerçekten hesaplandığını söyler |
| Bilinen sonuçlar | `scenes/validations.ts` | Formülü belli deneyler |
| Ajan | `scenes/agent.ts`, `server/mcp/scenes.mjs` | MCP araçları |

`later.tsx`, fizik ve sahneleri editörden sonra ayrı paketle yükler; ana paket 2,3 MiB sınırının altında kalır.

## Ekransız ve canlı test

İkisi de `createMeter` kullanır. Ekransız test çizimin kopyasını ayrı bir iş parçacığında oynatır. Canlı test sahnenin kendisini baştan oynatır: hiçbir adım atlanmaz, yavaş cihazda yalnızca daha uzun sürer. Belge, geçmiş ve revizyon değişmez.

- Çubukta testin adı, ilerlemesi ve durdurma düğmesi görünür.
- Kullanıcı sahnede bir şeyi tutarsa test `stopped`, `by: person` olarak biter ve sahne kullanıcıda kalır.
- Test sürerken ajanın öbür sahne komutları reddedilir.
- Bitince sahne başına, kontroller önceki değerlerine döner; `back: false` ise bittiği anda durur.

## Yeni bir çözücü nasıl eklenir — KARAR

1. Kendi klasöründe, DOM'suz ve gerektiğinde yüklenen bir modül olur. Ana pakete girmez.
2. Girdisi çizimin kopyası, çıktısı her adımda okunabilen durumdur. Aynı girdi aynı sonucu verir.
3. `capabilities.ts` kaydı, `properties.ts` özellikleri ve `validations.ts` deneyi olmadan bitmiş sayılmaz. Deneyi olmayan çözücü listede kendiliğinden `experimental` görünür ve test kırılır.
4. Hata sınırı ölçümden önce yazılır.

Yoğunluk kg/m³'tür ve `depth` kalınlığıyla çarpılır (`customData.physics`). Eski `weight` alanı kg/m² olarak kalır; eski belgeler aynı davranır. Kırılma indisi `customData.optics` alanındadır. İletkenlik kendi çözücüsüyle gelir.
