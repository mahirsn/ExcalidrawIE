/** Makes the editor's elements from what an agent asks for, and tells them. */
import { randomBytes } from "node:crypto";

import { z } from "zod";

const MAX_SIMULATION = 5 * 1024 * 1024;
const SIM_LINK = "https://sim.mmsnotes.invalid/";

const FONTS = { hand: 5, normal: 6, code: 8 };
/** line heights the editor has for them, and how wide a letter is on average */
const FONT_METRICS = {
  5: { lineHeight: 1.25, width: 0.55 },
  6: { lineHeight: 1.35, width: 0.55 },
  8: { lineHeight: 1.25, width: 0.6 },
};

export const newId = () => randomBytes(15).toString("base64url");
export const simulationLink = () => `${SIM_LINK}${newId()}`;

// Made anew for every use: a shared one becomes a `$ref` in the tool's schema,
// and a tuple a list of schemas, which clients on JSON Schema 2020-12 refuse.
const number = () => z.number().finite().min(-1e6).max(1e6);
const size = () => z.number().finite().min(1).max(1e5);
const color = () =>
  z
    .string()
    .regex(/^(#[0-9a-fA-F]{3,8}|transparent|[a-zA-Z]{3,24})$/)
    .describe('"#1971c2", "transparent" or a CSS name');
const arrowhead = () => z.enum(["arrow", "triangle", "dot", "bar"]).nullable();

const style = {
  strokeColor: color().optional(),
  backgroundColor: color().optional(),
  fillStyle: z.enum(["solid", "hachure", "cross-hatch"]).optional(),
  strokeWidth: z.number().min(0.1).max(50).optional().describe("2 by default"),
  strokeStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
  roughness: z
    .number()
    .int()
    .min(0)
    .max(2)
    .optional()
    .describe("0 clean, 1 hand-drawn (default), 2 rough"),
  opacity: z.number().min(0).max(100).optional(),
  rounded: z.boolean().optional().describe("rounded corners, or a curved line"),
  angle: z
    .number()
    .min(-360)
    .max(360)
    .optional()
    .describe("degrees, clockwise"),
  link: z
    .string()
    .url()
    .regex(/^https?:/i)
    .nullable()
    .optional(),
  groupIds: z.array(z.string().max(64)).max(10).optional(),
};
/** what an agent wants to find again; nothing in the app acts on it */
const data = z
  .record(z.union([z.string().max(2000), z.number(), z.boolean()]))
  .refine((value) => Object.keys(value).length <= 20, "20 entries at most")
  .optional()
  .describe("your own notes about it, told again by read_note");
/** the limits are the app's own: see physics/rules.ts there */
const between = (least, most, what) =>
  z.number().min(least).max(most).optional().describe(what);
const physics = z
  .object({
    behaves: z
      .enum([
        "moves",
        "stays",
        "rod",
        "spring",
        "rope",
        "fluid",
        "hinge",
        "field",
      ])
      .optional()
      .describe(
        "shapes: moves, stays, or fluid (a liquid or gas that fills it; draw it before what floats in it), or hinge (small, drawn last on top: it holds the two upper bodies it lies on to each other, or the only one to the page), or field (a zone that does nothing but act on the charges in it, see `magnetic`, `electricX` and `electricY`, or on the magnets in it, see `magneticX`; draw it first); lines: stays (ground), rod, spring, or rope (always as long as it is drawn: it only pulls, hangs down when it is slack, and falls where nothing holds it). What is in one group is one body",
      ),
    weight: between(
      0.05,
      50,
      "how heavy it is for its size, in kg for each m²; 1 by default",
    ),
    mass: between(0.001, 10_000, "in kg, whatever its size: instead of weight"),
    density: between(
      0.01,
      25_000,
      "kg/m³, of a body (instead of mass and weight) or a fluid. Water 1000, olive oil 920, mercury 13600, pine 373, oak 710, ice 917, glass 2600, aluminium 2700, iron 7860, air 1.29",
    ),
    depth: between(
      0.001,
      10,
      "m into the page, 0.1 by default: volume is area × depth",
    ),
    resistance: between(0, 5, "of a fluid: drag coefficient C, 1 by default"),
    calming: between(
      0,
      20,
      "of a fluid: how fast bobbing dies out, 1/s, 1 by default; 0 for exact laws",
    ),
    bounce: between(0, 1, "1 loses nothing"),
    friction: between(
      0,
      2,
      "0.5 by default; between two surfaces √(a·b), or the one that is given",
    ),
    staticFriction: between(0, 3, "while it doesn't slip, if it is another"),
    gravity: between(
      0,
      50,
      "m/s², 9.81 by default; give all that moves the same",
    ),
    stiffness: between(1, 2000, "of a spring, in N/m, 20 by default"),
    damping: between(0, 1000, "of a spring, in N for each m/s"),
    drag: between(0, 1000, "of the air, in N for each m/s"),
    dragSquared: between(
      0,
      1000,
      "of the air with the square of the speed, in N for each (m/s)²: ½·ρ·C·A",
    ),
    pulls: between(
      0,
      100_000,
      "pulls all others from afar, as a sun: G·M in m³/s². A circle around it at r needs the speed √(pulls/r); set gravity to 0",
    ),
    charge: between(-1000, 1000, "µC; like ones push each other away"),
    magnetic: between(
      -1_000_000,
      1_000_000,
      "of a field: T out of the page, negative into it. r = m·v/(q·B): with 0.01 kg, 1000 µC and 2 m/s, 20 T make a circle of 1 m",
    ),
    electricX: between(-10_000_000, 10_000_000, "of a field: V/m to the right"),
    electricY: between(-10_000_000, 10_000_000, "of a field: V/m up"),
    magneticX: between(
      -1000,
      1000,
      "of a field, in the page: T to the right. It turns magnets, and does nothing to charges",
    ),
    magneticY: between(-1000, 1000, "of a field, in the page: T up"),
    magnet: between(
      -1_000_000,
      1_000_000,
      "A·m²: a bar magnet with its north at the right end, or at the upper one if it is higher than wide; negative the other way. 5000 is much at 1 m; 20 with a mass of 0.01 kg, gravity 0 and a hinge on it makes a compass",
    ),
    current: between(
      -1_000_000,
      1_000_000,
      "A out of the page, negative into it: a straight wire seen from its end, B = μ₀·I/(2π·r)",
    ),
    speedX: between(-100, 100, "at the start, in m/s to the right"),
    speedY: between(-100, 100, "at the start, in m/s up"),
    spin: between(-100, 100, "at the start, in rad/s clockwise"),
    forceX: between(-10_000, 10_000, "pushes all the time: N to the right"),
    forceY: between(-10_000, 10_000, "N up"),
    torque: between(-10_000, 10_000, "N·m clockwise"),
    hingeFriction: between(0, 10_000, "of a hinge, N·m; 0 by default"),
    hingeDamping: between(
      0,
      1000,
      "of a hinge in oil, N·m for each rad/s; 0.002 brings a small compass to rest",
    ),
    motorSpeed: between(
      -100,
      100,
      "makes a hinge a motor: rad/s clockwise that it brings its body to and keeps, as far as motorTorque goes; 0 is a brake",
    ),
    motorTorque: between(0, 10_000, "the most of a motor, N·m; 100 by default"),
    teeth: between(
      3,
      500,
      "makes a circle a gear: two that touch, each on a hinge to the page, turn each other by their numbers of teeth",
    ),
    collides: z.boolean().optional().describe("false goes through everything"),
    flows: z
      .boolean()
      .optional()
      .describe(
        "of a liquid: true, it runs where it can and needs walls that hold it; else it stays as it is drawn",
      ),
    fixed: z
      .array(z.number().min(0).max(1))
      .max(8)
      .optional()
      .describe(
        "where a rod or rope is fixed to the page, as shares of its length: [0] its first point, [1] its last, [0.5] a rope's middle, [] nowhere. Without it, ends with nothing at them are fixed",
      ),
  })
  .optional()
  .describe("how it behaves in a scene, or when a person sets it in motion");
/** the limits are the app's own: see behaviors/model.ts there */
const behavior = z
  .object({
    drag: z.boolean().optional().describe("people can drag it"),
    target: z
      .string()
      .max(100)
      .optional()
      .describe("with drag: id of the element that is its place, to snap to"),
    step: z
      .number()
      .int()
      .min(1)
      .max(20)
      .optional()
      .describe("a step is done when all of it are in their places"),
    click: z
      .array(
        z.object({
          do: z.enum(["show", "hide", "toggle", "move", "reset"]),
          ids: z.array(z.string().max(100)).max(200).optional(),
          dx: z.number().min(-1e5).max(1e5).optional(),
          dy: z.number().min(-1e5).max(1e5).optional(),
        }),
      )
      .max(20)
      .optional()
      .describe("what a tap on it does, to the elements with these ids"),
    hidden: z.boolean().optional().describe("not seen until a tap shows it"),
    after: z
      .number()
      .int()
      .min(1)
      .max(20)
      .optional()
      .describe("not seen until this step is done"),
  })
  .nullable()
  .optional()
  .describe(
    "what it does in the interaction mode; null takes it away. A group acts as one: give it to one of its elements",
  );
/** the limits are the app's own: see waves/model.ts there */
const wave = z
  .object({
    is: z
      .enum(["tank", "source", "barrier", "medium", "probe", "string"])
      .describe(
        "tank: a rectangle that is water seen from above, behind all others; the others go in it. source: a line sends straight waves, another shape round ones from its middle; barrier: throws waves back, leave gaps between lines as slits; medium: a closed shape where waves are slower or faster; probe measures them at its middle; string: a line whose first point is swung, with waves along it. Bends in the line are how it is plucked: with `swing` 0 it starts from that shape. A probe near it measures it, in cm",
      ),
    speed: z
      .number()
      .min(0.05)
      .max(5)
      .optional()
      .describe(
        "m/s, of a tank (1 by default), a medium or a string; 100 units are 1 m",
      ),
    damping: z
      .number()
      .min(0)
      .max(5)
      .optional()
      .describe("of a tank or a string, 1/s"),
    swing: z
      .number()
      .min(0)
      .max(100)
      .optional()
      .describe(
        "cm to each side, of the first point of a string, 15 by default",
      ),
    once: z
      .boolean()
      .optional()
      .describe("of a string: a single bump, 1 / frequency long"),
    end: z
      .enum(["fixed", "loose", "open"])
      .optional()
      .describe(
        "of a string, its last point: fixed (default) sends waves back upside down, loose as they came, open sends nothing back",
      ),
    frequency: z
      .number()
      .min(0)
      .max(10)
      .optional()
      .describe(
        "Hz, of a source or a string, 2 by default; speed / frequency is the wavelength: keep it over a 25th of the tank",
      ),
    amplitude: z.number().min(0).max(10).optional().describe("of a source"),
    phase: z.number().min(-360).max(360).optional().describe("degrees"),
  })
  .nullable()
  .optional()
  .describe(
    "waves by the wave equation: interference, diffraction and refraction come of themselves. They run in a scene; null takes it away",
  );
/** the limits are the app's own: see gas/model.ts there */
const gas = z
  .object({
    is: z
      .enum(["box", "gas", "wall", "meter", "chamber"])
      .describe(
        "box: a rectangle that holds it all. Drawn inside it: gas (a rectangle where its particles begin, in the color of its fill or stroke), wall (an upright line right across the box; a tap opens it), meter (a rectangle that tells temperature and number of what is in it). chamber: without a box, any shape or bent line that is filled with a gas and holds it; every line there is a wall where it is drawn, and gas goes through where there is none",
      ),
    count: between(1, 300, "of a gas or chamber: particles, 80 by default"),
    temperature: between(1, 3000, "of a gas: K at the start, 300 by default"),
    mass: between(1, 200, "of a gas: u, 28 by default (nitrogen); helium 4"),
    radius: between(1, 20, "of a gas: units, 4 by default"),
    room: between(
      0.2,
      1,
      "of a box: the share of its width that is left, pushed in from the right",
    ),
    sides: between(
      0,
      3000,
      "of a box: K its sides are kept at; 0, the default: they take no heat",
    ),
    open: z.boolean().optional().describe("of a wall, false by default"),
  })
  .nullable()
  .optional()
  .describe(
    "a part of a gas of particles in a scene, 100 units are 10 nm; null takes it away",
  );
/** the limits are the app's own: see vessels/model.ts there */
const vessel = z
  .object({
    is: z
      .enum(["vessel", "pipe"])
      .describe(
        "pipe: a line or an arrow whose two ends are at closed shapes, which are vessels by that; it has a valve that a tap opens. vessel: only to say what follows for a closed shape. What gas it holds is its `matter`; without one, and without `vessel`, it is empty",
      ),
    volume: between(
      0,
      1000000,
      "l; of a vessel by its size if left out, of a pipe 0",
    ),
    pressure: between(0, 100000, "of a vessel: kPa at the start, 101.325"),
    temperature: between(1, 5000, "of a vessel: K it is kept at, 293.15"),
    takes: between(0.01, 1000, "of a pipe: s to even out pressures, 1"),
    open: z.boolean().optional().describe("of a pipe, false by default"),
  })
  .nullable()
  .optional()
  .describe("gases in vessels that pipes join; null takes it away");
/** the limits are the app's own: see matter/presets.ts there */
const matter = z
  .object({
    of: z
      .string()
      .max(20)
      .optional()
      .describe(
        "a preset: water, oil, alcohol, glycerin, mercury, ice, glass, diamond, wood, rubber, stone, aluminium, iron, copper, air, carbonDioxide; that dissolve in water: salt, saltpetre, sodiumNitrate, sugar, blueVitriol, permanganate, dichromate, lime; or the symbol of an element, like Fe. Left out: a matter of one's own",
      ),
    name: z.string().max(40).optional(),
    state: z.enum(["solid", "liquid", "gas"]).optional(),
    density: between(0.01, 25000, "kg/m³"),
    clear: between(0, 1, "1: light goes through it, 0: it ends there"),
    index: between(1, 4, "refractive index"),
    abbe: between(0, 100, "the smaller, the more colors part; 0: they don't"),
    absorbs: between(0, 1, "share of the light lost in each metre"),
    friction: between(0, 2, "of a solid"),
    bounce: between(0, 1, "of a solid"),
    melts: between(0, 10000, "K"),
    boils: between(0, 10000, "K"),
    solid: between(1, 20000, "J/(kg·K) as a solid"),
    liquid: between(1, 20000, "J/(kg·K) as a liquid"),
    steam: between(1, 20000, "J/(kg·K) as a gas"),
    fusion: between(0, 1e8, "J/kg to melt it"),
    vapor: between(0, 1e8, "J/kg to boil it"),
    polar: between(0, 1, "of a liquid: 1, salts dissolve in it; 0, they don't"),
    cold: between(0, 1000, "g that dissolve in 100 g at 0 °C"),
    hot: between(0, 1000, "g that dissolve in 100 g at 100 °C"),
    cools: between(-1e7, 1e7, "J/kg it takes from the liquid to dissolve"),
    dissolved: between(
      0,
      25000,
      "kg/m³ that it counts with once it is dissolved; 0: as before",
    ),
    bends: between(
      -1,
      1,
      "by how much the refractive index grows when all is it, as if it went on evenly",
    ),
    grain: between(0.01, 50, "mm across a grain of what dissolves"),
    molar: between(1, 1000, "g/mol of a gas"),
    resists: between(
      1e-9,
      1e18,
      "Ω·m; a closed shape below 1e6 conducts in a `circuit` where it touches the end of a part, of a wire, or another such shape",
    ),
  })
  .nullable()
  .optional()
  .describe(
    "what a shape is made of, for motion, light and heat alike; null takes it away",
  );
/** the limits are the app's own: see heat/model.ts there */
const heat = z
  .object({
    is: z
      .enum(["body", "heater", "rod", "thermometer", "room"])
      .describe(
        "body: it holds heat, melts and boils; bodies that touch exchange it. heater: heats the bodies it touches. rod: a line from one body to another that conducts. thermometer: tells of the body its lower end is on. room: a closed shape around a liquid, that keeps its steam",
      ),
    substance: z
      .enum(["water", "aluminium", "iron", "copper"])
      .optional()
      .describe("of a body, water by default"),
    weight: between(0.001, 1000, "of a body: kg, 0.1 by default"),
    warmth: between(1, 5000, "of a body: K at the start, 293.15 by default"),
    loses: between(0, 1000, "of a body: W/K it gives to the air, 0 by default"),
    steams: between(
      0,
      1,
      "of a liquid body: 1: its steam leaves it, to condense on what is cold or to escape; 0, the default without `matter`: it stays with it",
    ),
    dries: between(
      0,
      1,
      "of a liquid that steams: m/s at which dry air takes what evaporates below the boiling point, about 0.008 in a still room; 0 by default",
    ),
    watts: between(
      -100000,
      100000,
      "of a heater: W, 1000 by default; below 0 it cools",
    ),
    on: between(0, 1, "of a heater: 0 is off, its watts are kept"),
    conducts: between(0, 10000, "of a rod: W/K, 50 by default"),
  })
  .nullable()
  .optional()
  .describe(
    "a part of heat in a scene: warming, melting, boiling and conduction; null takes it away",
  );
/** the limits are the app's own: see circuits/model.ts there */
const circuit = z
  .object({
    is: z
      .enum([
        "battery",
        "resistor",
        "lamp",
        "switch",
        "capacitor",
        "coil",
        "ammeter",
        "voltmeter",
      ])
      .describe(
        "for a box, a circle or a line. Its two ends are those of its longer side: left and right, or bottom and top; the right or upper one of a battery is +. Lines that end within 14 units of an end, or on another line, are wires and need no `circuit`. An ammeter goes in the way of the current, a voltmeter beside a part. A coil is seen from its side: a box as long as it is and as wide as its rings, which `magnet`s may move beside or through",
      ),
    volts: z.number().min(0).max(10000).optional().describe("of a battery, 9"),
    hertz: z
      .number()
      .min(0)
      .max(20)
      .optional()
      .describe(
        "makes a battery a source of alternating current: V·cos(2π·f·t)",
      ),
    inner: z.number().min(0).max(1000).optional().describe("Ω in a battery, 0"),
    ohms: z
      .number()
      .min(0.01)
      .max(1e7)
      .optional()
      .describe("of a resistor, a lamp or the wire of a coil, 10"),
    turns: z.number().min(1).max(100_000).optional().describe("of a coil, 500"),
    henries: z
      .number()
      .min(0)
      .max(1000)
      .optional()
      .describe("of a coil; 0, the default, is what its turns and size make"),
    farads: z.number().min(1e-6).max(10).optional().describe("0.1 by default"),
    closed: z.boolean().optional().describe("of a switch, true by default"),
  })
  .nullable()
  .optional()
  .describe(
    "a part of an electric circuit, reckoned by Kirchhoff's laws in a scene; null takes it away",
  );
/** the limits are the app's own: see optics/model.ts there */
const optics = z
  .object({
    is: z
      .enum(["source", "mirror", "glass", "lens", "wall", "screen", "object"])
      .describe(
        "source: light leaves the end of a line, along it, or the middle of a shape; mirror; glass: a closed shape light goes through (prism, slab, ball, water); lens: an ideal thin one, a line or a narrow shape; wall takes all light; screen measures it; object: an arrow from its foot on the axis to its tip, whose images by lenses, mirrors and glass are measured, drawn and told in the state (distances, magnification, real or virtual, infinite at the focus)",
      ),
    rays: z.number().int().min(1).max(200).optional(),
    spread: z
      .number()
      .min(-170)
      .max(360)
      .optional()
      .describe("degrees the rays part by; below 0 they come together"),
    aim: z
      .number()
      .min(-180)
      .max(180)
      .optional()
      .describe("degrees the light is turned from its line, up from it"),
    beam: z
      .number()
      .min(0)
      .max(5000)
      .optional()
      .describe("units across which parallel rays start"),
    wavelength: z
      .number()
      .min(0)
      .max(780)
      .optional()
      .describe("nm, e.g. 650 red; 0 is white, which parts in glass with abbe"),
    intensity: z.number().min(0).max(1).optional(),
    on: z.number().min(0).max(1).optional().describe("of a source: 0 is off"),
    shows: z
      .number()
      .int()
      .min(0)
      .max(3)
      .optional()
      .describe(
        "of an object: 0 no rays, 1 the principal ones, 2 to the edges, 3 as many as `rays`; it changes no result",
      ),
    ...Object.fromEntries(
      Object.entries({
        foot: "rays from its foot too (0 by default)",
        axis: "the axis is drawn (1 by default, as the others)",
        foci: "F, 2F and C are drawn",
        names: "they and the image have labels",
        extends: "dashed lines back to a virtual image",
        image: "the image is drawn",
      }).map(([key, said]) => [
        key,
        z
          .number()
          .int()
          .min(0)
          .max(1)
          .optional()
          .describe(`of an object: ${said}`),
      ]),
    ),
    tells: z
      .number()
      .min(0)
      .max(1)
      .optional()
      .describe(
        "of a source: 1 shows the normal, the angles and the indices where its middle ray meets things, and tells them in the state",
      ),
    passes: z
      .number()
      .min(0)
      .max(1)
      .optional()
      .describe(
        "of a mirror: share of what it doesn't give back that goes on behind it; the rest is lost",
      ),
    side: z
      .number()
      .int()
      .min(-1)
      .max(1)
      .optional()
      .describe(
        "of a mirror: 0 both sides; 1 only that on the left of its line as it was drawn; -1 only that on its right",
      ),
    index: z
      .number()
      .min(1)
      .max(4)
      .optional()
      .describe("of glass: refractive index; 1.5 by default, water 1.333"),
    abbe: z
      .number()
      .min(0)
      .max(100)
      .optional()
      .describe(
        "of glass: Abbe number, smaller parts colors more (flint 36); 0, the default, doesn't",
      ),
    absorbs: z
      .number()
      .min(0)
      .max(1)
      .optional()
      .describe("of glass: share lost in each 100 units"),
    focal: z
      .number()
      .min(-10_000)
      .max(10_000)
      .optional()
      .describe("of a lens, in units (cm); below 0 it spreads light"),
    reflects: z
      .number()
      .min(0)
      .max(1)
      .optional()
      .describe("of a mirror: the share it gives back; 1 by default"),
  })
  .nullable()
  .optional()
  .describe(
    "what it is for light; rays are traced and shown at once, and follow when things are moved; null takes it away",
  );
/** the limits are the app's own: see animation/model.ts there */
const animation = z
  .array(
    z.object({
      at: z.number().min(0).max(3600).optional().describe("s, when it begins"),
      for: z
        .number()
        .min(0)
        .max(3600)
        .optional()
        .describe("s, how long; 0 at once. For hold: 0 is until the end"),
      ease: z.enum(["smooth", "linear", "in", "out"]).optional(),
      times: z
        .number()
        .int()
        .min(0)
        .max(10_000)
        .optional()
        .describe("how often, 0 for ever"),
      back: z.boolean().optional().describe("and back again, each time"),
      by: z
        .array(number())
        .length(2)
        .optional()
        .describe("moves by [x, y] from where it is then; y is down"),
      to: z
        .string()
        .max(100)
        .optional()
        .describe("its middle goes to the middle of this element"),
      along: z
        .string()
        .max(100)
        .optional()
        .describe("goes as this line or freehand stroke does, start to end"),
      heads: z.boolean().optional().describe("with along: turns with the line"),
      turn: z.number().min(-36_000).max(36_000).optional().describe("degrees"),
      scale: z.number().min(0).max(50).optional().describe("to this size"),
      opacity: z.number().min(0).max(1).optional().describe("0 is not seen"),
      stroke: color().optional(),
      fill: color().optional(),
      hold: z
        .string()
        .max(100)
        .optional()
        .describe("goes along with this element as if fixed to it"),
    }),
  )
  .max(60)
  .nullable()
  .optional()
  .describe(
    'its steps in a scene, on one clock: several at the same `at` go together. Something that comes later: {"at":0,"opacity":0}, then {"at":3,"for":0.5,"opacity":1}. A group acts as one: give them to one of its elements. All steps anew; null takes them away',
  );
const tie = (end) =>
  z
    .string()
    .nullable()
    .optional()
    .describe(
      `arrows: id of the shape its ${end} stays tied to, or null to free it`,
    );
const inFrame = z
  .string()
  .nullable()
  .optional()
  .describe("id of the frame it is in, or null to take it out");
const text = {
  text: z.string().max(50_000).optional(),
  fontSize: z.number().min(4).max(500).optional().describe("20 by default"),
  font: z.enum(["hand", "normal", "code"]).optional(),
  textAlign: z.enum(["left", "center", "right"]).optional(),
};
const line = {
  points: z
    .array(z.array(number()).length(2))
    .min(2)
    .max(20_000)
    .optional()
    .describe("lines, arrows and freehand strokes: [x, y] on the canvas"),
  startArrowhead: arrowhead().optional(),
  endArrowhead: arrowhead().optional(),
};

export const addShape = {
  type: z.enum([
    "rectangle",
    "ellipse",
    "diamond",
    "text",
    "line",
    "arrow",
    "freedraw",
    "frame",
  ]),
  id: z
    .string()
    .regex(/^[\w-]{1,40}$/)
    .optional()
    .describe("a name of your own, for others in this call to refer to"),
  name: z.string().max(80).optional().describe("the title of a frame"),
  frameId: inFrame,
  start: tie("start"),
  end: tie("end"),
  physics,
  behavior,
  animation,
  optics,
  wave,
  circuit,
  gas,
  heat,
  matter,
  vessel,
  data,
  x: number().optional(),
  y: number().optional(),
  width: size().optional(),
  height: size().optional(),
  ...style,
  ...text,
  ...line,
};
export const updateShape = {
  id: z.string(),
  name: z.string().max(80).optional().describe("the title of a frame"),
  frameId: inFrame,
  start: tie("start"),
  end: tie("end"),
  physics,
  behavior,
  animation,
  optics,
  wave,
  circuit,
  gas,
  heat,
  matter,
  vessel,
  data,
  locked: z
    .boolean()
    .optional()
    .describe(
      "People can't select or erase what is locked: true only when they ask for it, false to unlock",
    ),
  x: number().optional(),
  y: number().optional(),
  width: size().optional(),
  height: size().optional(),
  ...style,
  ...text,
  ...line,
};

const base = (type, props) => ({
  id: newId(),
  type,
  x: 0,
  y: 0,
  width: 0,
  height: 0,
  angle: 0,
  strokeColor: "#1e1e1e",
  backgroundColor: "transparent",
  fillStyle: "solid",
  strokeWidth: 2,
  strokeStyle: "solid",
  roughness: 1,
  opacity: 100,
  groupIds: [],
  frameId: null,
  roundness: null,
  isDeleted: false,
  boundElements: null,
  link: null,
  locked: false,
  ...props,
});

const defined = (props) =>
  Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  );

const styleProps = ({ angle, rounded, ...props }, type) =>
  defined({
    strokeColor: props.strokeColor,
    backgroundColor: props.backgroundColor,
    fillStyle: props.fillStyle,
    strokeWidth: props.strokeWidth,
    strokeStyle: props.strokeStyle,
    roughness: props.roughness,
    opacity: props.opacity,
    link: props.link,
    locked: props.locked,
    groupIds: props.groupIds,
    angle:
      angle === undefined ? undefined : (((angle + 360) % 360) * Math.PI) / 180,
    roundness:
      rounded === undefined
        ? undefined
        : rounded
        ? { type: type === "rectangle" ? 3 : 2 }
        : null,
  });

/** An estimate: the editor measures a text when somebody edits it. */
const textSize = (value, fontSize, fontFamily) => {
  const { lineHeight, width } = FONT_METRICS[fontFamily] ?? FONT_METRICS[5];
  const lines = value.split("\n");
  return {
    lineHeight,
    width: Math.max(...lines.map((l) => [...l].length), 1) * fontSize * width,
    height: lines.length * fontSize * lineHeight,
  };
};

const textProps = ({
  text: value,
  fontSize = 20,
  font,
  fontFamily,
  textAlign,
}) => {
  const family = font ? FONTS[font] : fontFamily ?? FONTS.hand;
  return {
    text: value,
    originalText: value,
    fontSize,
    fontFamily: family,
    textAlign: textAlign ?? "left",
    ...textSize(value, fontSize, family),
  };
};

const lineProps = (points) => {
  const [[x, y]] = points;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return {
    x,
    y,
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    points: points.map((p) => [p[0] - x, p[1] - y]),
  };
};

const labelOf = (container, props) => {
  const label = textProps({ textAlign: "center", ...props });
  return base("text", {
    ...label,
    x: container.x + (container.width - label.width) / 2,
    y: container.y + (container.height - label.height) / 2,
    strokeColor: props.strokeColor ?? "#1e1e1e",
    verticalAlign: "middle",
    containerId: container.id,
    autoResize: true,
  });
};

/** The elements a shape takes: a text in a box is one of its own. */
export const createElements = (shape) => {
  const { type, x = 0, y = 0 } = shape;
  const styled = {
    ...styleProps(shape, type),
    ...(shape.data ||
    shape.physics ||
    shape.behavior ||
    shape.animation ||
    shape.optics ||
    shape.wave ||
    shape.circuit ||
    shape.gas ||
    shape.heat ||
    shape.matter ||
    shape.vessel
      ? {
          customData: defined({
            data: shape.data,
            physics: shape.physics,
            behavior: shape.behavior ?? undefined,
            animation: shape.animation ?? undefined,
            optics: shape.optics ?? undefined,
            wave: shape.wave ?? undefined,
            circuit: shape.circuit ?? undefined,
            gas: shape.gas ?? undefined,
            heat: shape.heat ?? undefined,
            matter: shape.matter ?? undefined,
            vessel: shape.vessel ?? undefined,
          }),
        }
      : {}),
  };
  if (type === "frame") {
    const { width = 640, height = 480, name } = shape;
    return [
      base("frame", {
        ...{ x, y, width, height, name: name || null },
        ...{ strokeColor: "#bbb", roughness: 0 },
      }),
    ];
  }
  if (type === "text") {
    if (!shape.text) {
      throw new Error("A text needs `text`.");
    }
    return [
      base("text", {
        ...textProps(shape),
        x,
        y,
        ...styled,
        verticalAlign: "top",
        containerId: null,
        autoResize: true,
      }),
    ];
  }
  if (type === "line" || type === "arrow" || type === "freedraw") {
    if (!shape.points && type === "arrow" && shape.start && shape.end) {
      shape = {
        ...shape,
        points: [
          [x, y],
          [x + 1, y + 1],
        ],
      }; // from their places
    }
    if (!shape.points) {
      throw new Error(
        type === "arrow"
          ? "An arrow needs `points`, or `start` and `end`."
          : `A ${type} needs \`points\`.`,
      );
    }
    const placed = { ...lineProps(shape.points), ...styled };
    if (type === "arrow" && shape.text) {
      const [arrow] = createElements({ ...shape, text: undefined });
      const label = labelOf(arrow, shape);
      return [
        { ...arrow, boundElements: [{ id: label.id, type: "text" }] },
        label,
      ];
    }
    return [
      type === "freedraw"
        ? base(type, {
            strokeWidth: 1,
            ...placed,
            pressures: [],
            simulatePressure: true,
            strokeOptions: { variability: "constant", streamline: 0.35 },
          })
        : base(type, {
            ...placed,
            startBinding: null,
            endBinding: null,
            startArrowhead: shape.startArrowhead ?? null,
            endArrowhead:
              shape.endArrowhead === undefined
                ? type === "arrow"
                  ? "arrow"
                  : null
                : shape.endArrowhead,
            ...(type === "arrow" ? { elbowed: false } : { polygon: false }),
          }),
    ];
  }
  const { width = 160, height = 80 } = shape;
  const element = base(type, { x, y, width, height, ...styled });
  if (!shape.text) {
    return [element];
  }
  const label = labelOf(element, shape);
  return [
    { ...element, boundElements: [{ id: label.id, type: "text" }] },
    label,
  ];
};

/** What changes, as [id, props] each: a box takes the text in it along. */
export const changeElement = (note, { id, ...shape }) => {
  const element = note.get(id);
  const place = defined({
    x: shape.x,
    y: shape.y,
    width: shape.width,
    height: shape.height,
  });
  const props = { ...place, ...styleProps(shape, element.type) };
  if (
    shape.data ||
    shape.physics ||
    shape.behavior !== undefined ||
    shape.animation !== undefined ||
    shape.optics !== undefined ||
    shape.wave !== undefined ||
    shape.circuit !== undefined ||
    shape.gas !== undefined ||
    shape.heat !== undefined ||
    shape.matter !== undefined ||
    shape.vessel !== undefined
  ) {
    const { customData } = element;
    props.customData = defined({
      ...customData,
      data: shape.data ?? customData?.data,
      physics: shape.physics
        ? { ...customData?.physics, ...shape.physics }
        : customData?.physics,
      behavior:
        shape.behavior === undefined
          ? customData?.behavior
          : shape.behavior ?? undefined,
      animation:
        shape.animation === undefined
          ? customData?.animation
          : shape.animation ?? undefined,
      optics:
        shape.optics === undefined
          ? customData?.optics
          : shape.optics ?? undefined,
      wave:
        shape.wave === undefined ? customData?.wave : shape.wave ?? undefined,
      circuit:
        shape.circuit === undefined
          ? customData?.circuit
          : shape.circuit ?? undefined,
      gas: shape.gas === undefined ? customData?.gas : shape.gas ?? undefined,
      heat:
        shape.heat === undefined ? customData?.heat : shape.heat ?? undefined,
      matter:
        shape.matter === undefined
          ? customData?.matter
          : shape.matter ?? undefined,
      vessel:
        shape.vessel === undefined
          ? customData?.vessel
          : shape.vessel ?? undefined,
    });
  }
  if (shape.name !== undefined) {
    if (element.type !== "frame") {
      throw new Error(`"${id}" is not a frame: it has no name.`);
    }
    props.name = shape.name || null;
  }

  if (shape.points) {
    if (!element.points) {
      throw new Error(`"${id}" is a ${element.type}: it has no points.`);
    }
    Object.assign(props, lineProps(shape.points));
    if (element.type === "freedraw") {
      Object.assign(props, { pressures: [], simulatePressure: true });
    }
  } else if (element.points && (shape.width || shape.height)) {
    const scaleX = element.width
      ? (shape.width ?? element.width) / element.width
      : 1;
    const scaleY = element.height
      ? (shape.height ?? element.height) / element.height
      : 1;
    props.points = element.points.map(([x, y]) => [x * scaleX, y * scaleY]);
  }
  for (const end of ["startArrowhead", "endArrowhead"]) {
    if (shape[end] !== undefined && end in element) {
      props[end] = shape[end];
    }
  }

  const isWriting =
    shape.text !== undefined || shape.fontSize || shape.font || shape.textAlign;
  if (element.type === "text") {
    if (isWriting) {
      const { width, height, ...written } = textProps({
        text: element.originalText,
        fontSize: element.fontSize,
        fontFamily: element.fontFamily,
        textAlign: element.textAlign,
        ...defined(shape),
      });
      Object.assign(props, written, { width, height, ...place });
    }
    return [[id, props]];
  }

  const changes = [[id, props]];
  const labelId = element.boundElements?.find((el) => el.type === "text")?.id;
  const moved = { ...element, ...props };
  if (labelId) {
    const label = note.get(labelId);
    changes.push([
      labelId,
      isWriting
        ? { ...labelOf(moved, { ...label, ...defined(shape) }), id: labelId }
        : {
            x:
              label.x +
              moved.x +
              moved.width / 2 -
              element.x -
              element.width / 2,
            y:
              label.y +
              moved.y +
              moved.height / 2 -
              element.y -
              element.height / 2,
          },
    ]);
  } else if (shape.text) {
    throw new Error(`"${id}" has no text: add one on top of it.`);
  }
  return changes;
};

// ---- simulations (excalidraw-app/simulations/model.ts) ----

const titleOf = (source) =>
  source
    .match(/<title[^>]*>([^<]{1,120})<\/title>/i)?.[1]
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

const checkSource = (source) => {
  if (Buffer.byteLength(source) > MAX_SIMULATION) {
    throw new Error("The simulation is too large (5 MB at most).");
  }
  return source;
};

export const isSimulation = (element) =>
  element.type === "embeddable" &&
  element.customData?.simulation?.kind === "simulation";

export const createSimulation = ({ source, title, x, y, width, height }) =>
  base("embeddable", {
    x,
    y,
    width,
    height,
    strokeColor: "transparent",
    link: simulationLink(),
    customData: {
      simulation: {
        kind: "simulation",
        v: 1,
        title: title || titleOf(source) || "Simulation",
        format: /^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(source)
          ? "svg"
          : "html",
        source: checkSource(source),
      },
    },
  });

export const changeSimulation = (element, { source, title, running }) => {
  if (!isSimulation(element)) {
    throw new Error(`"${element.id}" is not a simulation.`);
  }
  const { simulation, paused, ...customData } = element.customData;
  const isPaused = running === undefined ? paused : !running;
  return {
    customData: {
      ...customData,
      simulation: {
        ...simulation,
        ...defined({ title, source: source && checkSource(source) }),
      },
      ...(isPaused ? { paused: true } : {}),
    },
  };
};

export const createImage = ({ fileId, x, y, width, height }) =>
  base("image", {
    x,
    y,
    width,
    height,
    strokeColor: "transparent",
    status: "saved",
    fileId,
    scale: [1, 1],
    crop: null,
  });

// ---- telling ----

const round = (value) => Math.round(value * 10) / 10;

/** Where an element is; lines may go left of and above their start. */
export const boundsOf = ({ x, y, width, height, points }) => {
  if (!points?.length) {
    return [x, y, x + width, y + height];
  }
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [
    x + Math.min(...xs),
    y + Math.min(...ys),
    x + Math.max(...xs),
    y + Math.max(...ys),
  ];
};

export const describe = (element) => {
  const [x1, y1, x2, y2] = boundsOf(element);
  const simulation = isSimulation(element) && element.customData;
  return defined({
    id: element.id,
    type: simulation
      ? "simulation"
      : element.customData?.mmsPage
      ? "pdf page"
      : element.type,
    x: round(x1),
    y: round(y1),
    width: round(x2 - x1),
    height: round(y2 - y1),
    text:
      element.type === "text"
        ? element.originalText ?? element.text
        : undefined,
    in: element.containerId ?? undefined,
    title: simulation
      ? simulation.simulation.title
      : element.type === "frame"
      ? element.name ?? undefined
      : undefined,
    frameId: element.frameId ?? undefined,
    start: element.startBinding?.elementId,
    end: element.endBinding?.elementId,
    data: element.customData?.data,
    physics: element.customData?.physics,
    behavior: element.customData?.behavior,
    animation: element.customData?.animation,
    optics: element.customData?.optics,
    wave: element.customData?.wave,
    circuit: element.customData?.circuit,
    gas: element.customData?.gas,
    heat: element.customData?.heat,
    matter: element.customData?.matter,
    vessel: element.customData?.vessel,
    running: simulation ? !simulation.paused : undefined,
    strokeColor:
      element.strokeColor === "transparent" ? undefined : element.strokeColor,
    backgroundColor:
      element.backgroundColor === "transparent"
        ? undefined
        : element.backgroundColor,
    groupIds: element.groupIds?.length ? element.groupIds : undefined,
    locked: element.locked || undefined,
  });
};
