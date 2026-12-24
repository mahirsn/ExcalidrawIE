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
  solver: "rigid_body" | "formula" | "interaction" | "sandbox" | null;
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
      ],
      measurements: [
        ...["speed", "vx", "vy", "acceleration", "awayX", "awayY"],
        ...["displacement", "distance", "spinNow", "angleNow", "momentum"],
        ...["kinetic", "potential", "energy", "weightForce", "netForce"],
      ],
      limitations: [
        "Gravity is the same everywhere in a scene; bodies don't attract each other.",
        "What falls 500 m away from everything is stopped and told as `gone`.",
        "An ellipse that is no circle has eight corners.",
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
        "Surfaces may stay up to 3 mm apart.",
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
      elements: ["line whose end points at a body"],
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
      elements: ["line with behaves: rope"],
      properties: ["length"],
      measurements: ["linkLength", "tension"],
      limitations: [
        "A rope is straight from end to end: it goes over no pulley and around nothing.",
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
    "drag",
    { en: "Drag that grows with speed", tr: "Hızla artan direnç" },
    {
      elements: BODIES,
      properties: ["drag"],
      measurements: ["speed"],
      limitations: ["F = −c·v only; not v², and not from size or shape."],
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
  planned(
    "pulley",
    "Pulleys and Atwood's machine",
    "Makara ve Atwood düzeneği",
    "A rope can't go over anything yet.",
  ),
  planned(
    "motor",
    "Motors, gears, hinges with friction",
    "Motor, dişli, sürtünmeli menteşe",
    "Only rods that turn freely.",
  ),
  planned(
    "material",
    "Materials with density",
    "Yoğunluğu olan malzemeler",
    "`weight` is kg per m² of the drawing, not a density.",
  ),
  planned(
    "fluid",
    "Buoyancy and fluids",
    "Kaldırma kuvveti ve sıvılar",
    "Nothing floats: a closed shape is empty.",
  ),
  planned(
    "animation",
    "Timeline and keyframes",
    "Zaman çizelgesi ve ana kareler",
    "Things move by physics, hands or formulas only.",
  ),
  planned(
    "optics",
    "Light rays, mirrors, lenses",
    "Işın, ayna, mercek",
    "Drawn rays are lines and don't bend.",
  ),
  planned(
    "wave",
    "Waves that travel in a medium",
    "Ortamda ilerleyen dalgalar",
    "Fields show formulas; no wave equation is solved.",
  ),
  planned(
    "electricity",
    "Charges and circuits",
    "Yükler ve devreler",
    "No solver.",
  ),
  planned(
    "magnetism",
    "Magnets and induction",
    "Mıknatıs ve indüksiyon",
    "No solver.",
  ),
  planned("thermodynamics", "Heat and gases", "Isı ve gazlar", "No solver."),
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
