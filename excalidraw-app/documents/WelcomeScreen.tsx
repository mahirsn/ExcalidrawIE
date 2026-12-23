/**
 * What an empty note says, in place of Excalidraw's words about its own
 * service (`plugin.ts` puts it there): how to begin, and where it is kept.
 */
import { WelcomeScreen } from "@excalidraw/excalidraw/index";
import React from "react";

import { documentMessages } from "./messages";

import type * as Original from "../components/AppWelcomeScreen";

export const AppWelcomeScreen: typeof Original.AppWelcomeScreen = React.memo(
  ({ isCollabEnabled, onCollabDialogOpen }) => {
    const m = documentMessages();
    return (
      <WelcomeScreen>
        <WelcomeScreen.Hints.ToolbarHint>
          {m.startHere}
        </WelcomeScreen.Hints.ToolbarHint>
        <WelcomeScreen.Hints.HelpHint />
        <WelcomeScreen.Center>
          <WelcomeScreen.Center.Heading>
            {m.savedHere}
          </WelcomeScreen.Center.Heading>
          <WelcomeScreen.Center.Menu>
            <WelcomeScreen.Center.MenuItemHelp />
            {isCollabEnabled && (
              <WelcomeScreen.Center.MenuItemLiveCollaborationTrigger
                onSelect={() => onCollabDialogOpen()}
              />
            )}
          </WelcomeScreen.Center.Menu>
        </WelcomeScreen.Center>
      </WelcomeScreen>
    );
  },
);
