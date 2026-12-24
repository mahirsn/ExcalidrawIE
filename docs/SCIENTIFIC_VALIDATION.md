# Bilimsel doğrulama

Sonucu kâğıt üzerinde bilinen 16 deney, öbür sahnelerle aynı motorda oynar. Hata sınırları ölçümden önce `scenes/validations.ts` içine yazıldı. Tablo Galaxy Tab S9'da, Node 22'de ölçüldü (24 Aralık 2026); uygulamanın kendisinde değil. Tarayıcıda `get_validation_results` (`where: "device"`) aynı deneyleri çalıştırır.

Son sütun, motorun adımı iki kat kaba / olağan / iki kat ince iken göreli hatadır. Birimler SI'dır.

| Deney | Formül | Ölçülen | Analitik | Ölçüm | Mutlak hata | Sınır | 0,5× / 1× / 2× |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Serbest düşüş | `v = g·t, s = g·t²/2` | ball.speed, 1.00 s | 9.8100 | 9.8100 | 0.0000 | 0.0196 | %0.00 / %0.00 / %0.00 |
|  |  | ball.awayY, 1.00 s | -4.9050 | -4.9101 | 0.0051 | 0.0245 | %0.21 / %0.10 / %0.05 |
|  |  | ball.awayY, 2.00 s | -19.6200 | -19.6302 | 0.0102 | 0.0981 | %0.10 / %0.05 / %0.03 |
| 40° ile atış | `x = v₀·cos θ·t, y = v₀·sin θ·t − g·t²/2` | ball.awayX, 1.50 s | 11.4907 | 11.4907 | 0.0000 | 0.0230 | %0.00 / %0.00 / %0.00 |
|  |  | ball.awayY, 0.50 s | 1.9877 | 1.9851 | 0.0026 | 0.0100 | %0.26 / %0.13 / %0.06 |
|  |  | ball.awayY, 1.50 s | -1.3944 | -1.4021 | 0.0077 | 0.0200 | %1.10 / %0.55 / %0.27 |
| 30° eğimde kayma, μ = 0,2 | `a = g·(sin θ − μ·cos θ)` | block.speed, 1.00 s | 3.2059 | 3.2059 | 0.0000 | 0.0321 | %0.00 / %0.00 / %0.00 |
|  |  | block.displacement, 1.50 s | 3.6066 | 3.6091 | 0.0025 | 0.0361 | %0.14 / %0.07 / %0.03 |
|  |  | block.frictionForce, 1.00 s | 3.3983 | 3.3983 | 0.0000 | 0.0680 | %0.00 / %0.00 / %0.00 |
| μₛ = 0,7 ile 30° eğimde durma | `tan θ < μₛ: it stays, F = m·g·sin θ` | block.displacement, 3.00 s | 0.0000 | 0.0030 | 0.0030 | 0.0050 | 0.0030 / 0.0030 / 0.0030 |
|  |  | block.frictionForce, 3.00 s | 9.8100 | 9.8100 | 0.0000 | 0.1962 | %0.00 / %0.00 / %0.00 |
| 20° eğimde yuvarlanan disk | `a = ⅔·g·sin θ, ω = v/r` | disc.speed, 1.00 s | 2.2368 | 2.2331 | 0.0037 | 0.0224 | %0.17 / %0.17 / %0.17 |
|  |  | disc.spinNow, 1.00 s | 11.1841 | 11.1933 | 0.0093 | 0.1118 | %0.08 / %0.08 / %0.08 |
| 2 m sarkaç, 5°, çubukta | `θ″ = −(g/L)·sin θ` | bob.awayX, 0.71 s | -0.1738 | -0.1739 | 0.0000 | 0.0020 | %0.14 / %0.02 / %0.04 |
|  |  | bob.awayX, 6.38 s | -0.1732 | -0.1719 | 0.0013 | 0.0069 | %0.63 / %0.75 / %0.80 |
| 2 m sarkaç, 60°, çubukta | `θ″ = −(g/L)·sin θ` | bob.awayX, 0.76 s | -1.7195 | -1.7192 | 0.0003 | 0.0172 | %0.08 / %0.02 / %0.07 |
|  |  | bob.awayX, 6.85 s | -1.7303 | -1.7285 | 0.0018 | 0.0692 | %0.83 / %0.10 / %0.58 |
| 2 m sarkaç, 30°, ipte | `θ″ = −(g/L)·sin θ` | bob.awayX, 0.72 s | -1.0078 | -1.0089 | 0.0011 | 0.0101 | %0.22 / %0.11 / %0.06 |
|  |  | bob.awayX, 6.49 s | -0.9938 | -0.9953 | 0.0016 | 0.0398 | %0.31 / %0.16 / %0.08 |
| 40 N/m yayda 1 kg | `y = −(m·g/k)·(1 − cos √(k/m)·t)` | bob.awayY, 0.25 s | -0.2478 | -0.2486 | 0.0008 | 0.0025 | %0.65 / %0.33 / %0.16 |
|  |  | bob.awayY, 2.23 s | -0.2422 | -0.2430 | 0.0008 | 0.0097 | %0.68 / %0.34 / %0.17 |
|  |  | bob.awayY, 0.50 s | -0.4904 | -0.4904 | 0.0000 | 0.0049 | %0.01 / %0.00 / %0.00 |
| Aynısı, 2 N·s/m sönümle | `m·y″ + c·y′ + k·y = −m·g` | bob.awayY, 0.50 s | -0.3935 | -0.3936 | 0.0000 | 0.0079 | %0.02 / %0.01 / %0.01 |
|  |  | bob.awayY, 2.00 s | -0.2126 | -0.2125 | 0.0000 | 0.0043 | %0.02 / %0.01 / %0.01 |
| 1 kg, 3 kg'a çarpar, e = 1 | `m₁v₁ + m₂v₂ stays, v₂′ − v₁′ = e·(v₁ − v₂)` | a.vx, 1.00 s | -1.0000 | -1.0000 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
|  |  | b.vx, 1.00 s | 1.0000 | 1.0000 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
| 1 kg, 3 kg'a çarpar, e = 0 | `m₁v₁ + m₂v₂ stays, v₂′ − v₁′ = e·(v₁ − v₂)` | a.vx, 1.00 s | 0.5000 | 0.5000 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
|  |  | b.vx, 1.00 s | 0.5000 | 0.5000 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
| 1 m'den düşme, e = 0,8 | `h′ = e²·h` | ball.awayY, 0.82 s | -0.3600 | -0.3568 | 0.0032 | 0.0108 | %1.02 / %0.89 / %0.54 |
| Dirençli ortamda düşüş | `v = (m·g/c)·(1 − e^(−c·t/m))` | ball.speed, 0.50 s | 3.1006 | 3.1038 | 0.0032 | 0.0310 | %0.21 / %0.10 / %0.05 |
|  |  | ball.speed, 3.00 s | 4.8928 | 4.8979 | 0.0051 | 0.0489 | %0.21 / %0.10 / %0.05 |
| 6 N itme, 0,4 N·m döndürme | `a = F/m, α = τ/(m·r²/2)` | disc.vx, 1.00 s | 3.0000 | 3.0000 | 0.0000 | 0.0150 | %0.00 / %0.00 / %0.00 |
|  |  | disc.spinNow, 1.00 s | 10.0000 | 10.0000 | 0.0000 | 0.0500 | %0.00 / %0.00 / %0.00 |
| Çift sarkaç enerjisini korur | `E stays: 2·m·g·h at the start` | scene.energy, 5.00 s | 78.4800 | 77.3852 | 1.0948 | 4.4145 | %2.71 / %1.40 / %0.71 |

## Kanıtlamadıkları

- Yalnızca iki boyutlu katı cisimler, çubuk, ip, yay ve doğrusal direnç sınandı. Listede olmayan mekanik için bir şey söylemezler.
- Çift sarkaçta yalnız enerji karşılaştırıldı; kaotik yörünge karşılaştırılmadı.
- Üst üste kutular ve domino `scenes.test.ts` ile `chains.test.ts` içindedir; analitik karşılıkları yoktur, kararlılık sınanır.
- Elde gerçek S Pen ile yapılan deney ve kurulu APK'daki süre ölçülmedi.

## Yeniden çalıştırma

`pnpm exec vitest run excalidraw-app/scenes/capabilities.test.ts`
