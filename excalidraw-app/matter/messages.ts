import { useI18n } from "@excalidraw/excalidraw/i18n";

import type { MatterState, PresetName, Quantity } from "./presets";

const en = {
  title: "Matter",
  choose: "Select a shape in the drawing.",
  none: "None",
  own: "My own",
  ownName: "X",
  name: "Name",
  table: "Periodic table",
  pure: "Substances",
  soluble: "Dissolve in water",
  state: "State",
  states: { solid: "Solid", liquid: "Liquid", gas: "Gas" } as Record<
    MatterState,
    string
  >,
  sections: {
    light: "Light",
    touch: "Contact",
    heat: "Heat",
    dissolving: "Dissolving",
  },
  make: "Make a scene",
  presets: {
    ...{ water: "Water", oil: "Oil", alcohol: "Alcohol" },
    ...{ glycerin: "Glycerin", mercury: "Mercury", ice: "Ice" },
    ...{ glass: "Glass", diamond: "Diamond", wood: "Wood" },
    ...{ rubber: "Rubber", stone: "Stone", aluminium: "Aluminium" },
    ...{ iron: "Iron", copper: "Copper", salt: "Salt" },
    ...{ saltpetre: "Potassium nitrate", sodiumNitrate: "Sodium nitrate" },
    ...{ sugar: "Sugar", blueVitriol: "Copper sulfate" },
    ...{ permanganate: "Permanganate", dichromate: "Dichromate" },
    ...{ lime: "Slaked lime", air: "Air", carbonDioxide: "Carbon dioxide" },
  } as Record<PresetName, string>,
  quantities: {
    ...{ density: "Density", clear: "Lets light through" },
    ...{ index: "Refractive index", abbe: "Abbe number" },
    ...{ absorbs: "Absorbs per metre", friction: "Friction" },
    ...{ bounce: "Bounce", melts: "Melts at", boils: "Boils at" },
    ...{ solid: "Heat capacity, solid", liquid: "Heat capacity, liquid" },
    ...{ steam: "Heat capacity, gas", fusion: "Heat of melting" },
    ...{ vapor: "Heat of boiling", polar: "Dissolves salts" },
    ...{ cold: "Solubility at 0 °C", hot: "Solubility at 100 °C" },
    ...{ cools: "Heat it takes", dissolved: "Density once dissolved" },
    ...{ bends: "Adds to the index", grain: "Size of a grain" },
    molar: "Molar mass",
  } as Record<Quantity, string>,
};
export type MatterMessages = typeof en;

const tr: MatterMessages = {
  title: "Madde",
  choose: "Çizimden bir şekil seç.",
  none: "Yok",
  own: "Kendi maddem",
  ownName: "X",
  name: "Adı",
  table: "Periyodik tablo",
  pure: "Maddeler",
  soluble: "Suda çözünenler",
  state: "Hâli",
  states: { solid: "Katı", liquid: "Sıvı", gas: "Gaz" },
  sections: {
    light: "Işık",
    touch: "Temas",
    heat: "Isı",
    dissolving: "Çözünme",
  },
  make: "Sahne yap",
  presets: {
    ...{ water: "Su", oil: "Yağ", alcohol: "Alkol" },
    ...{ glycerin: "Gliserin", mercury: "Cıva", ice: "Buz" },
    ...{ glass: "Cam", diamond: "Elmas", wood: "Tahta" },
    ...{ rubber: "Lastik", stone: "Taş", aluminium: "Alüminyum" },
    ...{ iron: "Demir", copper: "Bakır", salt: "Tuz" },
    ...{ saltpetre: "Potasyum nitrat", sodiumNitrate: "Sodyum nitrat" },
    ...{ sugar: "Şeker", blueVitriol: "Göztaşı" },
    ...{ permanganate: "Permanganat", dichromate: "Dikromat" },
    ...{ lime: "Sönmüş kireç", air: "Hava", carbonDioxide: "Karbondioksit" },
  },
  quantities: {
    ...{ density: "Yoğunluk", clear: "Işığı geçirir" },
    ...{ index: "Kırılma indisi", abbe: "Abbe sayısı" },
    ...{ absorbs: "Metrede soğurma", friction: "Sürtünme" },
    ...{ bounce: "Sekme", melts: "Erime noktası", boils: "Kaynama noktası" },
    ...{ solid: "Öz ısı, katı", liquid: "Öz ısı, sıvı" },
    ...{ steam: "Öz ısı, gaz", fusion: "Erime ısısı" },
    ...{ vapor: "Buharlaşma ısısı", polar: "Tuzları çözer" },
    ...{ cold: "0 °C'de çözünürlük", hot: "100 °C'de çözünürlük" },
    ...{ cools: "Çözünürken aldığı ısı", dissolved: "Çözünmüşken yoğunluk" },
    ...{ bends: "İndise katkısı", grain: "Tane boyu" },
    molar: "Mol kütlesi",
  },
};

export const useMatterMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
