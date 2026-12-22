/**
 * What this fork adds to Excalidraw, in one place: the app only renders
 * these two components, so upstream's updates merge without touching it.
 */
import {
  EmbedIcon,
  file,
  LoadIcon,
} from "@excalidraw/excalidraw/components/icons";
import { MainMenu } from "@excalidraw/excalidraw/index";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useSetAtom } from "./app-jotai";
import { isNativeApp } from "./native";
import { Pages, pagesDialogOpenAtom, usePageMessages } from "./pages";
import { Pens } from "./pens";
import { RoomLinks } from "./room";
import { Shapes } from "./shapes";
import {
  simulationDialogOpenAtom,
  Simulations,
  useSimMessages,
} from "./simulations";
import { updateDialogOpenAtom, Updates, useUpdateMessages } from "./update";

export const Modules = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => (
  <>
    <Simulations excalidrawAPI={excalidrawAPI} />
    <Pages excalidrawAPI={excalidrawAPI} />
    <Pens excalidrawAPI={excalidrawAPI} />
    <Shapes excalidrawAPI={excalidrawAPI} />
    <Updates />
    <RoomLinks />
  </>
);

export const ModuleMenuItems = () => {
  const openSimulations = useSetAtom(simulationDialogOpenAtom);
  const openPages = useSetAtom(pagesDialogOpenAtom);
  const openUpdates = useSetAtom(updateDialogOpenAtom);
  const simulations = useSimMessages();
  const pages = usePageMessages();
  const updates = useUpdateMessages();
  return (
    <>
      <MainMenu.Item icon={EmbedIcon} onSelect={() => openSimulations(true)}>
        {simulations.insert}
      </MainMenu.Item>
      <MainMenu.Item icon={file} onSelect={() => openPages(true)}>
        {pages.title}
      </MainMenu.Item>
      {isNativeApp() && (
        <MainMenu.Item icon={LoadIcon} onSelect={() => openUpdates(true)}>
          {updates.title}
        </MainMenu.Item>
      )}
    </>
  );
};
