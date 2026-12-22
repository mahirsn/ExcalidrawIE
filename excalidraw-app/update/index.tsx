/**
 * Updates of the Android app: a notice when a newer release is out, and the
 * update itself from inside the app. Does nothing in a browser.
 */
import { Dialog } from "@excalidraw/excalidraw/components/Dialog";
import { FilledButton } from "@excalidraw/excalidraw/components/FilledButton";
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { atom, useAtom } from "../app-jotai";
import { getAppVersion, installUpdate, isNativeApp } from "../native";

import { useUpdateMessages } from "./messages";
import { fetchLatestRelease, isNewer } from "./release";

import "./update.scss";

import type { Release } from "./release";

export { useUpdateMessages } from "./messages";

export const updateDialogOpenAtom = atom(false);

const HOUR = 60 * 60 * 1000;
const CHECK_EVERY = 6 * HOUR;
const LATER = 24 * HOUR;
const LATER_KEY = "mms-update-later";

const isPutOff = (version: string) => {
  try {
    const later = JSON.parse(localStorage.getItem(LATER_KEY) ?? "null");
    return later?.version === version && Date.now() - later.at < LATER;
  } catch {
    return false;
  }
};

type Check = "checking" | "failed" | "done";
type Install = number | "opening" | "failed" | null;

const NativeUpdates = () => {
  const m = useUpdateMessages();
  const { container } = useExcalidrawContainer();
  const [open, setOpen] = useAtom(updateDialogOpenAtom);
  const [version, setVersion] = useState<string | null>(null);
  const [release, setRelease] = useState<Release | null>(null);
  const [check, setCheck] = useState<Check>("checking");
  const [install, setInstall] = useState<Install>(null);
  const [putOff, setPutOff] = useState(false);
  const checkedAt = useRef(-Infinity);

  const runCheck = useCallback(async () => {
    checkedAt.current = Date.now();
    setCheck("checking");
    try {
      setVersion(await getAppVersion());
      const latest = await fetchLatestRelease();
      setRelease(latest);
      setPutOff(isPutOff(latest.version));
      setCheck("done");
    } catch (error) {
      console.warn(error);
      // try again the next time the app is opened
      checkedAt.current = -Infinity;
      setCheck("failed");
    }
  }, []);

  useEffect(() => {
    const onVisible = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - checkedAt.current > CHECK_EVERY
      ) {
        void runCheck();
      }
    };
    onVisible();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [runCheck]);

  const update = async () => {
    setInstall(0);
    try {
      await installUpdate(setInstall);
      setInstall("opening");
    } catch (error) {
      console.error(error);
      setInstall("failed");
    }
  };

  const later = () => {
    if (release) {
      localStorage.setItem(
        LATER_KEY,
        JSON.stringify({ version: release.version, at: Date.now() }),
      );
    }
    setPutOff(true);
  };

  const newer = !!release && !!version && isNewer(release.version, version);
  const installing = typeof install === "number";
  const status = installing
    ? m.downloading(install)
    : install === "opening"
    ? m.opening
    : install === "failed"
    ? m.failed
    : null;

  if (open) {
    return (
      <Dialog
        title={m.title}
        size="small"
        className="mms-update-dialog"
        onCloseRequest={() => setOpen(false)}
      >
        {version && <p>{m.current(version)}</p>}
        {newer ? (
          <>
            <h3>{m.available(release.version)}</h3>
            <ul>
              {release.changes.map((change) => (
                <li key={change}>{change}</li>
              ))}
            </ul>
            <p role="status">{status ?? m.keeps}</p>
            <FilledButton
              size="large"
              label={m.update}
              disabled={installing}
              onClick={() => void update()}
            />
          </>
        ) : (
          <>
            <p role="status">
              {check === "checking"
                ? m.checking
                : check === "failed"
                ? m.checkFailed
                : m.upToDate}
            </p>
            <FilledButton
              label={m.check}
              variant="outlined"
              disabled={check === "checking"}
              onClick={() => void runCheck()}
            />
          </>
        )}
      </Dialog>
    );
  }

  if (!newer || putOff || !container) {
    return null;
  }
  return createPortal(
    <div className="mms-update Island" role="status">
      <button
        type="button"
        className="mms-update__text"
        onClick={() => setOpen(true)}
      >
        <strong>{m.available(release.version)}</strong>
        {status && <span>{status}</span>}
      </button>
      {!installing && (
        <>
          <FilledButton label={m.later} variant="outlined" onClick={later} />
          <FilledButton label={m.update} onClick={() => void update()} />
        </>
      )}
    </div>,
    container,
  );
};

export const Updates = () => (isNativeApp() ? <NativeUpdates /> : null);
