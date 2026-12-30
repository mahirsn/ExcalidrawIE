/**
 * What the engine can really do, for whoever has to decide what to build
 * with it: people, tests, agents. A new mechanism is a new entry here, and
 * agents find it by themselves. What isn't there yet is listed as well, so
 * that nobody takes a drawing moved by formulas for it.
 */
import { VECTORS, PROPERTIES } from "./properties";
import { EXPERIMENTS } from "./validations";

export const VERSION = "1.0";

export type Capability = {
  id: string;
  name: { en: string; tr: string };
  implemented: boolean;
  /** it works, but has no experiment with a known outcome yet */
  experimental: boolean;
  solver:
    | "rigid_body"
    | "timeline"
    | "ray_tracing"
    | "wave_equation"
    | "circuit"
    | "molecular_dynamics"
    | "enthalpy"
    | "formula"
    | "interaction"
    | "sandbox"
    | null;
  /** what is drawn for it */
  elements: string[];
  /** of properties.ts; those of the mechanism alone */
  properties: string[];
  measurements: string[];
  interactions: string[];
  limitations: string[];
};

const HANDS = ["drag a body", "throw it"];

const there = (
  id: string,
  name: Capability["name"],
  given: Partial<Capability>,
): Capability => ({
  ...{ id, name, implemented: true, solver: "rigid_body" as const },
  ...{ elements: [], properties: [], measurements: [], interactions: HANDS },
  limitations: [],
  ...given,
  experimental: !EXPERIMENTS.some(({ mechanism }) => mechanism === id),
});
const planned = (
  id: string,
  en: string,
  tr: string,
  limitation: string,
): Capability => ({
  ...{ id, name: { en, tr }, implemented: false, experimental: false },
  ...{ solver: null, elements: [], properties: [], measurements: [] },
  interactions: [],
  limitations: [limitation],
});

const BODIES = ["ellipse", "rectangle", "diamond", "closed freedraw circle"];

export const CAPABILITIES: readonly Capability[] = [
  there(
    "gravity",
    { en: "Gravity and motion", tr: "Yerçekimi ve hareket" },
    {
      elements: BODIES,
      properties: [
        ...["gravity", "gravityAngle", "startSpeed", "startAngle"],
        ...["startSpeedX", "startSpeedY", "startSpin", "mass"],
        ...["density", "depth"],
      ],
      measurements: [
        ...["speed", "vx", "vy", "acceleration", "awayX", "awayY"],
        ...["displacement", "distance", "spinNow", "angleNow", "momentum"],
        ...["kinetic", "potential", "energy", "weightForce", "netForce"],
        "densityNow",
      ],
      limitations: [
        "Gravity is the same everywhere in a scene; bodies don't attract each other.",
        "What falls 500 m away from everything is stopped and told as `gone`.",
        "An ellipse that is no circle has eight corners.",
        "Mass: `mass` in kg, or else `density` (kg/m³) × area × `depth` (0.1 m if not given), or else `weight` (kg/m² of the drawing).",
      ],
    },
  ),
  there(
    "collision",
    { en: "Collisions", tr: "Çarpışmalar" },
    {
      elements: BODIES,
      properties: ["bounce", "collides", "mass"],
      measurements: ["momentum", "normalForce", "kinetic"],
      limitations: [
        "Of two surfaces the greater bounce counts.",
        "Slower than 0.1 m/s nothing bounces.",
        "Surfaces may stay up to 3 mm apart. A line that turns by less than 15° at a point counts as a curve: a ball that rolls along it loses no speed there.",
      ],
    },
  ),
  there(
    "friction",
    { en: "Dry friction", tr: "Kuru sürtünme" },
    {
      elements: [...BODIES, "line"],
      properties: ["friction", "staticFriction", "hasFriction"],
      measurements: ["frictionForce", "normalForce"],
      limitations: [
        "Of two surfaces √(μ₁·μ₂) counts; if only one is set, that one.",
        "`frictionForce` and `normalForce` are summed over everything that is touched.",
      ],
    },
  ),
  there(
    "rolling",
    { en: "Rolling", tr: "Yuvarlanma" },
    {
      elements: ["ellipse"],
      properties: ["friction"],
      measurements: ["spinNow", "speed"],
      limitations: [
        "Discs: I = m·r²/2. There are no rings, no spheres and no rolling resistance.",
      ],
    },
  ),
  there(
    "rod",
    { en: "Rods that turn freely", tr: "Serbest dönen çubuklar" },
    {
      elements: ["line from one body to another, or to what stays"],
      properties: ["length", "tilt", "direction"],
      measurements: ["linkLength", "tension"],
      limitations: [
        "A rod has no mass, and turns with what hangs on it.",
        "Chains lose energy: a double pendulum about 1 J of 44 in 5 s.",
      ],
    },
  ),
  there(
    "rope",
    { en: "Ropes", tr: "İpler" },
    {
      elements: ["line with behaves: rope, and fixed: where it is fixed"],
      properties: ["length"],
      measurements: ["linkLength", "tension"],
      limitations: [
        "It has no mass: it lies on things without pressing on them, and what hangs on it isn't turned aside by an edge.",
        "A slack rope hangs and lies on things, but what it pulls is pulled straight from hold to hold; over a wheel it is a `pulley`.",
      ],
    },
  ),
  there(
    "pulley",
    { en: "Fixed pulleys", tr: "Sabit makara ve Atwood düzeneği" },
    {
      elements: [
        "line of 3 or more points from one body to another that passes the edge of a circle",
      ],
      measurements: ["tension", "linkLength"],
      limitations: [
        "The wheel stays where it is, has no mass and no friction, and doesn't turn.",
        "The rope never gets slack: it holds the sum of both sides as it was drawn. A body has to stay below its side of the wheel.",
        "No movable pulleys, and one wheel for each rope.",
      ],
    },
  ),
  there(
    "spring",
    { en: "Springs", tr: "Yaylar" },
    {
      elements: ["zigzag line", "line with behaves: spring"],
      properties: ["stiffness", "damping"],
      measurements: ["linkLength", "tension"],
      limitations: [
        "Hooke's law at every length; it pulls at the middle of a body.",
        "Its length at rest is that of the drawing.",
      ],
    },
  ),
  there(
    "hinge",
    {
      en: "Hinges, free or with friction",
      tr: "Menteşeler, serbest ya da sürtünmeli",
    },
    {
      elements: ["a small shape with behaves: hinge, on top of what it holds"],
      properties: ["hingeFriction", "hingeDamping"],
      measurements: ["hingeAngle", "hingeSpeed", "hingeTorque"],
      limitations: [
        "It holds the upper two bodies it lies on to each other, or the only one to the page. Two bodies it holds don't collide.",
        "Its friction is a constant torque, the same at rest and in motion; `hingeDamping` goes with the speed, as oil does. It has no stops.",
      ],
    },
  ),
  there(
    "motor",
    { en: "Motors", tr: "Motorlar" },
    {
      elements: ["a hinge with `motorSpeed`"],
      properties: ["motorSpeed", "motorTorque"],
      measurements: ["hingeSpeed", "hingeTorque", "spinNow"],
      limitations: [
        "It gives all its torque until it has its speed, and then what it takes to keep it: no curve of speed and torque, no electricity.",
        "`motorSpeed` 0 is a brake; without the property there is no motor. With a motor `hingeFriction` isn't asked for.",
      ],
    },
  ),
  there(
    "gear",
    { en: "Gears", tr: "Dişliler" },
    {
      elements: [
        "two circles with `teeth` that touch, each on a hinge to the page",
      ],
      measurements: ["spinNow", "hingeAngle", "hingeSpeed"],
      limitations: [
        "ω₁·z₁ = −ω₂·z₂ by the numbers of teeth, whatever the sizes are. The teeth aren't drawn, don't break and lose nothing.",
        "Outer gears with fixed axes: no racks, no inner gears, no planets, no belts.",
      ],
    },
  ),
  there(
    "drag",
    { en: "Drag that grows with speed", tr: "Hızla artan direnç" },
    {
      elements: BODIES,
      properties: ["drag", "dragSquared"],
      measurements: ["speed"],
      limitations: [
        "F = −c·v − k·v²: `drag` is c and `dragSquared` is k = ½·ρ·C·A, given by you, not found from size or shape. In a `fluid` they are.",
        "It doesn't slow turning, and there is no wind.",
      ],
    },
  ),
  there(
    "attraction",
    {
      en: "Masses and charges that act from afar",
      tr: "Uzaktan etki: kütle çekimi ve yükler",
    },
    {
      elements: BODIES,
      properties: ["pulls", "charge"],
      measurements: ["pullForce", "potential", "energy", "speed"],
      limitations: [
        "Point masses and point charges in their middles, by 1/r²; nearer than 5 cm it grows no more.",
        "For orbits set gravity to 0. `pulls` is G·M: what has none doesn't move the others.",
        "Charges don't move within a body, and moving ones make no magnetic field: see `field` for one that is given.",
      ],
    },
  ),
  there(
    "magnets",
    { en: "Magnets, compasses and wires", tr: "Mıknatıs, pusula ve akım teli" },
    {
      elements: [
        "things with `magnet`: a bar with two poles; a small one on a hinge is a compass",
        "things with `current`: a wire that comes out of the page",
        "behaves: field with `magneticX` and `magneticY`, for a field in the page as that of the Earth",
      ],
      properties: ["magnet", "current", "magneticX", "magneticY"],
      measurements: ["magnetNow", "pullForce", "angleNow", "potential"],
      interactions: [
        "`fieldLines` of a scene draws needles that point as the field does",
      ],
      limitations: [
        "Two poles, 5/6 of the length apart, by 1/r²: right from outside, while within a magnet the field is not that of a real one. Nearer than 5 cm it grows no more.",
        "A positive `magnet` has its north at the right end, or at the upper one of what is higher than wide.",
        "A wire is infinitely long and straight: B = μ₀·I/(2π·r). Two of them push each other over `depth` metres, 0.1 by default; a wire and a magnet with the force of the whole wire.",
        "Moments are as large as a drawing needs: a real bar has about 1 A·m², and is some centimetres long.",
        "Iron isn't drawn to a magnet, nothing is induced, and charges don't feel a field that lies in the page: it would push them out of it.",
        "The energy of a body counts magnets among each other, not wires or zones.",
      ],
    },
  ),
  there(
    "fluid",
    { en: "Liquids, gases and buoyancy", tr: "Sıvı, gaz ve kaldırma kuvveti" },
    {
      elements: ["rectangle, diamond or ellipse with behaves: fluid"],
      properties: ["density", "depth", "resistance", "calming"],
      measurements: ["buoyancy", "under", "densityNow"],
      limitations: [
        "The surface stays where it is drawn: it doesn't rise when something dips in, and nothing flows or mixes, unless it has `flows` (see `flow`). Lay liquids on top of each other, not over each other: where two overlap, both push.",
        "Drag is ½·ρ·C·A·v² with C = `resistance`; `calming` is a number for what waves take, no law. The water that moves along with a body (added mass) and pressure at a point are not reckoned.",
        "A body without `density`, `mass` or `weight` is of oak (710 kg/m³) where there is a fluid.",
      ],
    },
  ),
  there(
    "flow",
    { en: "Liquids that flow", tr: "Akan sıvılar" },
    {
      elements: [
        "a liquid (behaves: fluid, or matter in state liquid) with `physics.flows`: true",
      ],
      properties: ["density"],
      measurements: ["liquidMass", "liquidLeft", "buoyancy", "under"],
      limitations: [
        "It is held by lines and shapes that stay and by bodies that move, as a cup of glued lines on a hinge. Without walls it runs away; what falls 1 m beyond the drawing is counted as spilled out.",
        "Up to 1600 grains on a grid (Euler's equations, incompressible, two dimensions times the depth): a surface is as fine as a grain. Surface tension, viscosity, air and the weight of a liquid on its vessel are not reckoned.",
        "Liquids that are both `polar` by their matter, or both not, mix where they are stirred; others part by their density. A body is held up by what stands beside it, so a hollow thing doesn't float as a boat.",
        "Heat goes through what it touches where it is now, and a heater or a thermometer meets it there; all of one liquid is as warm. What freezes or boils away still flows as if it were all liquid. A heap dissolves once the liquid gets to it, and what flows is stirred by that; the liquid gets no denser by what it holds. Waves still take it to be where it was drawn.",
      ],
    },
  ),
  there(
    "force",
    { en: "A constant force or torque", tr: "Sabit kuvvet ve tork" },
    {
      elements: BODIES,
      properties: ["forceX", "forceY", "torque"],
      measurements: ["netForce", "acceleration", "spinNow"],
      limitations: [
        "At the middle of the body, in the directions of the canvas.",
      ],
    },
  ),
  there(
    "animation",
    { en: "Animation", tr: "Canlandırma" },
    {
      solver: "timeline",
      elements: ["any, and groups, with `animation`"],
      measurements: ["x", "y", "opacity", "poseAngle", "poseScale"],
      interactions: ["go to any moment", "stages", "speed", "loop"],
      limitations: [
        "It shows what somebody told it to; it reckons no biology, chemistry or physics.",
        "What moves by steps isn't a body: nothing falls on it or bounces off it.",
        "A shape doesn't become another shape; a group fades and changes color as a whole.",
        "Up to 60 steps for a thing.",
      ],
    },
  ),
  there(
    "optics",
    {
      en: "Light: mirrors, glass, prisms, lenses",
      tr: "Işık: ayna, cam, prizma, mercek",
    },
    {
      solver: "ray_tracing",
      elements: [
        "any, with `optics`; glass has to be a closed shape, or lines of one group whose ends meet",
      ],
      properties: [
        ...["rays", "spread", "aim", "beam", "wavelength", "lightIntensity"],
        ...["refractiveIndex", "abbe", "absorbs", "focal", "reflects"],
        ...["passes", "shining"],
      ],
      measurements: [
        ...["objectDistance", "imageDistance", "magnification", "imageBlur"],
        ...["leavesAt", "turnedBy", "received"],
      ],
      interactions: ["drag a source, mirror, glass, lens or screen"],
      limitations: [
        "Rays only: no interference, diffraction or polarization.",
        "`lens` is an ideal thin lens (paraxial); draw `glass` with curved edges for a real one, with its aberration.",
        "The image of an `object` is where a narrow bundle near the middle of the lens or mirror meets; `blur` says how far the light of the whole opening misses it. Its light isn't measured by screens.",
        "Ellipses and arcs of circles are exact; of other curves the edge between two points is flat, with its direction blended.",
        "White light is 9 wavelengths; dispersion is by Cauchy's formula from the index and Abbe number.",
        "Up to 300 bounces of a ray and 6000 pieces in all; light below 0.4 % is let go. `incomplete` says when that was too few.",
      ],
    },
  ),
  there(
    "wave",
    {
      en: "Waves on water: interference, diffraction, refraction",
      tr: "Su dalgaları: girişim, kırınım, kırılma",
    },
    {
      solver: "wave_equation",
      elements: [
        "a rectangle as tank, seen from above; in it any others, with `wave`",
      ],
      properties: [
        ...["waveSpeed", "waveDamping"],
        ...["waveFrequency", "waveAmplitude", "wavePhase"],
      ],
      measurements: ["waveNow", "waveHeight", "waterWavelength"],
      interactions: ["drag a source, a barrier or a gauge while waves run"],
      limitations: [
        "u_tt = c²·∇²u on a grid of up to 200 cells along the longer side; edges take waves in, barriers throw them back.",
        "A wave shorter than 7 cells runs too slowly: `tooShort` in the state says so.",
        "The amplitude of a point is meant a wavelength away from it. Up to 2 tanks in a scene; a tank isn't moved or turned.",
        "One speed for all frequencies: no dispersion, no breaking, nothing floats on it.",
        "Beside exact solutions it is about 1 to 3 % off where waves are high; where they put each other out, by up to 0.02 of the source's amplitude.",
      ],
    },
  ),
  there(
    "wave_on_string",
    { en: "Waves on a string", tr: "Telde dalga" },
    {
      solver: "wave_equation",
      elements: [
        "a line whose `wave` is a string: its first point is swung; bends in it are how it is plucked",
      ],
      properties: ["waveSpeed", "waveFrequency", "waveSwing", "waveDamping"],
      measurements: ["waveNow", "waveHeight", "waterWavelength"],
      interactions: ["drag a gauge along the string while waves run"],
      limitations: [
        "u_tt + 2·d·u_t = c²·u_xx at 241 places, for small swings: the string doesn't get longer or tighter.",
        "Its speed is given, not reckoned from tension and mass: c = √(T/μ) is for a formula. One speed for all of a string.",
        "A gauge measures the nearest string within 120 units, in cm. Up to 8 strings in a scene.",
        "Sharp bends of a plucked string come with small ripples.",
      ],
    },
  ),
  there(
    "field",
    {
      en: "Electric and magnetic fields",
      tr: "Elektrik ve manyetik alanlar",
    },
    {
      elements: [
        "rectangle, diamond or ellipse with behaves: field, for a field that is the same all over it",
        "things with `charge`, for the field they make",
      ],
      properties: ["magnetic", "electricX", "electricY", "charge"],
      measurements: ["fieldNow", "voltNow", "magneticNow"],
      interactions: ["`fieldLines` and `potentials` of a scene draw them"],
      limitations: [
        "F = q·(E + v×B) on the middle of a body, turned exactly in each step, so a magnetic field never gives energy. A zone ends at once at its edge.",
        "`magnetic` is positive out of the page: a positive charge then goes round clockwise. r = m·v/(q·B), so what is as large as a drawing needs far more tesla than any real magnet, or little mass and much charge.",
        "`potential` and `energy` of a body leave out what a zone would add; `voltNow` is that of charges alone.",
        "Lines are those of point charges in space, cut by the page; how many there are goes with the charge, how dense they lie is no measure.",
        "At least one thing of the scene has to be a body that moves. To keep a charge where a hand puts it, give it gravity 0, mass 10 and drag 1000.",
        "No waves, no radiation, no relativity, and moving charges make no magnetic field; for magnets and wires see `magnets`.",
      ],
    },
  ),
  there(
    "phase_change",
    {
      en: "Heat, melting and boiling",
      tr: "Isı, erime ve kaynama",
    },
    {
      solver: "enthalpy",
      elements: [
        "shapes with `heat` body (of a `substance`), heater (it heats what it touches), thermometer (tells of what its lower end is on), a closed shape with `heat` room, that keeps the steam of what is in it, and a line with `heat` rod between two bodies",
      ],
      properties: [
        ...["weight", "startCelsius", "loses"],
        ...["heatPower", "heating", "conducts", "dries"],
      ],
      measurements: [
        ...["celsius", "molten", "steam", "heatEnergy"],
        ...["remains", "gaveOff", "condensed", "steamWithin"],
      ],
      limitations: [
        "A body is as warm in its middle as at its edge: no warmth spreads within it. A chain of bodies that touch shows that.",
        "Bodies that touch, by the boxes around them, exchange 100 W/K for each metre along which they do; 100 units are 1 m.",
        "With `steams` 1 (what a liquid `matter` has by itself) steam leaves a liquid with its mass and heat: into the `room` around it, or up. It turns back on solid bodies there or above that are colder than its boiling point, 1000 W/K for each metre, gives them the heat of boiling and lies on them; the rest escapes. Without, it stays with its body, goes on being warmed and can turn back.",
        "All at the pressure of the sea's air, in a room too: it has a loose lid, and no pressure is reckoned. What evaporates below the boiling point (`dries`, m/s) goes into dry air, by Clausius and Clapeyron with a constant heat of boiling: at 20 °C about a fifth too much for water.",
        "A liquid that boils away is drawn lower, but what floats in it doesn't sink with it, and what is dissolved doesn't get denser.",
        "Heat capacities don't change with warmth. They are those of its `matter`, or of a `substance`: water, aluminium, iron or copper.",
        "The air is at 20 °C and stays so. Nothing glows heat away, and nothing flows.",
        "Colors, bubbles and floating ice are drawn for the eye: only the numbers are reckoned. The column of a thermometer goes from −20 to 120 °C.",
      ],
    },
  ),
  there(
    "gas",
    { en: "Gases of particles", tr: "Tanecikli gazlar" },
    {
      solver: "molecular_dynamics",
      elements: [
        "a rectangle with `gas` box, and in it: rectangles with `gas` gas (where its particles begin, in its color), upright lines with `gas` wall, rectangles with `gas` meter",
        "or, without a box, shapes and lines with `gas` chamber: each line is a wall just where it is drawn, and so are all other lines and shapes there. Gas goes through where a line was erased, through a channel of two lines, or past an open wall",
      ],
      properties: [
        ...["count", "temperature", "molecule", "size"],
        ...["room", "sides", "open"],
      ],
      measurements: [
        ...["warmth", "pressure", "idealPressure", "inside"],
        "moleFraction",
      ],
      interactions: ["tap a wall to open or close it"],
      limitations: [
        "Discs in a plane that bounce without loss: two ways to move, so k·T each, and heat capacity N·k. Pressed together slowly, T·A stays the same, where a gas in space keeps T·V^(2/3).",
        "Pressure is what hits the sides, over the last second: with few particles it jumps by a tenth or more. For kPa the box is taken to be 10 nm deep; 100 units are 10 nm, and a second shows 50 ps.",
        "Of a chamber the pressure is N·k·T/V of what is within its line, as if its ends were joined, and `moleFraction` is the share of what it was filled with. Species don't react. A chamber cut into two pieces is two chambers. What is filled with a color stays closed when some of it is erased: only a line without a fill is opened by that.",
        "Particles have a size, so the pressure lies above N·k·T/V where they are crowded.",
        "`room` moves the right side, at most 40 units a second. Boxes are upright rectangles; walls go right across. Up to 300 particles a gas and 600 in all.",
        "No gravity on them, nothing holds them together: for melting and boiling see `phase_change`. Bodies don't feel them.",
      ],
    },
  ),
  there(
    "circuit",
    { en: "Electric circuits", tr: "Elektrik devreleri" },
    {
      solver: "circuit",
      elements: [
        "a box, a circle or a line with `circuit`: battery, resistor, lamp, switch, capacitor, coil, ammeter or voltmeter",
        "any other line that ends at one, or at another wire: a wire",
        "a closed shape with `matter` whose `resists` is below 1e6 Ω·m, as copper, iron or one of your own: it conducts where it touches the end of a part or of a wire, or another such shape",
      ],
      properties: ["volts", "innerOhms", "ohms", "farads", "closed"],
      measurements: ["amperes", "voltage", "watts"],
      interactions: ["tap a switch"],
      limitations: [
        "Kirchhoff's laws, solved anew each step; capacitors by the trapezoidal rule. Coils and alternating current: see `induction`. No diodes.",
        "Wires join where one ends within 14 units of a part or of another wire; two that only cross don't touch. `loose` in the state tells ends that touch nothing.",
        "A wire has 0.00001 Ω, so a battery that is shorted gives a very large current, told as `shorted`.",
        "Matter conducts where its bare surface touches: within 8 units of the middle half of a part's end, less for small parts, and within 2 of other matter; what isn't filled only at its edge. A wire that goes over it is insulated. Its resistance is ρ·L/A from each contact to its middle, as a bar a metre deep: exact for bars, a guess for bent shapes. It keeps its resistivity, however hot.",
        "Matter that touches a part stays there, unless its physics say that it moves; then the circuit follows it. `conductors` in the state tells what touches what.",
        "A lamp keeps its resistance, however hot. Parts and wires stay where they were drawn. Up to 60 parts, 150 wires and 60 shapes that conduct.",
        "`amperes`, `voltage` and `watts` are sizes; only of a battery, a capacitor, a coil and a voltmeter they have a sign.",
      ],
    },
  ),
  there(
    "induction",
    {
      en: "Coils, induction and alternating current",
      tr: "Bobin, indüksiyon ve alternatif akım",
    },
    {
      solver: "circuit",
      elements: [
        "a box with `circuit` as a coil: seen from its side, its axis from end to end, as wide as the box",
        "things with `magnet` that move near it",
        "a battery with `hertz`: V·cos(2π·f·t)",
      ],
      properties: ["turns", "henries", "hertz"],
      measurements: ["flux"],
      interactions: ["`motorSpeed` of a hinge turns a magnet: a generator"],
      limitations: [
        "U = R·I + d(L·I + N·Φ)/dt, by the last two steps. Φ is what two poles send through five rings that stand for all turns; what flows pushes the magnets back by the field of the same rings, so the energy comes from their motion. That push lags by one step of 1/120 s.",
        "A current that enters at the left or lower end makes a field that points to the other end.",
        "`henries` 0: by Wheeler's formula from turns and size. No iron in it: moments and turns are far larger than those of a real one.",
        "A coil stays where it was drawn and feels no push. Coils don't feel each other, so there is no transformer, and none turns: no motor with a commutator.",
        "Beside a circuit, plain lines are wires: a floor needs behaves: stays.",
      ],
    },
  ),
  there(
    "exercise",
    { en: "Exercises", tr: "Etkileşimli alıştırmalar" },
    {
      solver: "interaction",
      elements: ["any, and groups"],
      interactions: ["drag to a place", "tap", "steps one after the other"],
      limitations: ["No physics in it. `script` of run_scene_test uses it."],
    },
  ),
  there(
    "formula",
    { en: "Formulas and fields", tr: "Formüller ve alanlar" },
    {
      solver: "formula",
      elements: ["controls of a scene"],
      properties: ["value", "x", "y", "angle", "radius", "opacity", "visible"],
      interactions: ["controls"],
      limitations: [
        "It shows what a formula says and simulates nothing: `analytical_visualization`.",
      ],
    },
  ),
  there(
    "html",
    { en: "Pages of HTML", tr: "HTML sayfaları" },
    {
      solver: "sandbox",
      elements: ["simulation"],
      interactions: ["whatever the page has"],
      limitations: [
        "Kept apart: it can't be measured, stepped or seen by tools.",
      ],
    },
  ),
  there(
    "measuring_tools",
    {
      en: "Ruler, protractor and axes",
      tr: "Cetvel, açıölçer ve koordinat sistemi",
    },
    {
      solver: "interaction",
      elements: ["control of the kind ruler, protractor or axes"],
      properties: ["value"],
      interactions: [
        "drag an end, or all of it",
        "put an end on the middle of a body: it stays on it",
      ],
      limitations: [
        "They measure the drawing at 100 units for each metre, between points: not along a curve, and nothing is pushed by them.",
        "An angle is 0° to 180°, whichever way round.",
        "Axes write x to the right and y up from their origin; `value` of them is how far the point is from it.",
      ],
    },
  ),
  there(
    "walls",
    { en: "Walls at the edges", tr: "Kenarlarda duvar" },
    {
      solver: "rigid_body",
      elements: ["the frame of a scene"],
      properties: [],
      interactions: ["`walls` of a scene: its edges stop bodies"],
      limitations: [
        "All four edges or none. Without them a body that leaves goes on until it is 500 m away.",
      ],
    },
  ),
  there(
    "material",
    {
      en: "One matter for all kinds of simulation",
      tr: "Bütün simülasyonlar için tek madde",
    },
    {
      elements: [
        "shapes with `matter`: `of` a preset (water, oil, alcohol, glycerin, mercury, ice, glass, diamond, wood, rubber, stone, aluminium, iron, copper, salt, saltpetre, sodiumNitrate, sugar, blueVitriol, permanganate, dichromate, lime) or an element by its symbol; any of its numbers may be another, and one without `of` has only its own",
      ],
      interactions: [],
      limitations: [
        "It says density, friction and bounce for motion, index and what is lost of light for light, and heat capacities, melting and boiling for heat. What is said in `physics`, `optics` or `heat` of an element counts before it.",
        "Its numbers don't change with warmth, but for what dissolves.",
        "Elements have the values of PubChem; their heat capacities are 3·R for each mole, or those of a gas, and their heats of melting and boiling are left out. Nothing reacts.",
      ],
    },
  ),
  there(
    "solution",
    { en: "Dissolving and crystals", tr: "Çözünme ve çökelme" },
    {
      solver: "formula",
      elements: [
        "a shape whose `matter` is a liquid like water (`polar`), and solids that dissolve: by a preset's table, or `cold` and `hot`, g in 100 g at 0 and 100 °C. They go in when they lie in it or are moved into it",
      ],
      properties: ["dose", "grain", "stirring"],
      measurements: ["concentration", "solubility", "dissolved", "sediment"],
      limitations: [
        "By Noyes and Whitney: as fast as what is missing, and the surface of round grains. How fast a liquid at rest takes is a rough number; how much it takes at last is that of the tables.",
        "It is as strong at its top as at its bottom. Crystals come at once when it holds too much: nothing stays supersaturated.",
        "Several things in one liquid don't hinder each other, and nothing reacts. Its boiling point stays that of the liquid alone.",
        "Its density and refractive index follow from what is in it. The falling and whirling grains are drawn for the eye; the heap has the size that it would have.",
      ],
    },
  ),
  planned(
    "free_surface",
    "Liquids that are poured",
    "Dökülen sıvılar",
    "A liquid has the shape that was drawn: it carries bodies, but doesn't flow, splash or find its level.",
  ),
  there(
    "vessels",
    { en: "Vessels, pipes and valves", tr: "Kaplar, borular ve vanalar" },
    {
      solver: "formula",
      elements: [
        "a line or an arrow with `vessel` pipe, whose ends are at closed shapes: it makes vessels of them. One of a gas `matter` is full of it at 101.325 kPa, others are empty; with `vessel` vessel they have a volume in l, a pressure in kPa and a temperature in K of their own",
      ],
      properties: ["volume", "fill", "vesselTemperature", "takes", "valve"],
      measurements: ["vesselPressure", "moles"],
      interactions: ["tap the valve of a pipe"],
      limitations: [
        "p·V = n·R·T for all gases, and the sides of a vessel keep its temperature. A volume follows from what is drawn, 0.1 m deep, unless it is said; it may be 0, also that of a pipe.",
        "How fast pressures get even is `takes`, not the width of the pipe; gases mix four times slower than that. What there is at last, and that no mol is lost, doesn't depend on it.",
        "Gases only: a liquid doesn't flow from one vessel to another. Vessels stand still, and nothing presses on their sides.",
        "The dots are drawn for the eye: as many as the gas is dense.",
      ],
    },
  ),
  planned(
    "steam_flow",
    "Steam that rises and condenses elsewhere",
    "Yükselen ve başka yerde yoğuşan buhar",
    "Steam stays with the body that it came from.",
  ),
];

const byId = new Map(PROPERTIES.map((property) => [property.id, property]));
const told = (ids: readonly string[]) =>
  ids.flatMap((id) => {
    const property = byId.get(id);
    return property
      ? {
          id,
          name: property.name.en,
          unit: property.unit,
          writable: !!property.write,
          /** false: the scene begins anew when it is set */
          live: property.live,
        }
      : [];
  });

/** For agents: all in short, or one in full. */
export const tellCapabilities = (id?: string) => {
  const statusOf = (one: Capability) =>
    !one.implemented
      ? "not_implemented"
      : EXPERIMENTS.some(({ mechanism }) => mechanism === one.id)
      ? "validated"
      : one.solver === "rigid_body"
      ? "not_validated"
      : "not_physics";
  const one = id && CAPABILITIES.find((other) => other.id === id);
  if (id && !one) {
    throw new Error(
      `There is no mechanism "${id}": ${CAPABILITIES.map(
        (other) => other.id,
      ).join(", ")}.`,
    );
  }
  return one
    ? {
        ...{ version: VERSION, ...one, validation: statusOf(one) },
        properties: told(one.properties),
        measurements: told(one.measurements),
        vectors: one.solver === "rigid_body" ? VECTORS : [],
        experiments: EXPERIMENTS.filter(
          ({ mechanism }) => mechanism === id,
        ).map(({ id: own, title, formula }) => ({
          ...{ id: own, title: title.en, formula },
        })),
      }
    : {
        version: VERSION,
        solver: {
          rigid_body:
            "Planck: rigid bodies in two dimensions, steps of 1/960 s, 1/480 s with more than 12 bodies; the scene's clock goes by 1/120 s",
        },
        units: "100 units of the canvas are 1 m; kg, s, N, J; up is positive",
        mechanisms: CAPABILITIES.map((other) => ({
          id: other.id,
          name: other.name.en,
          implemented: other.implemented,
          experimental: other.experimental,
          solver: other.solver,
          validation: statusOf(other),
          limitations: other.limitations,
        })),
      };
};
