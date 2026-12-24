# Motorun yetenekleri

Asıl liste koddadır (`scenes/capabilities.ts`) ve ajanlar onu `get_engine_capabilities` ile okur. Bu tablo oradan üretildi; ayrılırlarsa kod doğrudur. Sınırlar kodda İngilizcedir ve olduğu gibi alınmıştır.

| Mekanik | Kimlik | Durum | Sınırlar |
| --- | --- | --- | --- |
| Yerçekimi ve hareket | `gravity` | Doğrulandı | Gravity is the same everywhere in a scene; bodies don't attract each other. What falls 500 m away from everything is stopped and told as `gone`. An ellipse that is no circle has eight corners. |
| Çarpışmalar | `collision` | Doğrulandı | Of two surfaces the greater bounce counts. Slower than 0.1 m/s nothing bounces. Surfaces may stay up to 3 mm apart. |
| Kuru sürtünme | `friction` | Doğrulandı | Of two surfaces √(μ₁·μ₂) counts; if only one is set, that one. `frictionForce` and `normalForce` are summed over everything that is touched. |
| Yuvarlanma | `rolling` | Doğrulandı | Discs: I = m·r²/2. There are no rings, no spheres and no rolling resistance. |
| Serbest dönen çubuklar | `rod` | Doğrulandı | A rod has no mass, and turns with what hangs on it. Chains lose energy: a double pendulum about 1 J of 44 in 5 s. |
| İpler | `rope` | Doğrulandı | A rope is straight from end to end: it goes over no pulley and around nothing. |
| Yaylar | `spring` | Doğrulandı | Hooke's law at every length; it pulls at the middle of a body. Its length at rest is that of the drawing. |
| Hızla artan direnç | `drag` | Doğrulandı | F = −c·v only; not v², and not from size or shape. |
| Sabit kuvvet ve tork | `force` | Doğrulandı | At the middle of the body, in the directions of the canvas. |
| Etkileşimli alıştırmalar | `exercise` | Fizik değil | No physics in it. `script` of run_scene_test uses it. |
| Formüller ve alanlar | `formula` | Fizik değil | It shows what a formula says and simulates nothing: `analytical_visualization`. |
| HTML sayfaları | `html` | Fizik değil | Kept apart: it can't be measured, stepped or seen by tools. |
| Makara ve Atwood düzeneği | `pulley` | Yok | A rope can't go over anything yet. |
| Motor, dişli, sürtünmeli menteşe | `motor` | Yok | Only rods that turn freely. |
| Yoğunluğu olan malzemeler | `material` | Yok | `weight` is kg per m² of the drawing, not a density. |
| Kaldırma kuvveti ve sıvılar | `fluid` | Yok | Nothing floats: a closed shape is empty. |
| Zaman çizelgesi ve ana kareler | `animation` | Yok | Things move by physics, hands or formulas only. |
| Işın, ayna, mercek | `optics` | Yok | Drawn rays are lines and don't bend. |
| Ortamda ilerleyen dalgalar | `wave` | Yok | Fields show formulas; no wave equation is solved. |
| Yükler ve devreler | `electricity` | Yok | No solver. |
| Mıknatıs ve indüksiyon | `magnetism` | Yok | No solver. |
| Isı ve gazlar | `thermodynamics` | Yok | No solver. |

"Fizik değil" olanlar çalışır ama doğa yasası hesaplamaz. "Yok" olan yalnızca çizilebilir ya da formülle gösterilebilir, ve öyle adlandırılmalıdır.

## Ajanlar için araçlar

- `get_engine_capabilities`: mekanikler ve çözücü durumu tek yanıtta. İstenen `get_supported_mechanisms` ve `get_solver_status` ayrı araç yapılmadı, bunun içindedir.
- `get_validation_results`: deneyleri sunucuda ya da cihazda yeniden oynatır.
- `start_live_test`, `stop_live_test`, `replay_test`, `get_test_progress`, `focus_scene`, `get_active_scene`.
