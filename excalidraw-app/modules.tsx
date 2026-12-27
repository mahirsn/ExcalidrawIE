/**
 * What this fork adds to Excalidraw, in one place: the app only renders
 * these three components, so upstream's updates merge without touching it.
 */
import {
  EmbedIcon,
  file,
  LoadIcon,
  MagicIcon,
} from "@excalidraw/excalidraw/components/icons";
import { MainMenu } from "@excalidraw/excalidraw/index";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { Agents, agentsDialogOpenAtom, useAgentMessages } from "./agents";
import { useSetAtom } from "./app-jotai";
import { Behaviors } from "./behaviors";
import { DocumentBar } from "./documents";
import { Eraser } from "./eraser";
import { Ergonomics, ErgonomicsItems } from "./ergonomics";
import { FullScreen, FullScreenItem } from "./fullScreen";
import { Ink } from "./ink";
import { TextLinks } from "./links";
import { later } from "./later";
import { isNativeApp } from "./native";
import { Pages, pagesDialogOpenAtom, usePageMessages } from "./pages";
import { PenRemote } from "./penRemote";
import { Pens } from "./pens";
import { PhoneMessages } from "./phoneMessages";
import { RoomLinks } from "./room";
import { RoomPdfs } from "./room/pdfs";
import { Shapes } from "./shapes";
import {
  simulationDialogOpenAtom,
  Simulations,
  useSimMessages,
} from "./simulations";
import { ToolbarItems } from "./toolbarItems";
import { updateDialogOpenAtom, Updates, useUpdateMessages } from "./update";
import { Voice, VoiceMenuItem } from "./voice";
import { WritingPad, WritingPadMenuItem } from "./writingPad";

const Circuits = later(async () => (await import("./circuits")).Circuits);
const Optics = later(async () => (await import("./optics")).Optics);
const Physics = later(async () => (await import("./physics")).Physics);
const Scenes = later(async () => (await import("./scenes")).Scenes);

const SimulationItem = () => {
  const open = useSetAtom(simulationDialogOpenAtom);
  return (
    <MainMenu.Item icon={EmbedIcon} onSelect={() => open(true)}>
      {useSimMessages().insert}
    </MainMenu.Item>
  );
};

/** What is put on the page, or done with it, is with the tools. */
const TOOLS = (
  <>
    <SimulationItem />
    <VoiceMenuItem />
    <WritingPadMenuItem />
    <FullScreenItem />
  </>
);

export const Modules = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => (
  <>
    <DocumentBar excalidrawAPI={excalidrawAPI} />
    <Simulations excalidrawAPI={excalidrawAPI} />
    <Pages excalidrawAPI={excalidrawAPI} />
    <Ink excalidrawAPI={excalidrawAPI} />
    <Pens excalidrawAPI={excalidrawAPI} />
    <PenRemote excalidrawAPI={excalidrawAPI} />
    <Eraser excalidrawAPI={excalidrawAPI} />
    <Shapes excalidrawAPI={excalidrawAPI} />
    <Optics excalidrawAPI={excalidrawAPI} />
    <Circuits excalidrawAPI={excalidrawAPI} />
    <Physics excalidrawAPI={excalidrawAPI} />
    <Scenes excalidrawAPI={excalidrawAPI} />
    <Behaviors excalidrawAPI={excalidrawAPI} />
    <Voice excalidrawAPI={excalidrawAPI} />
    <WritingPad excalidrawAPI={excalidrawAPI} />
    <TextLinks excalidrawAPI={excalidrawAPI} />
    <FullScreen />
    <Ergonomics />
    <PhoneMessages excalidrawAPI={excalidrawAPI} />
    <ToolbarItems items={TOOLS} />
    <Updates />
    <RoomLinks />
    <RoomPdfs excalidrawAPI={excalidrawAPI} />
    <Agents excalidrawAPI={excalidrawAPI} />
  </>
);

export const ModuleMenuItems = () => {
  const openPages = useSetAtom(pagesDialogOpenAtom);
  return (
    <MainMenu.Item icon={file} onSelect={() => openPages(true)}>
      {usePageMessages().title}
    </MainMenu.Item>
  );
};

/** At the end of the editor's own preferences. */
export const ModulePreferences = () => {
  const openAgents = useSetAtom(agentsDialogOpenAtom);
  const openUpdates = useSetAtom(updateDialogOpenAtom);
  const agents = useAgentMessages();
  const updates = useUpdateMessages();
  return (
    <>
      <MainMenu.Separator />
      <ErgonomicsItems />
      <MainMenu.Item icon={MagicIcon} onSelect={() => openAgents(true)}>
        {agents.title}
      </MainMenu.Item>
      {isNativeApp() && (
        <MainMenu.Item icon={LoadIcon} onSelect={() => openUpdates(true)}>
          {updates.title}
        </MainMenu.Item>
      )}
    </>
  );
};
