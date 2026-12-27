/**
 * Simulations that stay in the drawing. Each has a small bar at its frame:
 * to play it, to stop it, to go back to its start. The rest is behind the
 * last button.
 */
import {
  CaptureUpdateAction,
  useEditorInterface,
} from "@excalidraw/excalidraw";
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import {
  adjustmentsIcon,
  checkIcon,
  CloseIcon,
  PlusIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useHostSlot } from "../hostSlot";
import { usePhysicsMessages } from "../physics/messages";
import { useClosing, useMenu } from "../overlay";
import { Inspector } from "../physics/Inspector";
import { RulesPanel } from "../physics/RulesPanel";
import { Switch } from "../physics/Switch";
import { readRules } from "../physics/rules";
import { withRules } from "../physics/setRules";
import { pauseIcon, playIcon } from "../simulations/icons";
import {
  isInteractTool,
  toggleInteractTool,
} from "../simulations/interactTool";

import "../physics/physics.scss";

import { serveAgents } from "./agent";
import { addControl } from "./bind";
import { ControlPanel } from "./ControlPanel";
import { KINDS, readControl } from "./controls";
import {
  beginEdit,
  cancelEdit,
  changeScene,
  detachScene,
  saveEdit,
} from "./convert";
import { openHost } from "./host";
import { startIcon, stepIcon, stopIcon } from "./icons";
import { KindIcon } from "./kindIcons";
import { drawControls, drawnWith, isOfControl } from "./look";
import { PART, PhoneView } from "./PhoneView";
import { Scrubber } from "./Scrubber";
import { useTies } from "./ties";
import { useSceneMessages } from "./messages";
import { HIGH, toolsHigh } from "./place";
import { adoptCopies, partsOf, SPEEDS } from "./model";
import {
  beginIcon,
  defaultsIcon,
  detachIcon,
  editIcon,
  SETTINGS,
  speedIcon,
} from "./settingIcons";
import { physicsOf } from "./things";

import "./scenes.scss";

import type { Rules } from "../physics/rules";
import type { Picking } from "./ControlPanel";
import type { Edit } from "./convert";
import type { Host, SceneInfo } from "./host";

/** a frame narrower than this on the screen has no room for a bar */
const NARROWEST = 90;
/** and one narrower than this only for its first button */
const NARROW = 220;
/** smaller than this, what the controls of a scene say can't be read */
const READABLE = 0.7;

const place = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    container.append(slot);
  }
};

const SceneBar = ({
  api,
  host,
  info,
  slot,
  editing,
  onEdit,
}: {
  api: ExcalidrawImperativeAPI;
  host: Host;
  info: SceneInfo;
  slot: HTMLElement;
  editing: Edit | null;
  onEdit: (edit: Edit | null) => void;
}) => {
  const m = useSceneMessages();
  const [open, setOpen] = useState(false);
  // null: nobody has said yet how it is wanted
  const [large, setLarge] = useState<boolean | null>(null);
  const isPhone = useEditorInterface().formFactor === "phone";
  const isLarge = isPhone && !!large;
  const { id, status, definition } = info;
  const bar = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useMenu(
    open,
    () => setOpen(false),
    menu,
    bar,
    // what is set there is to be seen
    () => {
      const frame = api.getSceneElements().find((one) => one.id === id);
      const { scrollX, scrollY, zoom, offsetLeft, offsetTop } =
        api.getAppState();
      if (!frame) {
        return null;
      }
      const left = (frame.x + scrollX) * zoom.value + offsetLeft;
      const top = (frame.y + scrollY) * zoom.value + offsetTop;
      return {
        ...{ left, top, right: left + frame.width * zoom.value },
        bottom: top + frame.height * zoom.value,
      };
    },
  );
  const button = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    more: React.ButtonHTMLAttributes<HTMLButtonElement> & {
      "data-main"?: string;
    } = {},
  ) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      {...more}
    >
      {icon}
    </button>
  );
  const start = () => {
    if (!isInteractTool(api.getAppState().activeTool)) {
      // its things can be taken while it plays
      toggleInteractTool(api);
    }
    if (
      isPhone &&
      large === null &&
      api.getAppState().zoom.value < READABLE &&
      api
        .getSceneElements()
        .some(
          (element) =>
            element.frameId === id && readControl(element.customData),
        )
    ) {
      setOpen(false);
      setLarge(true);
    }
    void host.play(id);
  };

  if (info.trial) {
    // an agent plays it: what it does is told, and can be ended
    const { title, share } = info.trial;
    return (
      <div
        className="mms-scene-bar mms-scene-bar--testing Island"
        role="toolbar"
        aria-label={m.testing}
      >
        <span role="status" title={title}>
          {title ? `${m.testing}: ${title}` : m.testing}
        </span>
        <progress value={share} aria-label={m.testing} />
        {button(m.stopTest, stopIcon, () => host.stopTest(id, "person"))}
      </div>
    );
  }
  const setting = (what: keyof typeof SETTINGS) => (
    <Switch
      key={what}
      label={m[what]}
      icon={SETTINGS[what]}
      isOn={definition[what]}
      onChange={(isOn) => changeScene(api, id, { [what]: isOn })}
    />
  );
  /** only where there is something to see */
  const fieldsOf = () => {
    const rules = partsOf(api.getSceneElements(), id).map(readRules);
    return rules.some(({ charge }) => charge)
      ? (["fieldLines", "potentials"] as const)
      : rules.some(({ magnet, current }) => magnet || current)
      ? (["fieldLines"] as const)
      : [];
  };
  /** It stands at its start again, and can be taken by hand. */
  const endEdit = () => {
    onEdit(null);
    if (!isInteractTool(api.getAppState().activeTool)) {
      toggleInteractTool(api);
    }
  };
  if (editing) {
    return (
      <div
        ref={bar}
        className="mms-scene-bar mms-scene-bar--editing Island"
        role="toolbar"
        aria-label={m.scene}
      >
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {PlusIcon}
          {m.addControl}
        </button>
        {open && (
          <div
            className="mms-scene-bar__more mms-scene-bar__kinds Island"
            ref={menu}
          >
            {KINDS.map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => {
                  setOpen(false);
                  addControl(api, id, kind, m[`kind_${kind}`]);
                }}
              >
                <KindIcon kind={kind} />
                {m[`kind_${kind}`]}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            cancelEdit(api, editing);
            endEdit();
          }}
        >
          {m.cancel}
        </button>
        <button
          type="button"
          className="is-main"
          onClick={() => {
            saveEdit(api, editing);
            endEdit();
          }}
        >
          {checkIcon}
          {m.save}
        </button>
      </div>
    );
  }
  return (
    <div
      ref={bar}
      className="mms-scene-bar Island"
      role="toolbar"
      aria-label={m.scene}
    >
      {
        // the bar grows to the left: what comes and goes is there, so that
        // a second tap at the same place never does something else
        status !== "ready" && button(m.reset, startIcon, () => host.reset(id))
      }
      {status === "paused" &&
        !info.length &&
        button(m.step, stepIcon, () => void host.step(id))}
      {info.lost > 0 &&
        !definition.walls &&
        !api.getAppState().viewModeEnabled && (
          <button
            type="button"
            className="is-notice"
            title={m.lostHint}
            onClick={() => changeScene(api, id, { walls: true })}
          >
            {m.lost}
          </button>
        )}
      {status === "playing"
        ? button(m.pause, pauseIcon, () => host.pause(id), { "data-main": "" })
        : button(m.play, playIcon, start, { "data-main": "" })}
      {info.length > 0 && <Scrubber host={host} info={info} />}
      {isPhone && (
        <button
          type="button"
          onClick={() => {
            if (!isInteractTool(api.getAppState().activeTool)) {
              toggleInteractTool(api);
            }
            setOpen(false);
            setLarge(!isLarge);
          }}
        >
          {isLarge ? m.shrink : m.enlarge}
        </button>
      )}
      {isLarge &&
        createPortal(<PhoneView api={api} host={host} frame={id} />, slot)}
      {!api.getAppState().viewModeEnabled &&
        button(m.more, adjustmentsIcon, () => setOpen(!open), {
          "aria-expanded": open,
        })}
      {open && (
        <div ref={menu} className="mms-scene-bar__more Island">
          <header>
            <strong>{m.more}</strong>
            {button(m.close, CloseIcon, () => setOpen(false))}
          </header>
          <div
            className="mms-scene-bar__speed"
            role="group"
            aria-label={m.speed}
          >
            <span title={m.speed}>{speedIcon}</span>
            {SPEEDS.map((speed) => (
              <button
                key={speed}
                type="button"
                aria-pressed={definition.speed === speed}
                onClick={() => changeScene(api, id, { speed })}
              >
                {`${speed}×`}
              </button>
            ))}
          </div>
          {!info.length && (
            <section aria-label={m.look}>
              <h4>{m.look}</h4>
              {(["trails", "arrows", ...fieldsOf()] as const).map(setting)}
            </section>
          )}
          {!info.length && (
            <section aria-label={m.world}>
              <h4>{m.world}</h4>
              {setting("walls")}
              <Gravity
                api={api}
                frame={id}
                onChoose={(control) => {
                  setOpen(false);
                  api.setActiveTool({ type: "selection" });
                  api.updateScene({
                    appState: {
                      selectedElementIds: Object.fromEntries(
                        drawnWith(api.getSceneElements(), control).map(
                          (one) => [one.id, true as const],
                        ),
                      ),
                    },
                  });
                }}
              />
            </section>
          )}
          <section aria-label={m.playing}>
            <h4>{m.playing}</h4>
            {!!info.length && setting("loop")}
            {setting("autoplay")}
          </section>
          <hr />
          {info.changed && (
            <button type="button" onClick={() => host.defaults(id)}>
              {defaultsIcon}
              {m.defaults}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setLarge(null);
              host.defaults(id);
              host.reset(id);
              api.setActiveTool({ type: "selection" });
              onEdit(beginEdit(api, id));
            }}
          >
            {editIcon}
            {m.edit}
          </button>
          {info.status !== "ready" && !info.length && (
            <button
              type="button"
              title={m.beginHereHint}
              onClick={() => {
                setOpen(false);
                host.beginHere(id);
              }}
            >
              {beginIcon}
              {m.beginHere}
            </button>
          )}
          <hr />
          <button
            type="button"
            onClick={() => {
              host.defaults(id);
              host.reset(id);
              detachScene(api, id);
            }}
          >
            {detachIcon}
            {m.detach}
          </button>
        </div>
      )}
    </div>
  );
};

const changeRules = (
  api: ExcalidrawImperativeAPI,
  ids: readonly string[],
  rules: Rules,
) => {
  api.updateScene({
    elements: withRules(api.getSceneElementsIncludingDeleted(), ids, rules),
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
};

/** What pulls all bodies of a scene, or the control that says so. */
const Gravity = ({
  api,
  frame,
  onChoose,
}: {
  api: ExcalidrawImperativeAPI;
  frame: string;
  onChoose: (control: ExcalidrawElement) => void;
}) => {
  const m = usePhysicsMessages();
  const parts = partsOf(api.getSceneElements(), frame);
  const physics = physicsOf(parts);
  const setter = parts.find((part) =>
    readControl(part.customData)?.bindings.some(({ to }) =>
      to.some(({ property }) => property === "gravity"),
    ),
  );
  if (setter) {
    // it is set there: this leads to it
    return (
      <div className="mms-scene-bar__bound">
        <span>{m.gravity}</span>
        <button type="button" onClick={() => onChoose(setter)}>
          {readControl(setter.customData)!.label || m.gravity}
        </button>
      </div>
    );
  }
  return physics?.bodies.length ? (
    <RulesPanel
      scene={physics}
      id={null}
      messages={m}
      onChange={(rules) =>
        changeRules(
          api,
          physics.bodies.map(({ ids: [own] }) => own),
          rules,
        )
      }
    />
  ) : null;
};

const isOneGroup = (
  parts: readonly ExcalidrawElement[],
  ids: readonly string[],
) =>
  new Set(
    parts
      .filter(({ id }) => ids.includes(id))
      .map(({ id, groupIds }) => groupIds[groupIds.length - 1] ?? id),
  ).size === 1;

/** How the one part that is selected behaves, while the start is edited. */
const PartRules = ({
  api,
  frame,
  slot,
}: {
  api: ExcalidrawImperativeAPI;
  frame: string;
  slot: HTMLElement;
}) => {
  const m = usePhysicsMessages();
  const { selectedElementIds } = useUIAppState();
  const ids = Object.keys(selectedElementIds).filter(
    (id) => selectedElementIds[id],
  );
  const parts = partsOf(api.getSceneElements(), frame);
  const physics = physicsOf(parts);
  if (!physics) {
    return null;
  }
  // a group is one thing
  const whole =
    physics.bodies.find((body) => ids.every((id) => body.ids.includes(id)))
      ?.ids[0] ??
    physics.grounds.find(
      ({ id, shape }) => shape && ids.includes(id) && isOneGroup(parts, ids),
    )?.id;
  const id = ids.length > 1 ? whole ?? null : ids[0] ?? null;
  const own = parts.find((part) => part.id === id);
  // what pulls all of them is set in the settings of the scene, and a
  // control has a panel of its own
  if (id === null || !own || isOfControl(own)) {
    return null;
  }
  const change = (rules: Rules) => changeRules(api, [id], rules);
  const panel = (
    <RulesPanel scene={physics} id={id} messages={m} onChange={change} />
  );
  const editor = slot.closest(".excalidraw");
  return createPortal(
    // a phone has no place beside the drawing
    editor?.classList.contains("excalidraw--mobile") ? (
      <div className="mms-physics Island">{panel}</div>
    ) : (
      <Inspector
        api={api}
        ids={physics.bodies.find((body) => body.ids.includes(id))?.ids ?? [id]}
        taken={editor?.querySelector(".compact-shape-actions") ? 64 : 208}
      >
        {panel}
      </Inspector>
    ),
    slot,
  );
};

/** The control that is selected, wherever it is selected. */
const SelectedControl = ({
  api,
  slot,
}: {
  api: ExcalidrawImperativeAPI;
  slot: HTMLElement;
}) => {
  const { selectedElementIds, activeTool, viewModeEnabled } = useUIAppState();
  const [picking, setPicking] = useState<Picking | null>(null);
  const boxes = api
    .getSceneElements()
    .filter(
      ({ id, customData }) => selectedElementIds[id] && readControl(customData),
    );
  const box =
    (picking &&
      api.getSceneElements().find(({ id }) => id === picking.control)) ??
    (boxes.length === 1 &&
    // it alone, not a part of what is moved as a whole
    api
      .getSceneElements()
      .every(
        ({ id, groupIds }) =>
          !selectedElementIds[id] || groupIds[0] === boxes[0].groupIds[0],
      )
      ? boxes[0]
      : null);
  const isShown =
    !!box?.frameId &&
    !viewModeEnabled &&
    (!!picking || activeTool.type === "selection");
  useTies(api, slot, isShown ? box : null, picking, setPicking);
  useClosing(!!picking, () => setPicking(null));
  return isShown
    ? createPortal(
        <ControlPanel
          key={box.id}
          api={api}
          frame={box.frameId!}
          box={box}
          picking={picking}
          onPick={setPicking}
        />,
        slot,
      )
    : null;
};

const ScenesOf = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const m = useSceneMessages();
  const slot = useHostSlot("mms-scene-slot", place);
  const { container } = useExcalidrawContainer();
  const { openDialog } = useUIAppState();
  const [host, setHost] = useState<Host | null>(null);
  const [editing, setEditing] = useState<Edit | null>(null);
  const [, again] = useReducer((count: number) => count + 1, 0);
  const failed = useRef(m.failed);
  failed.current = m.failed;

  useEffect(() => {
    if (!container) {
      return;
    }
    const opened = openHost(api, container, (error) => {
      // eslint-disable-next-line no-console
      console.error(error);
      api.setToast({ message: failed.current, duration: 4000 });
    });
    setHost(opened);
    const endAgents = serveAgents(api, opened);
    return () => {
      endAgents();
      opened.close();
      setHost(null);
    };
  }, [api, container]);

  // bars go along with their frames without being rendered anew
  useEffect(() => {
    if (!host) {
      return;
    }
    let frame = 0;
    let shown = "";
    const put = () => {
      frame = 0;
      const { scrollX, scrollY, zoom, width, height } = api.getAppState();
      const tools = toolsHigh();
      const elements = new Map(
        api.getSceneElements().map((element) => [element.id, element]),
      );
      // the controls lie at the side of a phone that is held across
      const free =
        width > height && slot.querySelector(".mms-phone-view")
          ? width * (1 - PART)
          : width;
      for (const bar of slot.querySelectorAll<HTMLElement>("[data-scene]")) {
        const own = elements.get(bar.dataset.scene!);
        if (!own) {
          bar.hidden = true;
          continue;
        }
        const left = (own.x + scrollX) * zoom.value;
        const top = (own.y + scrollY) * zoom.value;
        const right = left + own.width * zoom.value;
        const bottom = top + own.height * zoom.value;
        bar.hidden =
          right - left < NARROWEST ||
          right < 40 ||
          left > width - 40 ||
          bottom < tools + HIGH ||
          top > height;
        bar.toggleAttribute("data-narrow", right - left < NARROW);
        // at the right end of its frame, or as much of that as is seen
        // and never cut off at its left
        const x = Math.max(Math.min(right, free - 8), bar.offsetWidth + 8);
        const y = Math.max(tools, top - HIGH);
        bar.style.transform = `translate(${x}px, ${y}px) translateX(-100%)`;
      }
    };
    const later = () => {
      frame ||= requestAnimationFrame(put);
    };
    const follow = () => {
      const { newElement, selectedElementsAreBeingDragged } = api.getAppState();
      const { resizingElement, isResizing, isRotating } = api.getAppState();
      const isBusy =
        !!newElement ||
        !!resizingElement ||
        selectedElementsAreBeingDragged ||
        isResizing ||
        isRotating;
      const elements = api.getSceneElementsIncludingDeleted();
      const own = isBusy ? null : adoptCopies(elements);
      const copies = isBusy ? null : drawControls(own ?? elements) ?? own;
      if (copies) {
        api.updateScene({
          elements: copies,
          captureUpdate: CaptureUpdateAction.NEVER,
        });
      }
      const next = JSON.stringify(host.list());
      if (next !== shown) {
        shown = next;
        again();
      }
      later();
    };
    follow();
    const unwatch = [
      api.onChange(follow),
      api.onScrollChange(later),
      host.watch(follow),
    ];
    const observer = new MutationObserver(later);
    observer.observe(slot, { childList: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      unwatch.forEach((stop) => stop());
    };
  }, [api, host, slot]);

  if (!host) {
    return null;
  }
  const scenes = host.list();
  const edited =
    editing && scenes.some(({ id }) => id === editing.frame) ? editing : null;
  return (
    <>
      {!openDialog &&
        createPortal(
          scenes.map((info) => (
            <div key={info.id} data-scene={info.id} data-status={info.status}>
              <SceneBar
                api={api}
                host={host}
                info={info}
                slot={slot}
                editing={edited?.frame === info.id ? edited : null}
                onEdit={setEditing}
              />
            </div>
          )),
          slot,
        )}
      {!openDialog && <SelectedControl api={api} slot={slot} />}
      {edited && <PartRules api={api} frame={edited.frame} slot={slot} />}
    </>
  );
};

export const Scenes = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => (excalidrawAPI ? <ScenesOf api={excalidrawAPI} /> : null);
