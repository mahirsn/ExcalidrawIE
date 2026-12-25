import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  gas: "Gas",
  is: "For gases it is",
  nothing: "Nothing",
  role_box: "Box",
  role_gas: "Gas",
  role_wall: "Wall",
  role_meter: "Meter",
  role_chamber: "Chamber",
  mass: "Species",
  hintChamber:
    "Its line holds the gas; where it is erased the gas goes through",
  count: "Particles",
  temperature: "Temperature",
  sides: "Its sides",
  open: "At the start",
  plain: "Take no heat",
  shut: "Closed",
  opened: "Open",
  hintBox: "Draw where the gas is inside it",
  hintWall: "A tap opens it while it plays",
  hintMeter: "Tells what is inside it",
  make: "Make a scene",
};
export type GasMessages = typeof en;
const tr: GasMessages = {
  gas: "Gaz",
  is: "Gaz için",
  nothing: "Hiçbiri",
  role_box: "Kutu",
  role_gas: "Gaz",
  role_wall: "Bölme",
  role_meter: "Ölçer",
  role_chamber: "Hazne",
  mass: "Gaz türü",
  hintChamber: "Çizgisi gazı tutar; silinen yerden gaz geçer",
  count: "Tanecik sayısı",
  temperature: "Sıcaklık",
  sides: "Çeper sıcaklığı",
  open: "Başlangıçta",
  plain: "Adyabatik",
  shut: "Kapalı",
  opened: "Açık",
  hintBox: "Gazın yerini bunun içine çiz",
  hintWall: "Oynarken dokununca açılır",
  hintMeter: "İçindekini ölçer",
  make: "Sahne yap",
};

export const useGasMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
