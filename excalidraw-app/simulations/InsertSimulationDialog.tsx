import { Dialog } from "@excalidraw/excalidraw/components/Dialog";
import { FilledButton } from "@excalidraw/excalidraw/components/FilledButton";
import { RadioGroup } from "@excalidraw/excalidraw/components/RadioGroup";
import { TextField } from "@excalidraw/excalidraw/components/TextField";
import { useRef, useState } from "react";

import { useFocusBack } from "../overlay";
import { SCENE_SAMPLES } from "../scenes/samples";

import { useSimMessages } from "./messages";
import {
  isSimulationFile,
  simulationFromFile,
  simulationFromText,
} from "./model";
import { SAMPLES } from "./samples";

import "./simulations.scss";

import type { Sample } from "../scenes/samples";
import type { ImportResult, SimulationData } from "./model";

type Tab = "file" | "paste" | "samples";

export const InsertSimulationDialog = ({
  onClose,
  onInsert,
  onInsertScene,
}: {
  onClose: () => void;
  onInsert: (sims: SimulationData[]) => void;
  onInsertScene: (sample: Sample) => void;
}) => {
  const m = useSimMessages();
  useFocusBack();
  const [tab, setTab] = useState<Tab>("samples");
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const reasonText = (reason: Extract<ImportResult, { ok: false }>["reason"]) =>
    reason === "too-large"
      ? m.tooLarge
      : reason === "empty"
      ? m.empty
      : m.unsupported;

  const insertPasted = () => {
    const result = simulationFromText(text, title || m.fallbackTitle, "html");
    if (!result.ok) {
      setError(reasonText(result.reason));
      return;
    }
    onInsert([
      title.trim() ? { ...result.data, title: title.trim() } : result.data,
    ]);
  };

  const insertFiles = async (files: File[]) => {
    const sims: SimulationData[] = [];
    for (const file of files) {
      if (!isSimulationFile(file)) {
        setError(m.notSimFile(file.name));
        return;
      }
      const result = await simulationFromFile(file);
      if (!result.ok) {
        setError(`${file.name}: ${reasonText(result.reason)}`);
        return;
      }
      sims.push(result.data);
    }
    if (sims.length) {
      onInsert(sims);
    }
  };

  return (
    <Dialog
      onCloseRequest={onClose}
      title={m.insert}
      className="mms-sim-dialog"
      size="regular"
    >
      <RadioGroup<Tab>
        name="mms-sim-tab"
        value={tab}
        onChange={(next) => {
          setTab(next);
          setError(null);
        }}
        choices={[
          { value: "samples", label: m.samples },
          { value: "file", label: m.file },
          { value: "paste", label: m.paste },
        ]}
      />

      {tab === "file" && (
        <div className="mms-sim-dialog__section">
          <p>{m.fileHint}</p>
          <input
            ref={fileRef}
            type="file"
            accept=".html,.htm,.svg,text/html,image/svg+xml"
            multiple
            hidden
            onChange={(event) => {
              void insertFiles([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
          />
          <FilledButton
            size="large"
            label={m.chooseFile}
            onClick={() => fileRef.current?.click()}
          />
        </div>
      )}

      {tab === "paste" && (
        <div className="mms-sim-dialog__section">
          <TextField
            label={m.titleOptional}
            value={title}
            onChange={setTitle}
            fullWidth
          />
          <label className="mms-sim-dialog__source">
            <span>{m.source}</span>
            <textarea
              value={text}
              spellCheck={false}
              placeholder={"<!doctype html>\n<html>…</html>"}
              onChange={(event) => {
                setText(event.target.value);
                setError(null);
              }}
            />
          </label>
          <FilledButton
            size="large"
            label={m.add}
            disabled={!text.trim()}
            onClick={insertPasted}
          />
        </div>
      )}

      {tab === "samples" && (
        <ul className="mms-sim-dialog__samples">
          {SCENE_SAMPLES.map((sample) => (
            <li key={sample.name.en}>
              <button type="button" onClick={() => onInsertScene(sample)}>
                <span>{sample.name[m.isTurkish ? "tr" : "en"]}</span>
              </button>
            </li>
          ))}
          {SAMPLES.map((sample) => (
            <li key={sample.title}>
              <button type="button" onClick={() => onInsert([sample])}>
                <span>{sample.title}</span>
                <small>{sample.format.toUpperCase()}</small>
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className="mms-sim-dialog__error" role="alert">
          {error}
        </p>
      )}
      <p className="mms-sim-dialog__note">{m.note}</p>
    </Dialog>
  );
};
