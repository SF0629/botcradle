import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useState,
  useLayoutEffect,
  useRef,
  useMemo,
} from "react";
import {
  Check,
  Copy,
  Cpu,
  Code,
  History,
  LockKeyhole,
  Moon,
  Play,
  Terminal,
  Timer,
} from "lucide-react";
import { Bot, Line, command, clock, time, number, labels } from "./model";
type Props = {
  bot: Bot;
  rows: Line[];
  start: () => void;
  disabled: boolean;
  follow: boolean;
  setFollow: (v: boolean) => void;
  setCopyLog: Dispatch<SetStateAction<(() => void) | null>>;
  active: number;
  notify: (s: string) => void;
};

type Anchor = { n: number; offset: number };

function firstVisible(pane: HTMLElement): Anchor | null {
  const rows = pane.children;
  const y = pane.scrollTop;
  let lo = 0, hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    const row = rows[mid] as HTMLElement;
    if (row.offsetTop + row.offsetHeight <= y) lo = mid + 1;
    else hi = mid;
  }
  const row = rows[lo] as HTMLElement | undefined;
  return row?.dataset.idx
    ? { n: Number(row.dataset.idx), offset: y - row.offsetTop }
    : null;
}

function describe(l: Line) {
  const ready = l.side === 0 && /^READY[ \t]/.test(l.text);
  return {
    tag: ready ? "READY" : ["INFO", "ERR", "APP"][l.side],
    body: ready ? l.text.slice(6) : l.text,
  };
}

export default function Logs({
  bot: b,
  rows,
  start,
  disabled,
  follow,
  setFollow,
  setCopyLog,
  active,
  notify,
}: Props) {
  const { config: c, last, live } = b;
  const [mode, filter] = useState(0);

  const box = useRef<HTMLDivElement>(null);
  const lines = useMemo(
    () => rows.filter((l) => !mode || l.side === mode - 1),
    [mode, rows],
  );
  const pos = useRef<Anchor | null>(null);
  const restore = useCallback(() => {
    const pane = box.current;
    if (!pane) return;
    if (follow) {
      pos.current = null;
      pane.scrollTop = pane.scrollHeight;
      return;
    }
    const anchor = pos.current;
    if (anchor) {
      const row = pane.querySelector<HTMLElement>('[data-idx="' + anchor.n + '"]');
      // An evicted row has no valid pixel offset. Start at the oldest retained row.
      const target = row
        ? row.offsetTop + Math.min(anchor.offset, row.offsetHeight - 1)
        : 0;
      if (pane.scrollTop !== target) pane.scrollTop = target;
    }
    pos.current = firstVisible(pane);
  }, [follow]);

  useLayoutEffect(restore, [lines, restore]);
  useLayoutEffect(() => {
    const pane = box.current;
    if (!pane) return;
    const observer = new ResizeObserver(restore);
    observer.observe(pane);
    return () => observer.disconnect();
  }, [restore]);

  function scroll() {
    const pane = box.current!;
    const bottom = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 6;
    if (follow && bottom) return;
    // Manual arrival at the bottom replaces the old anchor without opting in.
    pos.current = firstVisible(pane);
    if (follow) setFollow(false);
  }
  const copy = useCallback(async () => {
    if (!lines.length) return;
    const value = lines
      .map((l) => [time(l.at), describe(l).tag, describe(l).body].join("  "))
      .join("\n");
    try {
      await navigator.clipboard.writeText(value);
      notify("표시된 로그를 복사했습니다.");
    } catch {
      const a = document.createElement("textarea");
      a.value = value;
      document.body.appendChild(a);
      a.select();
      const ok = document.execCommand("copy");
      a.remove();
      notify(
        ok
          ? "표시된 로그를 복사했습니다."
          : "복사할 수 없습니다. 필요한 부분을 직접 선택하세요.",
      );
    }
  }, [lines, notify]);

  useLayoutEffect(() => {
    setCopyLog(lines.length ? () => copy : null);
    return () => setCopyLog(null);
  }, [lines, copy, setCopyLog]);
  if (!live && !last)
    return (
      <section className="success">
        <div className="bubble">
          <Check />
        </div>
        <h2>{c.name} 등록 완료</h2>
        <p>실행을 누르면 아래 설정으로 봇을 시작합니다.</p>
        <div className="recap">
          <label>작업 폴더</label>
          <code title={c.folder}>{c.folder}</code>
          <label>실행 명령</label>
          <code title={command(c, true)}>{command(c)}</code>
        </div>
        <button className="btn primary" disabled={disabled} onClick={start}>
          <Play />
          {c.name} 실행
        </button>
      </section>
    );
  if (!live && last)
    return (
      <section className="restored">
        <div className="panel callout">
          <Moon />
          <div>
            <strong>
              {active
                ? "이 항목은 중지되어 있습니다."
                : "실행 중인 봇이 없습니다."}
            </strong>
            <p>저장된 설정으로 원하는 봇만 실행하세요.</p>
          </div>
        </div>
        <h3>
          <History />
          마지막 실행
        </h3>
        <div className="history">
          <header>
            <strong className="cut">
              {c.name} {number(last.number)}
            </strong>
            <em>
              {last.forced ? "강제 종료" : last.code ? "비정상 종료" : "중지됨"}
            </em>
            <span>{new Date(last.end).toLocaleString("ko-KR")} 종료</span>
          </header>
          <div className="past">
            <p>
              <span>{time(last.start)}</span>실행 시작
            </p>
            <p>
              <span>{time(last.end)}</span>종료 확인 완료 · 종료 코드{" "}
              {last.code}
            </p>
            {last.incomplete && (
              <p className="bad">일부 출력이 유실되었습니다.</p>
            )}
          </div>
          <footer>
            <LockKeyhole />
            로그는 메모리에만 보관합니다. 앱을 종료하면 이전 출력은 남지
            않습니다.
          </footer>
        </div>
      </section>
    );
  if (!live) return null;
  const elapsed = b.owned
    ? live.elapsed
    : Math.max(0, Math.floor(((last?.end || live.at) - live.at) / 1000));
  const status = [
    ...live.errors.flatMap((v, i) =>
      v ? [["stdout", "stderr"][i] + " 읽기 오류"] : [],
    ),
    ...live.dropped.flatMap((v, i) =>
      v ? [["stdout", "stderr", "관리자"][i] + " 앞부분 생략"] : [],
    ),
  ].join(" · ");
  return (
    <>
      <div className="metrics panel">
        <div>
          <Timer />
          <span>실행 시간</span>
          <code>{clock(elapsed)}</code>
        </div>
        <div title="실행을 시작한 프로세스 ID">
          <Cpu />
          <span>PID</span>
          <code>{live.pid}</code>
        </div>
        <div>
          <Code />
          <span>{b.owned ? "실행 명령" : "마지막 실행"}</span>
          <code
            className="cut"
            title={command(live.config, true) + "\n" + live.config.folder}
            tabIndex={0}
          >
            {command(live.config)}
          </code>
        </div>
      </div>
      <section className="log">
        <header>
          <strong>
            <Terminal />
            {b.owned
              ? "실시간 로그"
              : "마지막 실행 로그 " + number(live.number)}
          </strong>
          <div className="filter">
            {["전체", "stdout", "stderr"].map((s, i) => (
              <button
                key={s}
                className={mode === i ? "on" : ""}
                aria-pressed={mode === i}
                onClick={() => {
                  filter(i);
                  setFollow(true);
                }}
              >
                {s}
              </button>
            ))}
          </div>
          <button
            title="표시된 로그 복사"
            aria-label="표시된 로그 복사"
            onClick={copy}
            disabled={!lines.length}
          >
            <Copy />
          </button>
        </header>
        {status && <aside role="status">{status}</aside>}
        <div
          className="lined"
          ref={box}
          onScroll={scroll}
          tabIndex={0}
          aria-label="수집한 출력"
        >
          {lines.map((l) => {
            const { tag, body } = describe(l);
            return (
              <div className="line" key={l.n} data-idx={l.n}>
                <span>{l.n}</span>
                <span>{time(l.at)}</span>
                <span className={tag}>{tag}</span>
                <span>{body}</span>
              </div>
            );
          })}
          {!lines.length && (
            <div className="waiting">표시할 출력이 없습니다.</div>
          )}
        </div>
        <footer>
          <span className="activity">
            <i className={"dot " + b.phase} />
            {b.phase === "running" ? "출력 중" : labels[b.phase]}
          </span>
          <span>UTF-8</span>
          <span>{lines.length}줄</span>
          <button
            role="switch"
            aria-checked={follow}
            onClick={() => {
              setFollow(!follow);
            }}
          >
            자동 스크롤
            <i className={"toggle" + (follow ? " on" : "")} />
          </button>
        </footer>
      </section>
    </>
  );
}
