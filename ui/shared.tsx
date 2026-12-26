import { useEffect, useRef, ReactNode } from "react";
import { Folder, X, Check, Trash2, Info, AlertCircle } from "lucide-react";
import type { pick, Issue } from "./model";
export function Avatar({ name, size }: { name: string; size: number }) {
  const palette = ["#bda8ff", "#82d6c4", "#ffb480", "#82baff", "#efa6d2"];
  return (
    <span
      className="avatar"
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.25,
        fontSize: size * 0.52,
        background: palette[(name.codePointAt(0) || 0) % 5],
      }}
    >
      {Array.from(name || "?")[0].toLocaleUpperCase()}
    </span>
  );
}
export function Field({
  name,
  browse,
  label,
  kind,
  change,
  value,
  error,
  placeholder,
}: {
  name: string;
  browse: typeof pick;
  label: string;
  kind: string;
  change: (s: string) => void;
  value: string;
  error?: Issue;
  placeholder?: string;
}) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <div className="box">
        <input
          id={name}
          className="mono"
          aria-invalid={error?.field === name}
          value={value}
          title={value}
          placeholder={placeholder}
          onChange={(e) => change(e.target.value)}
        />
        <button
          type="button"
          aria-label={label + " 찾아보기"}
          title={label + " 찾아보기"}
          onClick={async () => {
            try {
              const path = await browse(kind);
              if (path) change(path);
            } catch {
              document.getElementById(name)?.focus();
            }
          }}
        >
          <Folder />
        </button>
      </div>
      {error?.field === name && <small className="bad">{error.message}</small>}
    </div>
  );
}
export type Question = {
  key?: string;
  title: string;
  lead: string;
  detail: string;
  path?: string;
  yes: string;
  danger?: boolean;
  info?: boolean;
  answer: (v: boolean) => void;
};
export function Dialog({ q }: { q: Question }) {
  const modal = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const d = modal.current!;
    d.showModal();
    cancel.current?.focus();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={modal}
      onCancel={(e) => {
        e.preventDefault();
        q.answer(false);
      }}
      aria-labelledby="question"
    >
      <header>
        <span className={"dialogIcon " + (q.danger ? "red" : "")}>
          {q.path ? <Trash2 /> : q.info ? <Info /> : <AlertCircle />}
        </span>
        <h2 id="question">{q.title}</h2>
        <button
          className="icon"
          type="button"
          onClick={() => q.answer(false)}
          aria-label="닫기"
        >
          <X />
        </button>
      </header>
      <strong className={q.info ? "information" : ""}>{q.lead}</strong>
      <p>{q.detail}</p>
      {q.path && (
        <div className="path">
          <Folder />
          <span className="mono">{q.path}</span>
          <b>
            <Check />
            원본 유지
          </b>
        </div>
      )}
      <footer>
        {!q.info && (
          <button className="btn" ref={cancel} onClick={() => q.answer(false)}>
            취소
          </button>
        )}
        <button
          ref={q.info ? cancel : undefined}
          className={"btn " + (q.danger ? "danger" : "primary")}
          onClick={() => q.answer(true)}
        >
          {q.path && <Trash2 />}
          {q.yes}
        </button>
      </footer>
    </dialog>
  );
}
