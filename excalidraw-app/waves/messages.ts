import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  waves: "Waves",
  is: "For waves it is",
  nothing: "Nothing",
  tank: "Water",
  source: "A source",
  barrier: "A barrier",
  medium: "Shallow water",
  probe: "A gauge",
  speed: "Speed",
  frequency: "Frequency",
  damping: "Dies away",
  no: "No",
  slowly: "Slowly",
  quickly: "Quickly",
  play: "Waves run in a scene",
  make: "Make a scene",
};
export type WaveMessages = typeof en;
const tr: WaveMessages = {
  waves: "Dalga",
  is: "Dalga için",
  nothing: "Hiçbiri",
  tank: "Su",
  source: "Kaynak",
  barrier: "Engel",
  medium: "Sığ su",
  probe: "Ölçer",
  speed: "Hızı",
  frequency: "Frekansı",
  damping: "Sönsün",
  no: "Hayır",
  slowly: "Yavaş",
  quickly: "Çabuk",
  play: "Dalgalar sahnede ilerler",
  make: "Sahne yap",
};

export const useWaveMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
