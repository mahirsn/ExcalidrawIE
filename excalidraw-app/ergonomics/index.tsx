/**
 * Where the tools are for the hand that writes: at the top or the bottom, and
 * the properties at the left or the right. A phone has them at the bottom.
 */
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import DropdownMenuItemCheckbox from "@excalidraw/excalidraw/components/dropdownMenu/DropdownMenuItemCheckbox";
import { useI18n } from "@excalidraw/excalidraw/i18n";
import { useEditorInterface } from "@excalidraw/excalidraw/index";
import { useEffect } from "react";

import { useAtom, useAtomValue } from "../app-jotai";

import { ergonomicsAtom } from "./state";

import "./ergonomics.scss";

const useMessages = () =>
  useI18n().langCode.startsWith("tr")
    ? { low: "Araç çubuğu altta", left: "Sol elle yazıyorum" }
    : { low: "Toolbar at the bottom", left: "I write with my left hand" };

const KINDS = ["low", "left"] as const;

export const ErgonomicsItems = () => {
  const [ergonomics, set] = useAtom(ergonomicsAtom);
  const { formFactor } = useEditorInterface();
  const m = useMessages();
  return formFactor === "phone" ? null : (
    <>
      {KINDS.map((kind) => (
        <DropdownMenuItemCheckbox
          key={kind}
          checked={ergonomics[kind]}
          onSelect={(event) => {
            set({ [kind]: !ergonomics[kind] });
            // it is seen at once
            event.preventDefault();
          }}
        >
          {m[kind]}
        </DropdownMenuItemCheckbox>
      ))}
    </>
  );
};

export const Ergonomics = () => {
  const { low, left } = useAtomValue(ergonomicsAtom);
  const { container } = useExcalidrawContainer();
  const isPhone = useEditorInterface().formFactor === "phone";
  useEffect(() => {
    container?.classList.toggle("mms-tools-low", low && !isPhone);
    container?.classList.toggle("mms-left-handed", left && !isPhone);
    return () =>
      container?.classList.remove("mms-tools-low", "mms-left-handed");
  }, [container, low, left, isPhone]);
  return null;
};
