import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  heat: "Heat",
  is: "For heat it is",
  nothing: "Nothing",
  role_body: "Body",
  role_heater: "Heater",
  role_rod: "Conductor",
  role_thermometer: "Thermometer",
  substance: "Made of",
  water: "Water",
  aluminium: "Aluminium",
  iron: "Iron",
  copper: "Copper",
  warmth: "At the start",
  watts: "Gives",
  weight: "Mass",
  works: "Heater",
  on: "On",
  off: "Off",
  heats: "It heats",
  nobody: "Nothing: it has to touch a body",
  conducts: "Conducts",
  make: "Make a scene",
};
export type HeatMessages = typeof en;
const tr: HeatMessages = {
  heat: "Isı",
  is: "Isı için",
  nothing: "Hiçbiri",
  role_body: "Cisim",
  role_heater: "Isıtıcı",
  role_rod: "İletken",
  role_thermometer: "Termometre",
  substance: "Maddesi",
  water: "Su",
  aluminium: "Alüminyum",
  iron: "Demir",
  copper: "Bakır",
  warmth: "Başta",
  watts: "Gücü",
  weight: "Kütlesi",
  works: "Isıtıcı",
  on: "Açık",
  off: "Kapalı",
  heats: "Isıttığı",
  nobody: "Hiçbiri: bir cisme değmeli",
  conducts: "İletimi",
  make: "Sahne yap",
};

export const useHeatMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
