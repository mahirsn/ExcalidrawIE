import { useEffect, useRef, useState } from "react";

/** A sheet from below on phones, a window elsewhere. */
export const Sheet = ({
  title,
  onClose,
  children,
}: {
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="mms-sheet"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) {
          onClose();
        }
      }}
    >
      <div className="mms-sheet__body">
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </dialog>
  );
};

export const AskName = ({
  title,
  initial = "",
  ok,
  cancel,
  onDone,
}: {
  title: string;
  initial?: string;
  ok: string;
  cancel: string;
  onDone: (name: string | null) => void;
}) => {
  const [name, setName] = useState(initial);
  return (
    <Sheet title={title} onClose={() => onDone(null)}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) {
            onDone(name.trim());
          }
        }}
      >
        <input
          autoFocus
          value={name}
          maxLength={120}
          aria-label={title}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="mms-sheet__buttons">
          <button type="button" onClick={() => onDone(null)}>
            {cancel}
          </button>
          <button type="submit" className="is-primary" disabled={!name.trim()}>
            {ok}
          </button>
        </div>
      </form>
    </Sheet>
  );
};

export const AskSure = ({
  text,
  ok,
  cancel,
  onDone,
}: {
  text: string;
  ok: string;
  cancel: string;
  onDone: (sure: boolean) => void;
}) => (
  <Sheet title={ok} onClose={() => onDone(false)}>
    <p>{text}</p>
    <div className="mms-sheet__buttons">
      <button type="button" autoFocus onClick={() => onDone(false)}>
        {cancel}
      </button>
      <button type="button" className="is-danger" onClick={() => onDone(true)}>
        {ok}
      </button>
    </div>
  </Sheet>
);
