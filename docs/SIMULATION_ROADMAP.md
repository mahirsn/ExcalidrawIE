# Simülasyon yol haritası

Her adım küçük, tek başına sınanabilir ve geri alınabilir. Biten adım `ENGINE_CAPABILITIES.md` ve `SCIENTIFIC_VALIDATION.md`'ye işlenir.

| Öncelik | İçerik | Durum |
| --- | --- | --- |
| P0 | Test sonuçlarının dürüstlüğü, yetenek listesi, doğrulama deneyleri, canlı test | Bitti, v0.47.0 |
| P1 | Malzeme: yoğunluk (kg/m³) ve kalınlık | Bitti, v0.48.0 |
| P1 | v² ile artan hava direnci | Bitti, v0.52.0; rüzgâr yok |
| P1 | Sıcaklık | Gazlarda bitti, v0.58.0; katı ve sıvıda yok |
| P1 | Zaman çizelgeli animasyon: DNA eşlenmesi, transkripsiyon, translasyon | Bitti, v0.48.0; şekil değiştirme ve animasyonla itme yok |
| P2 | Kaldırma kuvveti ve katmanlı sıvılar | Bitti, v0.48.0; sıvı akmaz |
| P2 | Işın izleme: ayna, kırılma, tam yansıma, prizma, mercek | Bitti, v0.48.0; girişim ve kırınım yok |
| P2 | Makara ve Atwood | Bitti, v0.48.0; makara dönmez, sürtünmesizdir |
| P2 | Cisimler arası çekim ve yük kuvveti | Bitti, v0.48.0 |
| P2 | Menteşe, dişli, motor | Bitti, v0.51.0; planet dişli, kayış ve kremayer yok |
| P3 | Dalga denklemi, tek ve çift yarık | Bitti, v0.49.0; su dalgası, ışık dalgası değil |
| P3 | Telde dalga: sabit, serbest ve sonsuz uç, çekilen tel | Bitti, v0.55.0; hız verilir, gerginlikten hesaplanmaz |
| P3 | Ölçüm aletleri: cetvel, açıölçer, koordinat sistemi, canlı tablo | Bitti, v0.53.0 ve v0.59.0; terazi ve dinamometre yok, termometre yalnız gazda |
| P4 | Elektrik devreleri: pil, direnç, lamba, anahtar, kondansatör, ölçü aletleri | Bitti, v0.56.0; bobin ve alternatif akım v0.60.0'da |
| P4 | Elektrik ve manyetik alan, alan ve eş potansiyel çizgileri, Lorentz kuvveti | Bitti, v0.57.0 |
| P4 | Tanecikli gaz: basınç, sıcaklık, piston, karışma | Bitti, v0.58.0 |
| P4 | Mıknatıs, pusula, akım teli, sıvı sönümlü menteşe | Bitti, v0.60.0; demir mıknatısa çekilmez |
| P4 | Bobin, indüksiyon, jeneratör, alternatif akım | Bitti, v0.60.0; transformatör ve komütatörlü motor yok |
| P4 | Hal değişimi, katılarda ısı | Bekliyor |

## Kabul deneyleri

| Deney | Durum |
| --- | --- |
| Çift sarkaç | Enerji korunumu sınandı; yörünge karşılaştırması yok |
| Yüzen tahta, sıvı yoğunluğu, su ve yağ katmanları | Sınandı, `SCIENTIFIC_VALIDATION.md` |
| Çoklu ayna, havadan cama ışın, tam yansıma, prizma, mercekte görüntü | Sınandı, `SCIENTIFIC_VALIDATION.md` |
| Tek ve çift yarık | Su dalgasıyla sınandı, `SCIENTIFIC_VALIDATION.md` |
| Atwood | Sınandı, `SCIENTIFIC_VALIDATION.md` |
| Gezegen yörüngesi | Sınandı, `SCIENTIFIC_VALIDATION.md` |
| DNA eşlenmesi, transkripsiyon, translasyon | Sıra ve baz eşleşmesi `scenes/life.test.ts` ile sınandı |
