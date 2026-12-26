import { useEffect, useRef, useState } from "react";
import {
  PanelLeft,
  ChevronLeft,
  ChevronRight,
  Minus,
  Square,
  Copy as Restore,
  X,
  Check,
  FileCode2,
  FolderOpen,
  LogOut,
  CirclePlus,
  Undo2,
  Redo2,
  Scissors,
  Copy,
  Clipboard,
  Keyboard,
  Info,
  Search,
  type LucideIcon,
} from "lucide-react";
import { invoke } from "./model";
import { version } from "../package.json";
import type { Question } from "./shared";
import "./menubar.css";

type Props = {
  hidden: boolean;
  blocked: boolean;
  wizard: boolean;
  editing: boolean;
  busy: boolean;
  canAdd: boolean;
  hasBot: boolean;
  hasLogs: boolean;
  follow: boolean;
  prev: boolean;
  next: boolean;
  show: () => void;
  search: () => void;
  move: (n: number) => void;
  close: () => void;
  register: (kind: string) => void;
  folder: () => void;
  view: (settings: boolean) => void;
  toggleFollow: () => void;
  copy: (() => void) | null;
  ask: (q?: Question) => void;
  notify: (text: string) => void;
  dismiss: () => void;
};
type Entry = {
  label: string;
  action: () => void;
  disabled?: boolean;
  key?: string;
  icon?: LucideIcon;
  checked?: boolean;
};
type Items = (Entry | null)[];
const top = ["파일", "편집", "보기", "도움말"];
const hot = {
  add: "Ctrl+N",
  rail: "Ctrl+B",
  find: "Ctrl+K",
  back: "Alt+←",
  next: "Alt+→",
  close: "Alt+F4",
  menu: "F10",
  help: "F1",
};
const shortcuts = Object.entries({
  "봇 등록": hot.add,
  "봇 목록 표시": hot.rail,
  "봇 검색": hot.find,
  뒤로: hot.back,
  앞으로: hot.next,
  메뉴: hot.menu,
  "키보드 단축키": hot.help,
  종료: hot.close,
})
  .map(([n, k]) => n + "    " + k)
  .join("\n");
function context() {
  const node = document.activeElement;
  const input =
    node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement
      ? node
      : null;
  const range = window.getSelection();
  const selection =
    range?.rangeCount && !range.isCollapsed
      ? range.getRangeAt(0).cloneRange()
      : null;
  const start = input?.selectionStart ?? 0,
    end = input?.selectionEnd ?? 0;
  const writable = !!input && !input.readOnly && !input.disabled;
  const valid = (op: string) => {
    try {
      return document.queryCommandEnabled(op);
    } catch {
      return false;
    }
  };
  const restore = () => {
    if (node instanceof HTMLElement && node.isConnected)
      node.focus({ preventScroll: true });
    if (input?.isConnected) input.setSelectionRange(start, end);
    else if (selection && selection.commonAncestorContainer.isConnected) {
      range?.removeAllRanges();
      range?.addRange(selection);
    }
  };
  return {
    input,
    restore,
    writable,
    selected: input ? end > start : !!selection,
    undo: writable && valid("undo"),
    redo: writable && valid("redo"),
  };
}

export function Bar(p: Props) {
  const [maximized, maximize] = useState(false);
  const [opened, open] = useState(-1),
    [index, highlight] = useState(-1);
  const [adding, add] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const focus = useRef<ReturnType<typeof context> | null>(null);
  const up = opened >= 0;
  useEffect(() => {
    let mounted = true;
    const read = () =>
      invoke<boolean>("frame", { op: "state" })
        .then((v) => {
          if (mounted) maximize(v);
        })
        .catch(() => {});
    void read();
    window.addEventListener("resize", read);
    return () => {
      mounted = false;
      window.removeEventListener("resize", read);
    };
  }, []);
  const frame = (op: string) => {
    if (!p.blocked)
      void invoke("frame", { op }).catch(() =>
        p.notify("창 동작을 완료하지 못했습니다."),
      );
  };
  function dismiss(restore = true) {
    if (restore) focus.current?.restore();
    open(-1);
    highlight(-1);
    add(false);
    focus.current = null;
  }
  const secondary = (title: string, lead: string, detail: string) =>
    p.ask({
      title,
      lead,
      detail,
      yes: "확인",
      info: true,
      answer: () => p.ask(),
    });
  const guide = () =>
    secondary(
      "키보드 단축키",
      shortcuts,
      "메뉴에서 방향키로 이동하고 Enter로 선택합니다. Esc로 메뉴를 닫습니다.",
    );
  function textAction(op: string) {
    const target = focus.current;
    if (op === "paste") {
      const input = target?.input;
      if (!target?.writable || !input) return;
      void navigator.clipboard
        .readText()
        .then((value) => {
          if (document.activeElement !== input || !input.isConnected) return;
          if (!document.execCommand("insertText", false, value))
            p.notify("붙여넣으려면 Ctrl+V를 누르세요.");
        })
        .catch(() => p.notify("붙여넣으려면 Ctrl+V를 누르세요."));
    } else if (op === "selectAll" && !target?.input) {
      const pane = document.querySelector(".lined");
      if (pane) window.getSelection()?.selectAllChildren(pane);
    } else if (!document.execCommand(op))
      p.notify("이 위치에서 사용할 수 없는 편집 동작입니다.");
  }
  function entries(i: number, sub = false): Items {
    const c = focus.current;
    if (sub)
      return [
        {
          label: "프로젝트 폴더 선택",
          icon: FolderOpen,
          action: () => p.register("folder"),
          disabled: !p.canAdd,
        },
        {
          label: "실행 파일 지정",
          icon: FileCode2,
          action: () => p.register("exe"),
          disabled: !p.canAdd,
        },
      ];
    switch (i) {
      case 0:
        return [
          {
            label: "봇 등록…",
            icon: CirclePlus,
            key: hot.add,
            action: () => begin(0, true),
            disabled: !p.canAdd,
          },
          {
            label: "작업 폴더 열기",
            icon: FolderOpen,
            action: p.folder,
            disabled: !p.hasBot || p.wizard,
          },
          null,
          {
            label: "종료",
            icon: LogOut,
            key: hot.close,
            action: p.close,
            disabled: p.busy,
          },
        ];
      case 1:
        return [
          {
            label: "입력 취소",
            icon: Undo2,
            key: "Ctrl+Z",
            action: () => textAction("undo"),
            disabled: !c?.undo,
          },
          {
            label: "다시 입력",
            icon: Redo2,
            key: "Ctrl+Y",
            action: () => textAction("redo"),
            disabled: !c?.redo,
          },
          null,
          {
            label: "잘라내기",
            icon: Scissors,
            key: "Ctrl+X",
            action: () => textAction("cut"),
            disabled: !c?.writable || !c.selected,
          },
          {
            label: "복사",
            icon: Copy,
            key: "Ctrl+C",
            action: () => textAction("copy"),
            disabled: !c?.selected,
          },
          {
            label: "붙여넣기",
            icon: Clipboard,
            key: "Ctrl+V",
            action: () => textAction("paste"),
            disabled: !c?.writable,
          },
          {
            label: "모두 선택",
            key: "Ctrl+A",
            action: () => textAction("selectAll"),
            disabled: !c?.input && !p.hasLogs,
          },
          null,
          {
            label: "표시된 로그 복사",
            action: () => p.copy?.(),
            disabled: !p.copy,
          },
        ];
      case 2:
        return [
          {
            label: "봇 목록 표시",
            key: hot.rail,
            checked: !p.hidden && !p.wizard,
            action: p.show,
            disabled: p.wizard,
          },
          {
            label: "봇 검색",
            icon: Search,
            key: hot.find,
            action: p.search,
            disabled: p.wizard,
          },
          null,
          {
            label: "뒤로",
            icon: ChevronLeft,
            key: hot.back,
            action: () => p.move(-1),
            disabled: !p.prev,
          },
          {
            label: "앞으로",
            icon: ChevronRight,
            key: hot.next,
            action: () => p.move(1),
            disabled: !p.next,
          },
          null,
          {
            label: "로그",
            checked: !p.editing && p.hasBot && !p.wizard,
            action: () => p.view(false),
            disabled: !p.hasBot || p.wizard,
          },
          {
            label: "실행 설정",
            checked: p.editing,
            action: () => p.view(true),
            disabled: !p.hasBot || p.wizard || p.busy,
          },
          null,
          {
            label: "자동 스크롤",
            checked: p.follow && p.hasLogs,
            action: p.toggleFollow,
            disabled: !p.hasLogs,
          },
        ];
      default:
        return [
          { label: "키보드 단축키", icon: Keyboard, action: guide },
          null,
          {
            label: "BotCradle 정보",
            icon: Info,
            action: () =>
              secondary(
                "BotCradle",
                "버전 " + version,
                "이 컴퓨터에 등록한 프로그램을 실행하고 관리합니다.",
              ),
          },
        ];
    }
  }
  const list = entries(opened, adding);
  function begin(i: number, sub = false, fromEnd = false) {
    if (!up || !focus.current) focus.current = context();
    p.dismiss();
    const rows = entries(i, sub);
    const valid = rows
      .map((r, j) => (r && !r.disabled ? j : -1))
      .filter((j) => j >= 0);
    highlight((fromEnd ? valid.at(-1) : valid[0]) ?? -1);
    add(sub);
    open(i);
  }
  function execute(item: Entry | null) {
    if (!item || item.disabled || p.blocked) return;
    if (item.key === hot.add) {
      begin(0, true);
      return;
    }
    focus.current?.restore();
    open(-1);
    highlight(-1);
    add(false);
    item.action();
    focus.current = null;
  }
  useEffect(() => {
    if (p.blocked && up) dismiss(false);
    const outside = (e: Event) => {
      if (up && !root.current?.contains(e.target as Node)) dismiss(false);
    };
    const blur = () => {
      if (up) dismiss(false);
    };
    const keys = (e: KeyboardEvent) => {
      if (e.isComposing || p.blocked || document.querySelector("dialog[open]"))
        return;
      const k = e.key;
      const stop = () => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      if (k === "F10" && !e.shiftKey) {
        stop();
        if (up) dismiss();
        else begin(0);
        return;
      }
      if (up) {
        stop();
        if (k === "Escape" || k === "Tab") {
          dismiss();
          return;
        }
        if (k === "ArrowLeft" || k === "ArrowRight") {
          if (adding && k === "ArrowLeft") begin(0);
          else begin((opened + (k === "ArrowLeft" ? 3 : 1)) % 4);
        } else if (k === "Enter" || k === " ") execute(list[index]);
        else if (["ArrowUp", "ArrowDown", "Home", "End"].includes(k)) {
          const valid = list
            .map((r, j) => (r && !r.disabled ? j : -1))
            .filter((j) => j >= 0);
          const next =
            (valid.indexOf(index) + (k === "ArrowUp" ? -1 : 1) + valid.length) %
            valid.length;
          highlight(
            (k === "Home"
              ? valid[0]
              : k === "End"
                ? valid.at(-1)
                : valid[next]) ?? -1,
          );
        }
        return;
      }
      if (k === "F1") {
        stop();
        guide();
        return;
      }
      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.shiftKey &&
        ["ArrowLeft", "ArrowRight"].includes(k)
      ) {
        stop();
        if (!p.busy) p.move(k === "ArrowLeft" ? -1 : 1);
        return;
      }
      if (!e.ctrlKey || e.altKey || e.shiftKey) return;
      switch (k.toLowerCase()) {
        case "b":
          stop();
          if (!p.wizard && !e.repeat) p.show();
          break;
        case "k":
          stop();
          if (!p.wizard) p.search();
          break;
        case "n":
          stop();
          if (p.canAdd) begin(0, true);
          break;
        case "z":
        case "y":
          if (
            !(
              e.target instanceof HTMLInputElement ||
              e.target instanceof HTMLTextAreaElement
            )
          )
            stop();
          break;
      }
    };
    window.addEventListener("keydown", keys, true);
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", keys, true);
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("blur", blur);
    };
  });
  return (
    <div className="titlebar">
      <button
        title="봇 목록 표시 (Ctrl+B)"
        aria-label="봇 목록 표시"
        aria-pressed={!p.hidden && !p.wizard}
        disabled={p.wizard}
        onClick={p.show}
      >
        <PanelLeft />
      </button>
      <button
        aria-label="뒤로"
        title="뒤로 (Alt+←)"
        disabled={!p.prev}
        onClick={() => p.move(-1)}
      >
        <ChevronLeft />
      </button>
      <button
        aria-label="앞으로"
        title="앞으로 (Alt+→)"
        disabled={!p.next}
        onClick={() => p.move(1)}
      >
        <ChevronRight />
      </button>
      <div
        ref={root}
        className="menubar"
        role="menubar"
        aria-label="기본 메뉴"
        onMouseDown={(e) => e.preventDefault()}
      >
        {top.map((label, i) => (
          <button
            key={label}
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={opened === i}
            onMouseEnter={() => {
              if (up && opened !== i) begin(i);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                begin(i, false, e.key === "ArrowUp");
              }
            }}
            onClick={() => (opened === i ? dismiss() : begin(i))}
          >
            {label}
          </button>
        ))}
        {up && (
          <div
            className="dropdown"
            data-register={adding || undefined}
            role="menu"
            aria-label={adding ? "봇 등록" : top[opened]}
            style={{ left: opened * 50 }}
            aria-activedescendant={index >= 0 ? "mi-" + index : undefined}
          >
            {list.map((row, j) => {
              if (!row) return <hr key={j} role="separator" />;
              const Icon = row.checked ? Check : row.icon;
              return (
                <button
                  id={"mi-" + j}
                  key={row.label}
                  role={
                    row.checked === undefined ? "menuitem" : "menuitemcheckbox"
                  }
                  aria-checked={row.checked}
                  tabIndex={-1}
                  disabled={row.disabled}
                  className={index === j ? "hot" : ""}
                  onMouseEnter={() => {
                    if (!adding && !row.disabled) highlight(j);
                  }}
                  onMouseMove={() => {
                    // Ctrl+N can open the submenu under a stationary pointer.
                    if (adding && !row.disabled && index !== j) highlight(j);
                  }}
                  onClick={() => execute(row)}
                >
                  <span>{Icon && <Icon />}</span>
                  {row.label}
                  {row.key && <kbd>{row.key}</kbd>}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div
        className="dragZone"
        onMouseDown={(e) => {
          if (e.button === 0) frame(e.detail === 2 ? "max" : "drag");
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          frame("system");
        }}
      />
      <div className="winButtons">
        <button aria-label="최소화" onClick={() => frame("min")}>
          <Minus />
        </button>
        <button
          aria-label={maximized ? "복원" : "최대화"}
          onClick={() => frame("max")}
        >
          {maximized ? <Restore /> : <Square />}
        </button>
        <button className="winclose" aria-label="창 닫기" onClick={p.close}>
          <X />
        </button>
      </div>
    </div>
  );
}
