# Simülasyon yol haritası

Her adım küçük, tek başına sınanabilir ve geri alınabilir. Biten adım `ENGINE_CAPABILITIES.md` ve `SCIENTIFIC_VALIDATION.md`'ye işlenir.

| Öncelik | İçerik | Durum |
| --- | --- | --- |
| P0 | Test sonuçlarının dürüstlüğü, yetenek listesi, doğrulama deneyleri, canlı test | Bitti, v0.47.0 |
| P1 | Malzeme: yoğunluk (kg/m³) ve kalınlık | Bitti, v0.48.0 |
| P1 | v² ile artan hava direnci, sıcaklık | Bekliyor |
| P1 | Zaman çizelgeli animasyon: DNA eşlenmesi, transkripsiyon, translasyon | Bitti, v0.48.0; şekil değiştirme ve animasyonla itme yok |
| P2 | Kaldırma kuvveti ve katmanlı sıvılar | Bitti, v0.48.0; sıvı akmaz |
| P2 | Işın izleme: ayna, kırılma, tam yansıma, prizma, mercek | Bitti, v0.48.0; girişim ve kırınım yok |
| P2 | Makara ve Atwood | Bitti, v0.48.0; makara dönmez, sürtünmesizdir |
| P2 | Cisimler arası çekim ve yük kuvveti | Bitti, v0.48.0 |
| P2 | Menteşe, dişli, motor | Bekliyor |
| P3 | Dalga denklemi, tek ve çift yarık; ölçüm aletleri | Bekliyor |
| P4 | Elektrik, manyetizma, tanecik, ısı | Bekliyor |

## Kabul deneyleri

| Deney | Durum |
| --- | --- |
| Çift sarkaç | Enerji korunumu sınandı; yörünge karşılaştırması yok |
| Yüzen tahta, sıvı yoğunluğu, su ve yağ katmanları | Sınandı, `SCIENTIFIC_VALIDATION.md` |
| Çoklu ayna, havadan cama ışın, tam yansıma, prizma, mercekte görüntü | Sınandı, `SCIENTIFIC_VALIDATION.md` |
| Tek ve çift yarık | Çözücü yok |
| Atwood | Sınandı, `SCIENTIFIC_VALIDATION.md` |
| Gezegen yörüngesi | Sınandı, `SCIENTIFIC_VALIDATION.md` |
| DNA eşlenmesi, transkripsiyon, translasyon | Sıra ve baz eşleşmesi `scenes/life.test.ts` ile sınandı |
