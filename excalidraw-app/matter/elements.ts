/**
 * The elements, from PubChem's periodic table (National Library of Medicine):
 * https://pubchem.ncbi.nlm.nih.gov/periodic-table — melting and boiling points
 * in K, densities in g/cm³, gases at 0 °C. What nobody has measured is left
 * out there and here. One a line: symbol, name, Turkish name, u, group block,
 * state (? where it is only expected), melts, boils, density.
 */
import type { MatterState } from "./presets";

const ROWS = `
H Hydrogen Hidrojen 1.008 n g 13.81 20.28 0.00008988
He Helium Helyum 4.0026 g g 0.95 4.22 0.0001785
Li Lithium Lityum 7 a s 453.65 1615 0.534
Be Beryllium Berilyum 9.012183 e s 1560 2744 1.85
B Boron Bor 10.81 m s 2348 4273 2.37
C Carbon Karbon 12.011 n s 3823 4098 2.2670
N Nitrogen Azot 14.007 n g 63.15 77.36 0.0012506
O Oxygen Oksijen 15.999 n g 54.36 90.2 0.001429
F Fluorine Flor 18.99840316 h g 53.53 85.03 0.001696
Ne Neon Neon 20.18 g g 24.56 27.07 0.0008999
Na Sodium Sodyum 22.9897693 a s 370.95 1156 0.97
Mg Magnesium Magnezyum 24.305 e s 923 1363 1.74
Al Aluminum Alüminyum 26.981538 p s 933.437 2792 2.70
Si Silicon Silisyum 28.085 m s 1687 3538 2.3296
P Phosphorus Fosfor 30.973762 n s 317.3 553.65 1.82
S Sulfur Kükürt 32.07 n s 388.36 717.75 2.067
Cl Chlorine Klor 35.45 h g 171.65 239.11 0.003214
Ar Argon Argon 39.9 g g 83.8 87.3 0.0017837
K Potassium Potasyum 39.0983 a s 336.53 1032 0.89
Ca Calcium Kalsiyum 40.08 e s 1115 1757 1.54
Sc Scandium Skandiyum 44.95591 t s 1814 3109 2.99
Ti Titanium Titanyum 47.867 t s 1941 3560 4.5
V Vanadium Vanadyum 50.9415 t s 2183 3680 6.0
Cr Chromium Krom 51.996 t s 2180 2944 7.15
Mn Manganese Mangan 54.93804 t s 1519 2334 7.3
Fe Iron Demir 55.84 t s 1811 3134 7.874
Co Cobalt Kobalt 58.93319 t s 1768 3200 8.86
Ni Nickel Nikel 58.693 t s 1728 3186 8.912
Cu Copper Bakır 63.55 t s 1357.77 2835 8.933
Zn Zinc Çinko 65.4 t s 692.68 1180 7.134
Ga Gallium Galyum 69.723 p s 302.91 2477 5.91
Ge Germanium Germanyum 72.63 m s 1211.4 3106 5.323
As Arsenic Arsenik 74.92159 m s 1090 887 5.776
Se Selenium Selenyum 78.97 n s 493.65 958 4.809
Br Bromine Brom 79.9 h l 265.95 331.95 3.11
Kr Krypton Kripton 83.8 g g 115.79 119.93 0.003733
Rb Rubidium Rubidyum 85.468 a s 312.46 961 1.53
Sr Strontium Stronsiyum 87.62 e s 1050 1655 2.64
Y Yttrium İtriyum 88.90584 t s 1795 3618 4.47
Zr Zirconium Zirkonyum 91.22 t s 2128 4682 6.52
Nb Niobium Niyobyum 92.90637 t s 2750 5017 8.57
Mo Molybdenum Molibden 95.95 t s 2896 4912 10.2
Tc Technetium Teknesyum 96.906366 t s 2430 4538 11
Ru Ruthenium Rutenyum 101.1 t s 2607 4423 12.1
Rh Rhodium Rodyum 102.9055 t s 2237 3968 12.4
Pd Palladium Paladyum 106.42 t s 1828.05 3236 12.0
Ag Silver Gümüş 107.868 t s 1234.93 2435 10.501
Cd Cadmium Kadmiyum 112.41 t s 594.22 1040 8.69
In Indium İndiyum 114.818 p s 429.75 2345 7.31
Sn Tin Kalay 118.71 p s 505.08 2875 7.287
Sb Antimony Antimon 121.76 m s 903.78 1860 6.685
Te Tellurium Tellür 127.6 m s 722.66 1261 6.232
I Iodine İyot 126.9045 h s 386.85 457.55 4.93
Xe Xenon Ksenon 131.29 g g 161.36 165.03 0.005887
Cs Cesium Sezyum 132.905452 a s 301.59 944 1.93
Ba Barium Baryum 137.33 e s 1000 2170 3.62
La Lanthanum Lantan 138.9055 l s 1191 3737 6.15
Ce Cerium Seryum 140.116 l s 1071 3697 6.770
Pr Praseodymium Praseodimyum 140.90766 l s 1204 3793 6.77
Nd Neodymium Neodimyum 144.24 l s 1294 3347 7.01
Pm Promethium Prometyum 144.91275 l s 1315 3273 7.26
Sm Samarium Samaryum 150.4 l s 1347 2067 7.52
Eu Europium Evropiyum 151.964 l s 1095 1802 5.24
Gd Gadolinium Gadolinyum 157.25 l s 1586 3546 7.90
Tb Terbium Terbiyum 158.92535 l s 1629 3503 8.23
Dy Dysprosium Disprosyum 162.5 l s 1685 2840 8.55
Ho Holmium Holmiyum 164.93033 l s 1747 2973 8.80
Er Erbium Erbiyum 167.26 l s 1802 3141 9.07
Tm Thulium Tulyum 168.93422 l s 1818 2223 9.32
Yb Ytterbium İterbiyum 173.05 l s 1092 1469 6.90
Lu Lutetium Lutesyum 174.9667 l s 1936 3675 9.84
Hf Hafnium Hafniyum 178.49 t s 2506 4876 13.3
Ta Tantalum Tantal 180.9479 t s 3290 5731 16.4
W Tungsten Tungsten 183.84 t s 3695 5828 19.3
Re Rhenium Renyum 186.207 t s 3459 5869 20.8
Os Osmium Osmiyum 190.2 t s 3306 5285 22.57
Ir Iridium İridyum 192.22 t s 2719 4701 22.42
Pt Platinum Platin 195.08 t s 2041.55 4098 21.46
Au Gold Altın 196.96657 t s 1337.33 3129 19.282
Hg Mercury Cıva 200.59 t l 234.32 629.88 13.5336
Tl Thallium Talyum 204.383 p s 577 1746 11.8
Pb Lead Kurşun 207 p s 600.61 2022 11.342
Bi Bismuth Bizmut 208.9804 p s 544.55 1837 9.807
Po Polonium Polonyum 208.982429 m s 527 1235 9.32
At Astatine Astatin 209.98715 h s 575  7
Rn Radon Radon 222.01757 g g 202 211.45 0.00973
Fr Francium Fransiyum 223.019734 a s 300  
Ra Radium Radyum 226.025407 e s 973 1413 5
Ac Actinium Aktinyum 227.02775 c s 1324 3471 10.07
Th Thorium Toryum 232.038 c s 2023 5061 11.72
Pa Protactinium Protaktinyum 231.03588 c s 1845  15.37
U Uranium Uranyum 238.0289 c s 1408 4404 18.95
Np Neptunium Neptünyum 237.04817 c s 917 4175 20.25
Pu Plutonium Plütonyum 244.064192 c s 913 3501 19.84
Am Americium Amerikyum 243.061381 c s 1449 2284 13.69
Cm Curium Küriyum 247.07035 c s 1618 3400 13.51
Bk Berkelium Berkelyum 247.07031 c s 1323  14
Cf Californium Kaliforniyum 251.07958 c s 1173  
Es Einsteinium Aynştaynyum 252.0829 c s 1133  
Fm Fermium Fermiyum 257.09509 c s 1800  
Md Mendelevium Mendelevyum 258.09843 c s 1100  
No Nobelium Nobelyum 259.10099 c s 1100  
Lr Lawrencium Lavrensiyum 266.12 c s 1900  
Rf Rutherfordium Rutherfordiyum 267.122 t s   
Db Dubnium Dubniyum 268.126 t s   
Sg Seaborgium Seaborgiyum 269.128 t s   
Bh Bohrium Bohriyum 270.133 t s   
Hs Hassium Hassiyum 271.137 t s   
Mt Meitnerium Meitneriyum 278.157 t s   
Ds Darmstadtium Darmstadtiyum 282.166 t s?   
Rg Roentgenium Röntgenyum 282.17 t s?   
Cn Copernicium Kopernikyum 286.179 t s?   
Nh Nihonium Nihonyum 286.183 p s?   
Fl Flerovium Flerovyum 291.195 p s?   
Mc Moscovium Moskovyum 286.19 p s?   
Lv Livermorium Livermoryum 293.205 p s?   
Ts Tennessine Tennesin 294.211 h s?   
Og Oganesson Oganesson 295.216 g g?   
`;

const BLOCKS = {
  n: "nonmetal",
  g: "noble",
  a: "alkali",
  e: "earth",
  m: "metalloid",
  h: "halogen",
  p: "post",
  t: "transition",
  l: "lanthanide",
  c: "actinide",
} as const;
export type Block = typeof BLOCKS[keyof typeof BLOCKS];

export type Element = {
  number: number;
  symbol: string;
  name: string;
  turkish: string;
  /** u, or g/mol */
  weight: number;
  block: Block;
  state: MatterState;
  /** nobody has seen enough of it to know */
  isExpected: boolean;
  /** K */
  melts?: number;
  boils?: number;
  /** kg/m³ */
  density?: number;
};

const STATE = { s: "solid", l: "liquid", g: "gas" } as const;
const known = (text: string, times = 1) =>
  text ? { value: Number(text) * times } : null;

export const ELEMENTS: readonly Element[] = ROWS.trim()
  .split("\n")
  .map((row, i) => {
    const [symbol, name, turkish, weight, block, state, ...more] =
      row.split(" ");
    const [melts, boils] = more.map((text) => known(text));
    const density = known(more[2], 1000);
    return {
      ...{ number: i + 1, symbol, name, turkish, weight: Number(weight) },
      block: BLOCKS[block as keyof typeof BLOCKS],
      state: STATE[state[0] as keyof typeof STATE],
      isExpected: state.length > 1,
      ...(melts && { melts: melts.value }),
      ...(boils && { boils: boils.value }),
      ...(density && { density: density.value }),
    };
  });

/** Where it stands in the table of 18 columns; the f block in rows 9 and 10. */
export const placeOf = (
  number: number,
): readonly [row: number, column: number] => {
  if (number >= 57 && number <= 70) {
    return [9, number - 54];
  }
  if (number >= 89 && number <= 102) {
    return [10, number - 86];
  }
  const ends = [0, 2, 10, 18, 36, 54, 86, 118];
  const row = ends.findIndex((end) => number <= end);
  const first = number - ends[row - 1];
  const left = ends[row] - number;
  // counted from the side that has no gap before it
  return [row, first <= (row === 1 ? 1 : 2) ? first : 18 - left];
};
