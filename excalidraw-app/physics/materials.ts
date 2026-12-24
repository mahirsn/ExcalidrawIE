/**
 * Densities in kg/m³, from OpenStax, University Physics 1, tables 14.1 and
 * 14.2: https://openstax.org/books/university-physics-volume-1/pages/14-1-fluids-density-and-pressure
 * At 0 °C, water at 4 °C.
 */
export const DENSITY = {
  pine: 373,
  oak: 710,
  ice: 917,
  water: 1000,
  seaWater: 1030,
  oliveOil: 920,
  alcohol: 806,
  glycerin: 1260,
  mercury: 13_600,
  concrete: 2400,
  glass: 2600,
  aluminium: 2700,
  iron: 7860,
  copper: 8920,
  lead: 11_300,
  gold: 19_300,
  air: 1.29,
  helium: 0.18,
} as const;
