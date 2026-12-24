# Motorun yetenekleri

Asıl liste koddadır (`scenes/capabilities.ts`) ve ajanlar onu `get_engine_capabilities` ile okur. Bu tablo oradan üretildi; ayrılırlarsa kod doğrudur. Sınırlar kodda İngilizcedir ve olduğu gibi alınmıştır.

| Mekanik | Kimlik | Durum | Sınırlar |
| --- | --- | --- | --- |
| Yerçekimi ve hareket | `gravity` | Doğrulandı | Gravity is the same everywhere in a scene; bodies don't attract each other. What falls 500 m away from everything is stopped and told as `gone`. An ellipse that is no circle has eight corners. Mass: `mass` in kg, or else `density` (kg/m³) × area × `depth` (0.1 m if not given), or else `weight` (kg/m² of the drawing). |
| Çarpışmalar | `collision` | Doğrulandı | Of two surfaces the greater bounce counts. Slower than 0.1 m/s nothing bounces. Surfaces may stay up to 3 mm apart. |
| Kuru sürtünme | `friction` | Doğrulandı | Of two surfaces √(μ₁·μ₂) counts; if only one is set, that one. `frictionForce` and `normalForce` are summed over everything that is touched. |
| Yuvarlanma | `rolling` | Doğrulandı | Discs: I = m·r²/2. There are no rings, no spheres and no rolling resistance. |
| Serbest dönen çubuklar | `rod` | Doğrulandı | A rod has no mass, and turns with what hangs on it. Chains lose energy: a double pendulum about 1 J of 44 in 5 s. |
| İpler | `rope` | Doğrulandı | A rope is straight from end to end: it goes around nothing; over a wheel it is a `pulley`. |
| Sabit makara ve Atwood düzeneği | `pulley` | Doğrulandı | The wheel stays where it is, has no mass and no friction, and doesn't turn. The rope never gets slack: it holds the sum of both sides as it was drawn. A body has to stay below its side of the wheel. No movable pulleys, and one wheel for each rope. |
| Yaylar | `spring` | Doğrulandı | Hooke's law at every length; it pulls at the middle of a body. Its length at rest is that of the drawing. |
| Menteşeler, serbest ya da sürtünmeli | `hinge` | Doğrulandı | It holds the upper two bodies it lies on to each other, or the only one to the page. Two bodies it holds don't collide. Its friction is a constant torque, the same at rest and in motion; it has no stops. |
| Motorlar | `motor` | Doğrulandı | It gives all its torque until it has its speed, and then what it takes to keep it: no curve of speed and torque, no electricity. `motorSpeed` 0 is a brake; without the property there is no motor. With a motor `hingeFriction` isn't asked for. |
| Dişliler | `gear` | Doğrulandı | ω₁·z₁ = −ω₂·z₂ by the numbers of teeth, whatever the sizes are. The teeth aren't drawn, don't break and lose nothing. Outer gears with fixed axes: no racks, no inner gears, no planets, no belts. |
| Hızla artan direnç | `drag` | Doğrulandı | F = −c·v − k·v²: `drag` is c and `dragSquared` is k = ½·ρ·C·A, given by you, not found from size or shape. In a `fluid` they are. It doesn't slow turning, and there is no wind. |
| Uzaktan etki: kütle çekimi ve yükler | `attraction` | Doğrulandı | Point masses and point charges in their middles, by 1/r²; nearer than 5 cm it grows no more. For orbits set gravity to 0. `pulls` is G·M: what has none doesn't move the others. Charges don't move within a body, and no magnetic field is reckoned. |
| Sıvı, gaz ve kaldırma kuvveti | `fluid` | Doğrulandı | The surface stays where it is drawn: it doesn't rise when something dips in, and nothing flows or mixes. Lay liquids on top of each other, not over each other: where two overlap, both push. Drag is ½·ρ·C·A·v² with C = `resistance`; `calming` is a number for what waves take, no law. The water that moves along with a body (added mass) and pressure at a point are not reckoned. A body without `density`, `mass` or `weight` is of oak (710 kg/m³) where there is a fluid. |
| Sabit kuvvet ve tork | `force` | Doğrulandı | At the middle of the body, in the directions of the canvas. |
| Canlandırma | `animation` | Doğrulandı | It shows what somebody told it to; it reckons no biology, chemistry or physics. What moves by steps isn't a body: nothing falls on it or bounces off it. A shape doesn't become another shape; a group fades and changes color as a whole. Up to 60 steps for a thing. |
| Işık: ayna, cam, prizma, mercek | `optics` | Doğrulandı | Rays only: no interference, diffraction or polarization. `lens` is an ideal thin lens (paraxial); draw `glass` with curved edges for a real one, with its aberration. Ellipses and arcs of circles are exact; of other curves the edge between two points is flat, with its direction blended. White light is 9 wavelengths; dispersion is by Cauchy's formula from the index and Abbe number. Up to 300 bounces of a ray and 6000 pieces in all; light below 0.4 % is let go. `incomplete` says when that was too few. |
| Su dalgaları: girişim, kırınım, kırılma | `wave` | Doğrulandı | u_tt = c²·∇²u on a grid of up to 200 cells along the longer side; edges take waves in, barriers throw them back. A wave shorter than 7 cells runs too slowly: `tooShort` in the state says so. The amplitude of a point is meant a wavelength away from it. Up to 2 tanks in a scene; a tank isn't moved or turned. One speed for all frequencies: no dispersion, no breaking, nothing floats on it. Beside exact solutions it is about 1 to 3 % off where waves are high; where they put each other out, by up to 0.02 of the source's amplitude. |
| Telde dalga | `wave_on_string` | Doğrulandı | u_tt + 2·d·u_t = c²·u_xx at 241 places, for small swings: the string doesn't get longer or tighter. Its speed is given, not reckoned from tension and mass: c = √(T/μ) is for a formula. One speed for all of a string. A gauge measures the nearest string within 120 units, in cm. Up to 8 strings in a scene. Sharp bends of a plucked string come with small ripples. |
| Elektrik devreleri | `circuit` | Doğrulandı | Kirchhoff's laws, solved anew each step; capacitors by the trapezoidal rule. No coils, no alternating current, no diodes. Wires join where one ends within 14 units of a part or of another wire; two that only cross don't touch. `loose` in the state tells ends that touch nothing. A wire has 0.00001 Ω, so a battery that is shorted gives a very large current, told as `shorted`. A lamp keeps its resistance, however hot. Parts stay where they were drawn. Up to 60 parts and 150 wires. `amperes`, `voltage` and `watts` are sizes; only of a battery, a capacitor and a voltmeter they have a sign. |
| Etkileşimli alıştırmalar | `exercise` | Fizik değil | No physics in it. `script` of run_scene_test uses it. |
| Formüller ve alanlar | `formula` | Fizik değil | It shows what a formula says and simulates nothing: `analytical_visualization`. |
| HTML sayfaları | `html` | Fizik değil | Kept apart: it can't be measured, stepped or seen by tools. |
| Cetvel ve açıölçer | `measuring_tools` | Fizik değil | They measure the drawing at 100 units for each metre, between points: not along a curve, and nothing is pushed by them. An angle is 0° to 180°, whichever way round. |
| Kenarlarda duvar | `walls` | Doğrulandı | All four edges or none. Without them a body that leaves goes on until it is 500 m away. |
| Işık ve ısı özellikleri olan malzemeler | `material` | Yok | A material is only its density, friction and bounce so far. |
| Yüklerin alan çizgileri | `electric_field` | Yok | Only the forces between charges, see `attraction`. |
| Mıknatıs ve indüksiyon | `magnetism` | Yok | No solver. |
| Isı ve gazlar | `thermodynamics` | Yok | No solver. |

"Fizik değil" olanlar çalışır ama doğa yasası hesaplamaz. "Yok" olan yalnızca çizilebilir ya da formülle gösterilebilir, ve öyle adlandırılmalıdır.

## Ajanlar için araçlar

- `get_engine_capabilities`: mekanikler ve çözücü durumu tek yanıtta. İstenen `get_supported_mechanisms` ve `get_solver_status` ayrı araç yapılmadı, bunun içindedir.
- `get_validation_results`: deneyleri sunucuda ya da cihazda yeniden oynatır.
- `start_live_test`, `stop_live_test`, `replay_test`, `get_test_progress`, `focus_scene`, `get_active_scene`.
