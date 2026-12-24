# Bilimsel doğrulama

Sonucu kâğıt üzerinde bilinen 45 deney, öbür sahnelerle aynı motorda oynar. Hata sınırları ölçümden önce `scenes/validations.ts` içine yazıldı; yalnız yarıklarınki kesin çözüm bulununca yeniden kondu. Tablo Galaxy Tab S9'da, Node 22'de ölçüldü (24 Aralık 2026); uygulamanın kendisinde değil. Tarayıcıda `get_validation_results` (`where: "device"`) aynı deneyleri çalıştırır.

Son sütun, motorun adımı iki kat kaba / olağan / iki kat ince iken göreli hatadır. Birimler SI'dır; dalgalar cm ve kaynağın genliğiyle ölçülür. Dalga ızgarasının kendi adımı vardır: 0,5× onu kabalaştırmaz, 2× inceltir. Yarıkların analitik değeri Huygens'in yaklaşık toplamı değil, yarıktaki suyun hareketi de çözülerek bulunan kesin kırınımdır (`waves/slits.ts`).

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
| Havada düşüş, limit hıza kadar | `v = v_t·tanh(g·t/v_t), v_t = √(m·g/k)` | ball.speed, 0.50 s | 3.5574 | 3.5607 | 0.0033 | 0.0356 | %0.19 / %0.09 / %0.05 |
|  |  | ball.speed, 3.00 s | 4.4294 | 4.4345 | 0.0051 | 0.0443 | %0.23 / %0.12 / %0.06 |
| Yalnızca havanın yavaşlattığı top | `v = v₀/(1 + k·v₀·t/m), x = (m/k)·ln(1 + k·v₀·t/m)` | ball.speed, 2.00 s | 3.3333 | 3.3333 | 0.0000 | 0.0333 | %0.00 / %0.00 / %0.00 |
|  |  | ball.x, 2.00 s | 1098.6123 | 1098.2651 | 0.3471 | 10.9861 | %0.06 / %0.03 / %0.02 |
| Kenarlar arasında gidip gelen top | `x = r + \|((x₀ − r + v·t) mod 2L) − 2L·[> L]\|, L = w − 2r` | ball.x, 2.90 s | 350.0000 | 350.0000 | 0.0000 | 7.0000 | %0.00 / %0.00 / %0.18 |
|  |  | ball.y, 2.90 s | 90.0000 | 90.0000 | 0.0000 | 1.8000 | %0.00 / %0.00 / %0.46 |
|  |  | ball.speed, 2.90 s | 3.6056 | 3.6056 | 0.0000 | 0.0361 | %0.00 / %0.00 / %0.00 |
| Güneşin çevresinde çember ve elips yörünge | `v² = μ·(2/r − 1/a), T = 2π·√(a³/μ)` | round.x, 1.50 s | 14.1474 | 13.9470 | 0.2004 | 0.5000 | %2.83 / %1.42 / %0.71 |
|  |  | round.x, 3.14 s | -200.0000 | -199.9999 | 0.0001 | 1.0000 | %0.00 / %0.00 / %0.00 |
|  |  | round.speed, 6.28 s | 2.0000 | 2.0000 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
|  |  | long.x, 3.84 s | 57.1429 | 57.1232 | 0.0197 | 0.5714 | %0.04 / %0.03 / %0.03 |
|  |  | long.energy, 8.00 s | -1.7500 | -1.7500 | 0.0000 | 0.0088 | %0.00 / %0.00 / %0.00 |
| İkiz yıldız | `T = 2π·√(d³/(μ₁ + μ₂))` | one.x, 3.14 s | 100.0000 | 99.9999 | 0.0001 | 0.5000 | %0.00 / %0.00 / %0.00 |
|  |  | one.x, 6.28 s | -100.0000 | -100.0000 | 0.0000 | 0.5000 | %0.00 / %0.00 / %0.00 |
|  |  | other.speed, 6.00 s | 1.0000 | 0.9999 | 0.0001 | 0.0050 | %0.03 / %0.01 / %0.01 |
| İki yük birbirini iter | `F = k·q₁·q₂/r²; m·v² = k·q₁·q₂·(1/r₀ − 1/r)` | a.pullForce, 0.00 s | 0.8988 | 0.8988 | 0.0000 | 0.0020 | %0.00 / %0.00 / %0.00 |
|  |  | c.pullForce, 0.00 s | 0.0899 | 0.0899 | 0.0000 | 0.0020 | %0.00 / %0.00 / %0.00 |
|  |  | a.energy, 2.00 s | 0.4494 | 0.4488 | 0.0006 | 0.0022 | %0.13 / %0.13 / %0.13 |
|  |  | b.energy, 2.00 s | 0.4494 | 0.4488 | 0.0006 | 0.0022 | %0.13 / %0.13 / %0.13 |
| 6 N itme, 0,4 N·m döndürme | `a = F/m, α = τ/(m·r²/2)` | disc.vx, 1.00 s | 3.0000 | 3.0000 | 0.0000 | 0.0150 | %0.00 / %0.00 / %0.00 |
|  |  | disc.spinNow, 1.00 s | 10.0000 | 10.0000 | 0.0000 | 0.0500 | %0.00 / %0.00 / %0.00 |
| Çizgi boyunca taşınır, döner ve bırakılır | `x = L·t/T; smooth: s = 3u² − 2u³` | ship.x, 2.00 s | 200.0000 | 200.0000 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
|  |  | ship.y, 4.00 s | 100.0000 | 100.0000 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
|  |  | load.x, 3.00 s | 220.0000 | 220.0000 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
|  |  | load.x, 5.00 s | 300.0000 | 300.0000 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
|  |  | load.y, 5.00 s | 20.0000 | 20.0000 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
|  |  | fades.opacity, 1.50 s | 84.3750 | 84.3750 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
|  |  | fades.x, 1.50 s | 512.5000 | 512.5000 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
|  |  | fades.poseAngle, 2.00 s | 30.0000 | 30.0000 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
|  |  | fades.poseScale, 3.00 s | 3.0000 | 3.0000 | 0.0000 | 0.0100 | %0.00 / %0.00 / %0.00 |
| Aynalar arasında: dik açıda ve karşılıklı | `each turns a ray by 180° − 2·i; two at 90° turn it by 180°` | corner.turnedBy, 0.00 s | 180.0000 | 180.0000 | 0.0000 | 0.0000 | %0.00 / %0.00 / %0.00 |
|  |  | end.received, 0.00 s | 0.5905 | 0.5905 | 0.0000 | 0.0000 | %0.00 / %0.00 / %0.00 |
| Havadan cama, ve sınır açısının iki yanında camdan havaya | `n₁·sin α = n₂·sin β; sin α_c = 1/n` | enters.leavesAt, 0.00 s | -59.2898 | -59.2898 | 0.0000 | 0.0000 | %0.00 / %0.00 / %0.00 |
|  |  | kept.leavesAt, 0.00 s | -47.0000 | -47.0000 | 0.0000 | 0.0000 | %0.00 / %0.00 / %0.00 |
|  |  | let.leavesAt, 0.00 s | 15.3814 | 15.3814 | 0.0000 | 0.0000 | %0.00 / %0.00 / %0.00 |
| 60°'lik prizmada kırmızı ve mavi ışık | `δ = i − 60° + asin(n·sin(60° − asin(sin i/n))), n = a + b/λ²` | red.turnedBy, 0.00 s | 47.7130 | 47.7130 | 0.0000 | 0.0000 | %0.00 / %0.00 / %0.00 |
|  |  | blue.turnedBy, 0.00 s | 49.3789 | 49.3789 | 0.0000 | 0.0000 | %0.00 / %0.00 / %0.00 |
| Hareket eden merceğin görüntüsü | `1/f = 1/a + 1/b, m = −b/a` | lens.imageDistance, 0.00 s | 150.0000 | 150.0000 | 0.0000 | 0.0000 | %0.00 / %0.00 / %0.00 |
|  |  | lens.imageDistance, 2.00 s | 200.0000 | 200.0000 | 0.0000 | 0.0000 | %0.00 / %0.00 / %0.00 |
|  |  | lens.magnification, 2.00 s | -1.0000 | -1.0000 | 0.0000 | 0.0000 | %0.00 / %0.00 / %0.00 |
|  |  | lens.imageDistance, 5.00 s | -100.0000 | -100.0000 | 0.0000 | 0.0000 | %0.00 / %0.00 / %0.00 |
|  |  | lens.magnification, 5.00 s | 2.0000 | 2.0000 | 0.0000 | 0.0000 | %0.00 / %0.00 / %0.00 |
|  |  | lens.imageBlur, 5.00 s | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 / 0.0000 / 0.0000 |
| Yarıçapı 4 m olan ayna | `1/a + 1/b = 2/R near the axis` | mirror.imageDistance, 0.00 s | 300.0000 | 299.9964 | 0.0036 | 0.3000 | %0.00 / %0.00 / %0.00 |
| Suda iki kaynak | `u = π·\|H₀(k·r₁) + H₀(k·r₂)\|, k = 2π·f/c` | from0.waterWavelength, 0.00 s | 50.0000 | 50.0000 | 0.0000 | 0.0000 | %0.00 / %0.00 / %0.00 |
|  |  | at0.waveHeight, 3.00 s | 0.8107 | 0.7900 | 0.0207 | 0.0600 | %2.55 / %2.55 / %1.80 |
|  |  | at1.waveHeight, 3.00 s | 0.0977 | 0.0854 | 0.0123 | 0.0600 | %12.56 / %12.56 / %7.40 |
|  |  | at2.waveHeight, 3.00 s | 0.8893 | 0.8863 | 0.0030 | 0.0600 | %0.33 / %0.33 / %0.37 |
| Duvardan dönen dalga | `\|u\| = 2·\|cos(k·d)\|: 2 at the wall, 0 a quarter wave before it` | crest.waveHeight, 6.00 s | 2.0000 | 2.0143 | 0.0143 | 0.1000 | %0.71 / %0.71 / %0.94 |
|  |  | still.waveHeight, 6.00 s | 0.0000 | 0.0172 | 0.0172 | 0.1000 | 0.0172 / 0.0172 / 0.0174 |
| Sığ suya geçen dalga | `\|u₂\| = 2·c₂/(c₁ + c₂)` | there.waveHeight, 7.00 s | 0.6667 | 0.6634 | 0.0033 | 0.0500 | %0.50 / %0.50 / %0.14 |
| Çift yarıkta girişim | `u = (k/2)·\|∫ w·H₀(k·r) ds\|, with w from (k/2)·∫ w·H₀ ds = 1 in the slits` | y250.waveHeight, 3.50 s | 0.4961 | 0.4936 | 0.0024 | 0.0300 | %0.49 / %0.49 / %1.64 |
|  |  | y335.waveHeight, 3.50 s | 0.0409 | 0.0347 | 0.0062 | 0.0300 | %15.14 / %15.14 / %3.46 |
|  |  | y410.waveHeight, 3.50 s | 0.3762 | 0.3804 | 0.0042 | 0.0300 | %1.11 / %1.11 / %0.90 |
| Tek yarıkta kırınım | `u = (k/2)·\|∫ w·H₀(k·r) ds\|, with w from (k/2)·∫ w·H₀ ds = 1 in the slits` | y250.waveHeight, 3.50 s | 0.9217 | 0.9044 | 0.0173 | 0.0461 | %1.88 / %1.88 / %0.49 |
|  |  | y330.waveHeight, 3.50 s | 0.4862 | 0.4785 | 0.0077 | 0.0300 | %1.58 / %1.58 / %0.24 |
|  |  | y387.waveHeight, 3.50 s | 0.1839 | 0.1816 | 0.0023 | 0.0300 | %1.27 / %1.27 / %0.36 |
| Makarada 3 kg ve 2 kg | `a = g·(m₁ − m₂)/(m₁ + m₂), T = 2·m₁·m₂·g/(m₁ + m₂)` | light.vy, 1.00 s | 1.9620 | 1.9620 | 0.0000 | 0.0196 | %0.00 / %0.00 / %0.00 |
|  |  | heavy.awayY, 1.00 s | -0.9810 | -0.9820 | 0.0010 | 0.0098 | %0.21 / %0.10 / %0.05 |
|  |  | rope.tension, 1.00 s | 23.5440 | 23.5440 | 0.0000 | 0.2354 | %0.00 / %0.00 / %0.00 |
| 1 kg, masadaki 2 kg'ı çeker, μ = 0,2 | `a = g·(m₂ − μ·m₁)/(m₁ + m₂)` | slides.vx, 1.00 s | 1.9620 | 1.9611 | 0.0009 | 0.0196 | %0.05 / %0.05 / %0.05 |
|  |  | falls.awayY, 1.00 s | -0.9810 | -0.9816 | 0.0006 | 0.0098 | %0.17 / %0.06 / %0.01 |
|  |  | rope.tension, 1.00 s | 7.8480 | 7.8494 | 0.0014 | 0.0785 | %0.02 / %0.02 / %0.02 |
| Sürtünmeli menteşede duran çark | `I = m·r²/2, ω = ω₀ − M·t/I` | pin.hingeSpeed, 2.00 s | 6.0000 | 6.0000 | 0.0000 | 0.0600 | %0.00 / %0.00 / %0.00 |
|  |  | wheel.angleNow, 2.00 s | 916.7325 | 916.6131 | 0.1194 | 9.1673 | %0.03 / %0.01 / %0.01 |
|  |  | wheel.spinNow, 6.00 s | 0.0000 | 0.0000 | 0.0000 | 0.0020 | 0.0000 / 0.0000 / 0.0000 |
| Ucundan menteşeli tahta salınır | `T = 2π·√(I/(m·g·d)), I = m·(a² + b²)/12 + m·d²` | pin.hingeAngle, 0.37 s | 5.0882 | 5.0995 | 0.0113 | 0.0509 | %0.44 / %0.22 / %0.11 |
|  |  | pin.hingeAngle, 0.72 s | 10.0000 | 9.9999 | 0.0001 | 0.1000 | %0.00 / %0.00 / %0.00 |
|  |  | pin.hingeAngle, 1.45 s | 0.0000 | 0.0001 | 0.0001 | 0.1000 | 0.0002 / 0.0001 / 0.0001 |
| Motor bir çarkı hızına çıkarır | `ω = M·t/I, until ω is that of the motor` | wheel.spinNow, 2.00 s | 2.0000 | 2.0000 | 0.0000 | 0.0200 | %0.00 / %0.00 / %0.00 |
|  |  | pin.hingeTorque, 2.00 s | 0.2500 | 0.2500 | 0.0000 | 0.0025 | %0.00 / %0.00 / %0.00 |
|  |  | wheel.spinNow, 7.00 s | 5.0000 | 5.0000 | 0.0000 | 0.0500 | %0.00 / %0.00 / %0.00 |
| Motorun torku kolu bu açıda tutar | `M = m·g·d·cos α` | arm.angleNow, 1.00 s | 0.0000 | 0.0002 | 0.0002 | 0.1000 | 0.0010 / 0.0002 / 0.0001 |
|  |  | pin.hingeTorque, 1.00 s | -5.8860 | -5.8860 | 0.0000 | 0.0589 | %0.00 / %0.00 / %0.00 |
| 20 ve 40 dişli çarklar | `α₁ = M/(I₁ + I₂·(z₁/z₂)²), ω₂ = −ω₁·z₁/z₂` | small.spinNow, 1.00 s | 10.0000 | 10.0000 | 0.0000 | 0.1000 | %0.00 / %0.00 / %0.00 |
|  |  | large.spinNow, 1.00 s | -5.0000 | -5.0000 | 0.0000 | 0.0500 | %0.00 / %0.00 / %0.00 |
| Suda 600 kg/m³ tahta | `under = ρ/ρ_fluid, F = m·g` | wood.under, 12.00 s | 0.6000 | 0.5999 | 0.0001 | 0.0060 | %0.02 / %0.02 / %0.02 |
|  |  | wood.awayY, 12.00 s | -0.0400 | -0.0400 | 0.0000 | 0.0040 | %0.09 / %0.09 / %0.09 |
|  |  | wood.buoyancy, 12.00 s | 188.3520 | 188.3213 | 0.0307 | 1.8835 | %0.02 / %0.02 / %0.02 |
| 800'lük yağ ile 1000'lik su arasında 900 kg/m³ | `ρ·h = ρ₁·h₁ + ρ₂·h₂` | block.awayY, 20.00 s | -0.5000 | -0.5000 | 0.0000 | 0.0080 | %0.00 / %0.00 / %0.00 |
|  |  | block.under, 20.00 s | 1.0000 | 1.0000 | 0.0000 | 0.0020 | %0.00 / %0.00 / %0.00 |
| 2700 kg/m³ batar, dirençsiz | `a = g·(1 − ρ_fluid/ρ)` | ball.speed, 1.00 s | 6.1767 | 6.1767 | 0.0000 | 0.0618 | %0.00 / %0.00 / %0.00 |
| 2000 kg/m³ limit hızda | `½·ρ_fluid·C·2r·v² = (ρ − ρ_fluid)·π·r²·g` | ball.speed, 4.00 s | 2.4827 | 2.4835 | 0.0008 | 0.0248 | %0.13 / %0.03 / %0.02 |
| Suda salınma, dirençsiz | `ω² = ρ_fluid·g/(ρ·h)` | block.awayY, 0.23 s | -0.1005 | -0.1009 | 0.0004 | 0.0020 | %0.73 / %0.36 / %0.18 |
|  |  | block.awayY, 2.02 s | -0.0987 | -0.0990 | 0.0004 | 0.0039 | %0.75 / %0.37 / %0.19 |
| Çift sarkaç enerjisini korur | `E stays: 2·m·g·h at the start` | scene.energy, 5.00 s | 78.4800 | 77.3852 | 1.0948 | 4.4145 | %2.71 / %1.40 / %0.71 |

## Kanıtlamadıkları

- Yalnızca iki boyutlu katı cisimler, çubuk, ip, yay, makara, sıvı, çekim, ışın ve su dalgası sınandı. Listede olmayan mekanik için bir şey söylemezler.
- Çift sarkaçta yalnız enerji karşılaştırıldı; kaotik yörünge karşılaştırılmadı.
- Üst üste kutular ve domino `scenes.test.ts` ile `chains.test.ts` içindedir; analitik karşılıkları yoktur, kararlılık sınanır.
- Elde gerçek S Pen ile yapılan deney ve kurulu APK'daki süre ölçülmedi.

## Yeniden çalıştırma

`pnpm exec vitest run excalidraw-app/scenes/capabilities.test.ts`
