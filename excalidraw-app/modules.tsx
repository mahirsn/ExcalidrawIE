/**
 * What this fork adds to Excalidraw, in one place: the app only renders
 * these three components, so upstream's updates merge without touching it.
 */
import {
  DotsHorizontalIcon,
  EmbedIcon,
  file,
  LoadIcon,
  MagicIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useI18n } from "@excalidraw/excalidraw/i18n";
import { MainMenu } from "@excalidraw/excalidraw/index";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { Agents, agentsDialogOpenAtom, useAgentMessages } from "./agents";
import { useSetAtom } from "./app-jotai";
import { BehaviorMenuItem, Behaviors } from "./behaviors";
import { DocumentBar } from "./documents";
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
  const simulations = useSimMessages();
  const pages = usePageMessages();
  const { t } = useI18n();
  return (
    <>
      <MainMenu.Item icon={file} onSelect={() => openPages(true)}>
        {pages.title}
      </MainMenu.Item>
      <MainMenu.Sub>
        <MainMenu.Sub.Trigger icon={DotsHorizontalIcon}>
          {t("toolBar.extraTools")}
        </MainMenu.Sub.Trigger>
        <MainMenu.Sub.Content>
          <MainMenu.Item
            icon={EmbedIcon}
            onSelect={() => openSimulations(true)}
          >
            {simulations.insert}
          </MainMenu.Item>
          <VoiceMenuItem />
          <BehaviorMenuItem />
          <WritingPadMenuItem />
        </MainMenu.Sub.Content>
      </MainMenu.Sub>
    </>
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
      <FullScreenMenuItem />
      <PensMenuItem />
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
