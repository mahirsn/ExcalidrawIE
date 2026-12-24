# Simülasyon mimarisi

Bir simülasyon, çizimdeki sıradan Excalidraw nesneleridir. Çerçevenin `customData.scene` alanı onu sahne yapar, parçaların `customData.physics`, `behavior` ve `control` alanları kuralları taşır. Hiçbiri belgeden kod çalıştırmaz.

## Bugünkü katmanlar

| Katman | Dosya | İşi |
| --- | --- | --- |
| Nesneden sahneye | `physics/scene.ts`, `scenes/things.ts` | Daire, kutu ve çizgiyi gövde, zemin, çubuk, ip, yay olarak okur |
| Çözücü | `physics/engine.ts` | Planck; 1/960 s adım, 12'den çok gövdede 1/480 s |
| Oynatıcı | `scenes/player.ts` | 1/120 s'lik saat, durum, 500 m uzaklaşanı durdurma |
| Oturum | `scenes/session.ts` | Kontroller, bağlar, formüller, alıştırmalar |
| Ölçer | `scenes/measure.ts` | Her adımı ölçer; ekransız kopyada ve ekrandaki sahnede aynı kod |
| Prova | `scenes/rehearse.ts` | Test sırasında kullanıcının yapacaklarını yapar |
| Sahne sahibi | `scenes/host.ts` | Ekrana çizer, eli dinler, canlı testi yürütür |
| Yetenek listesi | `scenes/capabilities.ts` | Neyin gerçekten hesaplandığını söyler |
| Bilinen sonuçlar | `scenes/validations.ts` | Formülü belli deneyler |
| Ajan | `scenes/agent.ts`, `server/mcp/scenes.mjs` | MCP araçları |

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

Malzeme (yoğunluk, kırılma indisi, iletkenlik) ve ortam (yerçekimi, akışkan, sıcaklık) çözücülerin ortak girdisi olacak. Şimdiki `weight` kg/m²'dir; kg/m³ olan yoğunluk ayrı bir alan ve bir kalınlıkla gelecek, eski belgeler aynı kalacak.
