import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  gas: "Gas",
  is: "For gases it is",
  nothing: "Nothing",
  role_box: "Box",
  role_gas: "Gas",
  role_wall: "Wall",
  role_meter: "Meter",
  count: "Particles",
  temperature: "Temperature",
  sides: "Its sides",
  open: "At the start",
  plain: "Take no heat",
  shut: "Closed",
  opened: "Open",
  hintBox: "Draw where the gas is inside it",
  hintGas: "It starts here, in the color of this",
  hintWall: "A tap opens it while it plays",
  hintMeter: "Tells what is inside it",
  make: "Make a scene",
};
export type GasMessages = typeof en;
const tr: GasMessages = {
  gas: "Gaz",
  is: "Gaz için",
  nothing: "Hiçbiri",
  role_box: "Kap",
  role_gas: "Gaz",
  role_wall: "Bölme",
  role_meter: "Ölçer",
  count: "Tanecik",
  temperature: "Sıcaklık",
  sides: "Çeperi",
  open: "Başta",
  plain: "Isı almaz",
  shut: "Kapalı",
  opened: "Açık",
  hintBox: "Gazın yerini bunun içine çiz",
  hintGas: "Gaz burada, bunun renginde başlar",
  hintWall: "Oynarken dokununca açılır",
  hintMeter: "İçindekini ölçer",
  make: "Sahne yap",
};

export const useGasMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
