import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  circuit: "Circuit",
  is: "In a circuit it is",
  nothing: "Nothing",
  battery: "Battery",
  resistor: "Resistor",
  lamp: "Lamp",
  switch: "Switch",
  capacitor: "Capacitor",
  ammeter: "Ammeter",
  voltmeter: "Voltmeter",
  volts: "Voltage",
  ohms: "Resistance",
  farads: "Capacitance",
  closed: "At the start",
  isClosed: "Closed",
  isOpen: "Open",
  wires: "Lines that end at them are wires",
  make: "Make a scene",
};
export type CircuitMessages = typeof en;
const tr: CircuitMessages = {
  circuit: "Devre",
  is: "Devrede",
  nothing: "Hiçbiri",
  battery: "Pil",
  resistor: "Direnç",
  lamp: "Lamba",
  switch: "Anahtar",
  capacitor: "Kondansatör",
  ammeter: "Ampermetre",
  voltmeter: "Voltmetre",
  volts: "Gerilimi",
  ohms: "Direnci",
  farads: "Sığası",
  closed: "Başta",
  isClosed: "Kapalı",
  isOpen: "Açık",
  wires: "Bunlarda biten çizgiler kablodur",
  make: "Sahne yap",
};

export const useCircuitMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
