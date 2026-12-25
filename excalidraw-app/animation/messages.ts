import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  byHand: "Interaction",
  byForces: "Forces",
  byItself: "Animation",
  how: "It moves",
  none: "It has no steps yet.",
  add: "Add a step",
  show: "Show what it should do",
  follow: "Follow a line",
  carry: "Go along with…",
  recording:
    "Move, turn, size or color it the way it should become. It goes back afterwards.",
  done: "Done",
  cancel: "Cancel",
  pickLine: "Tap the line it should follow",
  pickCarrier: "Tap what it should go along with",
  nothing: "Nothing was changed.",
  begins: "Begins",
  takes: "Takes",
  sooner: "Sooner",
  later: "Later",
  shorter: "Shorter",
  longer: "Longer",
  remove: "Remove this step",
  make: "Make it playable",
  move: "Moves",
  turn: "Turns",
  size: "Grows or shrinks",
  fade: "Fades",
  color: "Changes color",
  along: "Follows a line",
  hold: "Goes along",
};

export type AnimationMessages = typeof en;

const tr: AnimationMessages = {
  byHand: "Etkileşim",
  byForces: "Kuvvet",
  byItself: "Animasyon",
  how: "Hareketi",
  none: "Henüz bir adımı yok.",
  add: "Adım ekle",
  show: "Yaparak göster",
  follow: "Çizgiyi izlesin",
  carry: "Bir nesneyle gitsin",
  recording:
    "Nesneyi olması gerektiği gibi taşı, döndür, büyüt ya da rengini değiştir. Sonra eski yerine döner.",
  done: "Bitti",
  cancel: "Vazgeç",
  pickLine: "İzleyeceği çizgiye dokun",
  pickCarrier: "Birlikte gideceği nesneye dokun",
  nothing: "Hiçbir şey değişmedi.",
  begins: "Başlar",
  takes: "Sürer",
  sooner: "Daha erken",
  later: "Daha geç",
  shorter: "Daha kısa",
  longer: "Daha uzun",
  remove: "Bu adımı sil",
  make: "Oynatılabilir yap",
  move: "Taşınır",
  turn: "Döner",
  size: "Boyu değişir",
  fade: "Solar ya da belirir",
  color: "Rengi değişir",
  along: "Çizgiyi izler",
  hold: "Birlikte gider",
};

export const useAnimationMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
