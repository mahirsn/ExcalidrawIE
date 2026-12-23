/**
 * What this fork adds to Excalidraw, in one place: the app only renders
 * these two components, so upstream's updates merge without touching it.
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
import { BehaviorMenuItem, Behaviors } from "./behaviors";
import { DocumentBar, DocumentMenuItem } from "./documents";
import { Eraser } from "./eraser";
import { FullScreen, FullScreenMenuItem } from "./fullScreen";
import { TextLinks } from "./links";
import { isNativeApp } from "./native";
import { Pages, pagesDialogOpenAtom, usePageMessages } from "./pages";
import { PenRemote } from "./penRemote";
import { Pens, PensMenuItem } from "./pens";
import { Physics } from "./physics";
import { RoomLinks } from "./room";
import { RoomPdfs } from "./room/pdfs";
import { Shapes } from "./shapes";
import {
  simulationDialogOpenAtom,
  Simulations,
  useSimMessages,
} from "./simulations";
import { updateDialogOpenAtom, Updates, useUpdateMessages } from "./update";
import { Voice, VoiceMenuItem } from "./voice";
import { WritingPad, WritingPadMenuItem } from "./writingPad";

export const Modules = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => (
  <>
    <DocumentBar excalidrawAPI={excalidrawAPI} />
    <Simulations excalidrawAPI={excalidrawAPI} />
    <Pages excalidrawAPI={excalidrawAPI} />
    <Pens excalidrawAPI={excalidrawAPI} />
    <PenRemote excalidrawAPI={excalidrawAPI} />
    <Eraser excalidrawAPI={excalidrawAPI} />
    <Shapes excalidrawAPI={excalidrawAPI} />
    <Physics excalidrawAPI={excalidrawAPI} />
    <Behaviors excalidrawAPI={excalidrawAPI} />
    <Voice excalidrawAPI={excalidrawAPI} />
    <WritingPad excalidrawAPI={excalidrawAPI} />
    <TextLinks excalidrawAPI={excalidrawAPI} />
    <FullScreen />
    <Updates />
    <RoomLinks />
    <RoomPdfs excalidrawAPI={excalidrawAPI} />
    <Agents />
  </>
);

export const ModuleMenuItems = () => {
  const openSimulations = useSetAtom(simulationDialogOpenAtom);
  const openPages = useSetAtom(pagesDialogOpenAtom);
  const openAgents = useSetAtom(agentsDialogOpenAtom);
  const openUpdates = useSetAtom(updateDialogOpenAtom);
  const simulations = useSimMessages();
  const pages = usePageMessages();
  const agents = useAgentMessages();
  const updates = useUpdateMessages();
  return (
    <>
      <DocumentMenuItem />
      <MainMenu.Item icon={EmbedIcon} onSelect={() => openSimulations(true)}>
        {simulations.insert}
      </MainMenu.Item>
      <MainMenu.Item icon={file} onSelect={() => openPages(true)}>
        {pages.title}
      </MainMenu.Item>
      <VoiceMenuItem />
      <BehaviorMenuItem />
      <PensMenuItem />
      <WritingPadMenuItem />
      <FullScreenMenuItem />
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
