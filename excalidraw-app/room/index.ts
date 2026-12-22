import { useEffect } from "react";

import { appJotaiStore } from "../app-jotai";
import { activeRoomLinkAtom } from "../collab/Collab";
import { isNativeApp } from "../native";

/**
 * The app's own address means nothing to anybody else: links made in the
 * Android app lead to the site.
 */
export const publicLink = (link: string) =>
  isNativeApp() && link.startsWith(window.location.origin)
    ? import.meta.env.VITE_APP_WS_SERVER_URL +
      link.slice(window.location.origin.length)
    : link;

export const RoomLinks = () => {
  useEffect(() => {
    const update = () => {
      const link = appJotaiStore.get(activeRoomLinkAtom);
      if (link && publicLink(link) !== link) {
        appJotaiStore.set(activeRoomLinkAtom, publicLink(link));
      }
    };
    update();
    return appJotaiStore.sub(activeRoomLinkAtom, update);
  }, []);
  return null;
};
