import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  title: "Pressure",
  role_vessel: "Vessel",
  role_pipe: "Pipe with a valve",
  nothing: "Nothing",
  volume: "Volume",
  pressure: "Pressure",
  temperature: "Temperature",
  takes: "Evens out in",
  open: "Valve",
  shut: "Closed",
  opened: "Open",
  hintVessel: "Join it to another one with a line",
  hintPipe: "Draw it from one shape to another. A tap on the valve turns it",
  particles: "Particles",
  make: "Make a scene",
};
export type VesselMessages = typeof en;
const tr: VesselMessages = {
  title: "Basınç",
  role_vessel: "Kap",
  role_pipe: "Vanalı boru",
  nothing: "Hiçbiri",
  volume: "Hacim",
  pressure: "Basınç",
  temperature: "Sıcaklık",
  takes: "Eşitlenme süresi",
  open: "Vana",
  shut: "Kapalı",
  opened: "Açık",
  hintVessel: "Bir çizgiyle başka bir kaba bağla",
  hintPipe: "Bir şekilden ötekine çiz. Vanaya dokununca açılır, kapanır",
  particles: "Tanecikler",
  make: "Sahne yap",
};

export const useVesselMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
