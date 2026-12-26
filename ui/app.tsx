import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Search,
  Monitor,
  FolderOpen,
  FileCode2,
  ShieldCheck,
  Sparkle,
  Ellipsis,
  PenLine,
  Play,
  Square,
  SquareTerminal,
  SlidersHorizontal,
  Trash2,
  X,
  AlertCircle,
  Folder,
} from "lucide-react";
import { Avatar, Dialog, Question } from "./shared";
import { AddMenu } from "./add-menu";
import { Bar } from "./menubar";
import { Visits } from "./history";
import { Editor } from "./editor";
import Logs from "./logs";
import {
  Bot,
  View,
  Form,
  Issue,
  Line,
  Scan,
  invoke,
  labels,
  number,
  methods,
  empty,
  base,
  leaf,
  pick,
  problem,
  command,
} from "./model";
import logo from "./logo.svg";
import "./style.css";
import "./editor.css";
import "./desktop.css";
const initial: View = { items: [], dirty: false, closing: false };
const blank: Line[] = [];
function App() {
  const [data, setData] = useState(initial);
  const [loaded, ready] = useState(false);
  const [selected, select] = useState("");
  const [query, search] = useState("");
  const [form, edit] = useState<Form>();
  const [error, fail] = useState<Issue>();
  const [popup, menu] = useState("");
  const [notice, tell] = useState("");
  const [question, ask] = useState<Question>();
  const [busy, working] = useState(false);
  const locked = useRef(false),
    timer = useRef(0),
    polling = useRef(0);
  const [hidden, hide] = useState(false);
  const [follow, setFollow] = useState(true);
  const [copyLog, setCopyLog] = useState<(() => void) | null>(null);
  const visits = useRef(new Visits());
  const finder = useRef<HTMLInputElement>(null);
  const pickId = useRef("");
  const cache = useRef({ id: "", rev: "", rows: blank });
  const b = data.items.find((v) => v.id === selected) || data.items[0];
  const allowed = new Set(data.items.map((x) => x.id));
  const active = data.items.filter((v) => v.owned);
  const wizard = !!form && !form.bot;
  const editing = !!form?.bot;
  const confirm = data.items.find((v) => v.phase === "confirm");
  const issues = data.items.filter((v) => v.phase === "unverified");
  const adjacent = (dir: number) =>
    b && visits.current.adjacent(dir, b.id, allowed);
  const canNavigate = !wizard && !busy && !data.closing;
  function move(dir: number) {
    const next = adjacent(dir);
    if (canNavigate && next) choose(next, dir);
  }
  function focusSearch() {
    menu("");
    hide(false);
    requestAnimationFrame(() => {
      finder.current?.focus();
      finder.current?.select();
    });
  }
  function switchView(settings: boolean) {
    menu("");
    if (!settings && editing) cancel();
    if (settings && !editing && b) modify(b);
  }
  const closeHandler = useRef(() => {});
  const notify = useCallback((text: string) => {
    tell(text);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => tell(""), 3700);
  }, []);
  async function sync() {
    const id = pickId.current,
      epoch = ++polling.current;
    const next = await invoke<View>("view", {
      selected: id,
      revision: cache.current.id === id ? cache.current.rev : "",
    });
    if (epoch !== polling.current) return;
    const item = next.items.find((v) => v.id === id) || next.items[0];
    pickId.current = item?.id || "";
    if (item?.lines)
      cache.current = {
        id: item.id,
        rev: item.live!.revision,
        rows: item.lines,
      };
    setData(next);
    ready(true);
  }
  useEffect(() => {
    let mounted = true,
      handle = 0;
    async function update() {
      if (!mounted) return;
      if (!locked.current) {
        try {
          await sync();
        } catch {
          notify("실행 상태를 불러오지 못했습니다.");
        }
      }
      if (mounted) handle = window.setTimeout(update, 320);
    }
    void update();
    const off = window.__TAURI__.event.listen("request-close", () =>
      closeHandler.current(),
    );
    return () => {
      mounted = false;
      clearTimeout(handle);
      void off.then((fn) => fn());
    };
  }, []);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        if (popup) menu("");
        else if (form) cancel();
        else if (query) search("");
      }
    };
    const dismiss = (e: Event) => {
      if (!(e.target as HTMLElement)?.closest(".popupRoot")) menu("");
    };
    document.addEventListener("keydown", fn);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      document.removeEventListener("keydown", fn);
      document.removeEventListener("pointerdown", dismiss);
    };
  });
  useEffect(() => {
    if (data.closing && !active.length && !busy && !data.dirty)
      void run("exit");
  }, [data.closing, active.length, busy, data.dirty]);
  function guard(fn: () => void) {
    if (form && JSON.stringify(form.initial) !== JSON.stringify(form.config)) {
      ask({
        title: "편집을 그만할까요?",
        lead: "저장하지 않은 변경 사항이 있습니다.",
        detail: "계속하려면 변경 사항을 버리세요.",
        yes: "변경 버리기",
        danger: true,
        answer: (yes) => {
          ask(undefined);
          if (yes) {
            edit(undefined);
            fail(undefined);
            fn();
          }
        },
      });
    } else {
      edit(undefined);
      fail(undefined);
      fn();
    }
  }
  function cancel() {
    guard(() => {});
  }
  function choose(id: string, direction = 0) {
    if (!canNavigate || b?.id === id || !allowed.has(id)) return;
    guard(() => {
      visits.current.select(b?.id || "", id, direction);
      setFollow(true);
      if (direction) search("");
      pickId.current = id;
      select(id);
      menu("");
      void sync();
    });
  }
  function modify(bot: Bot) {
    menu("");
    fail(undefined);
    edit({
      config: bot.config,
      initial: bot.config,
      bot: bot.id,
      manual: true,
    });
  }
  function step(key: string) {
    menu(key === popup ? "" : key);
  }
  const pendingRegistration = useRef<{ guard: typeof guard } | null>(null);
  // The initial config is stable across keystrokes, but leaving this editor
  // or opening another dialog retires the request, even if we come back.
  useLayoutEffect(() => {
    return () => {
      pendingRegistration.current = null;
    };
  }, [
    b?.id,
    form?.bot,
    form?.initial,
    question,
    confirm?.run,
    data.closing,
    data.readError,
  ]);
  useLayoutEffect(() => {
    // Use the guard from the latest committed render, including edits and reverts.
    if (pendingRegistration.current) pendingRegistration.current.guard = guard;
  });
  async function register(method: string) {
    if (locked.current || question || confirm || data.closing || data.readError)
      return;
    const request = { guard };
    pendingRegistration.current = request;
    locked.current = true;
    working(true);
    menu("");
    try {
      const path = await pick(method);
      if (!path || pendingRegistration.current !== request) return;
      let next: Form;
      if (method === "folder") {
        const scan = await invoke<Scan>("scan", { folder: path });
        const config =
          scan.candidates[0]?.config || empty(scan.name, scan.folder);
        next = {
          scan,
          initial: config,
          config,
          manual: !scan.candidates.length,
        };
      } else {
        const config = empty(
          leaf(path).replace(/\.exe$/i, ""),
          base(path),
          path,
        );
        next = { initial: config, config, manual: true };
      }
      if (pendingRegistration.current === request)
        request.guard(() => edit(next));
    } catch (e) {
      if (pendingRegistration.current === request) notify(problem(e).message);
    } finally {
      pendingRegistration.current = null;
      locked.current = false;
      working(false);
    }
  }
  async function run(op: string, target?: Bot, targets?: string[]) {
    if (locked.current) return;
    locked.current = true;
    working(true);
    menu("");
    fail(undefined);
    try {
      const request = {
        op,
        bot: target?.id || (op === "save" ? form?.bot : undefined) || "",
        run: target?.run || "",
        config: op === "save" ? form?.config : undefined,
        targets,
      };
      const id = await invoke<string>("action", { request });
      if (op === "retry" && id === "shutdown_cancelled")
        notify(
          "실행 중인 그룹이 있어 앱 종료를 취소했습니다. 다시 중지할 수 있습니다.",
        );
      if (op === "save") {
        if (!editing) {
          visits.current.select(b?.id || "", id);
          setFollow(true);
        }
        pickId.current = id;
        select(id);
        search("");
        edit(undefined);
        if (editing)
          notify(
            b.owned
              ? "저장했습니다. 다음 실행부터 적용합니다."
              : "설정을 저장했습니다.",
          );
      }
      if (op === "start") setFollow(true);
      if (op === "remove") {
        if (target) visits.current.forget(target.id);
        setFollow(true);
        pickId.current = "";
        select("");
        search("");
        notify("등록을 해제했습니다. 원본 파일은 그대로 남아 있습니다.");
      }
    } catch (e) {
      const err = problem(e);
      if (op === "save") fail(err);
      else notify(err.message);
    } finally {
      if (op !== "exit") await sync().catch(() => {});
      locked.current = false;
      working(false);
    }
  }
  function close() {
    if (busy || question || confirm || data.closing) return;
    guard(() => {
      if (data.dirty && !active.length) {
        ask({
          title: "종료 결과를 저장하지 않고 닫을까요?",
          lead: "이번 종료 결과가 저장되지 않았습니다.",
          detail:
            "취소한 뒤 다시 저장할 수 있습니다. 지금 닫으면 이전에 저장된 목록과 결과가 유지됩니다.",
          danger: true,
          yes: "저장 없이 종료",
          answer: (yes) => {
            ask(undefined);
            if (yes) void run("exit_unsaved");
          },
        });
        return;
      }
      if (!active.length) {
        void run("exit");
        return;
      }
      const targets = active.map((v) => v.run);
      ask({
        title: "봇을 중지하고 종료할까요?",
        lead: active
          .map((v) => v.config.name + " " + number(v.live!.number))
          .join("  ·  "),
        detail:
          "그룹 종료가 확인될 때까지 이 창을 유지합니다. 강제 종료가 필요하면 다시 확인합니다.",
        yes: "중지 후 종료",
        answer: (yes) => {
          ask(undefined);
          if (yes) void run("shutdown", undefined, targets);
        },
      });
    });
  }
  closeHandler.current = close;
  function remove() {
    menu("");
    ask({
      title: b.config.name + " 등록을 해제할까요?",
      lead:
        "목록에서 " +
        b.config.name +
        " 항목과 저장된 실행 설정, 최근 결과를 삭제합니다.",
      detail: "아래 프로젝트 폴더와 원본 파일은 이 PC에 그대로 남습니다.",
      path: b.config.folder,
      danger: true,
      yes: "등록 해제",
      answer: (yes) => {
        ask(undefined);
        if (yes) void run("remove", b);
      },
    });
  }
  const openFolder = () => {
    menu("");
    void invoke("folder", { bot: b.id, current: b.owned }).catch((e) =>
      notify(problem(e).message),
    );
  };
  const q = confirm
    ? {
        key: confirm.run,
        title: confirm.config.name + " 강제 종료",
        lead:
          confirm.config.name +
          " " +
          number(confirm.live!.number) +
          "  ·  PID " +
          confirm.live!.pid,
        detail:
          confirm.live!.reason +
          " 이 실행과 하위 작업을 강제로 종료할까요? 저장되지 않은 작업이 사라질 수 있습니다.",
        yes: "강제 종료",
        danger: true,
        answer: (yes: boolean) => {
          ask(undefined);
          void run(yes ? "force" : "cancel", confirm);
        },
      }
    : question;
  const editor = form && (
    <Editor
      form={form}
      browse={(kind) => {
        // A picker for the current editor takes priority over an older scan.
        pendingRegistration.current = null;
        return pick(kind);
      }}
      set={(f) => {
        edit(f);
        fail(undefined);
      }}
      error={error}
      save={() => run("save")}
      cancel={cancel}
      busy={busy || data.closing}
      running={b?.owned}
    />
  );
  const add = (
    <>
      <button
        className="btn primary"
        onClick={() => register("folder")}
        disabled={busy}
      >
        <FolderOpen />
        프로젝트 폴더 선택
      </button>
      <button className="btn" onClick={() => register("exe")} disabled={busy}>
        <FileCode2 />
        실행 파일 지정
      </button>
    </>
  );
  const runConfig = b?.owned && b.live ? b.live.config : b?.config;
  const tabs = b && (
    <nav>
      <button
        className={!editing ? "current" : ""}
        onClick={() => {
          if (editing) cancel();
        }}
      >
        <SquareTerminal />
        로그
      </button>
      <button
        className={editing ? "current" : ""}
        disabled={busy || data.closing}
        onClick={() => {
          if (!editing) modify(b);
        }}
      >
        <SlidersHorizontal />
        실행 설정
      </button>
      {!editing && (
        <button className="right" onClick={openFolder} title={runConfig.folder}>
          <FolderOpen />
          폴더 열기
        </button>
      )}
    </nav>
  );
  const alert = (data.dirty || issues.length > 0 || data.closing) && (
    <section className="recovery" aria-label="저장과 종료 상태">
      {data.closing && (
        <div className="warn">
          <span>앱 종료 진행 중 · 실행 그룹을 확인하고 있습니다.</span>
          <button disabled={busy} onClick={() => run("stay")}>
            종료 취소
          </button>
        </div>
      )}
      {data.dirty && (
        <div className="warn">
          <span>
            {data.closing
              ? "종료 결과 미저장 · 종료를 취소한 뒤 다시 저장하세요."
              : "종료 결과를 저장하지 못했습니다. 권한과 여유 공간을 확인하세요."}
          </span>
          {!data.closing && (
            <button disabled={busy} onClick={() => run("flush")}>
              다시 저장
            </button>
          )}
        </div>
      )}
      {issues.map((item) => (
        <div className="warn" key={item.run}>
          <span title={item.live?.reason}>
            <b>{item.config.name}</b> {number(item.live!.number)} · PID{" "}
            {item.live?.pid} · 확인 필요 · {item.live?.reason}
          </span>
          <button disabled={busy} onClick={() => run("retry", item)}>
            종료 다시 확인
          </button>
        </div>
      ))}
    </section>
  );
  const filtered = data.items.filter((v) =>
    [v.config.name, v.config.folder].some((n) =>
      n.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  const disabled = busy || data.closing || b?.owned;
  const count = b?.live?.number || b?.last?.number;

  const menuButton = (
    <div className="popupRoot">
      <button
        className="btn more"
        aria-label="추가 동작"
        aria-expanded={popup === "more"}
        onClick={() => step("more")}
      >
        <Ellipsis />
      </button>
      {popup === "more" && (
        <div className="popup">
          <button disabled={busy || data.closing} onClick={() => modify(b)}>
            <PenLine />
            실행 설정 수정
          </button>
          <button onClick={openFolder}>
            <Folder />
            작업 폴더 열기
          </button>
          <button
            onClick={() => {
              menu("");
              ask({
                info: true,
                title: b.owned ? "현재 실행 명령" : "다음 실행 명령",
                lead: command(runConfig, true),
                detail: runConfig.folder,
                yes: "확인",
                answer: () => ask(undefined),
              });
            }}
          >
            <SquareTerminal />
            전체 경로 확인
          </button>
          <button
            className="bad"
            disabled={b.owned || busy || data.closing}
            title={b.owned ? "그룹 종료를 먼저 확인하세요." : ""}
            onClick={remove}
          >
            <Trash2 />
            등록 해제
          </button>
        </div>
      )}
    </div>
  );
  return (
    <main
      className={[wizard ? "register" : "", hidden ? "collapsed" : ""].join(
        " ",
      )}
    >
      <Bar
        hidden={hidden}
        blocked={!!q}
        busy={busy || data.closing}
        wizard={wizard}
        editing={editing}
        canAdd={!busy && !wizard && !data.closing && !data.readError && loaded}
        hasBot={!!b}
        hasLogs={!!b?.live && !editing && !wizard}
        follow={follow}
        prev={canNavigate && !!adjacent(-1)}
        next={canNavigate && !!adjacent(1)}
        show={() => {
          menu("");
          hide((value) => !value);
        }}
        search={focusSearch}
        move={move}
        close={close}
        register={register}
        folder={openFolder}
        view={switchView}
        toggleFollow={() => setFollow((v) => !v)}
        copy={copyLog}
        ask={ask}
        notify={notify}
        dismiss={() => menu("")}
      />
      {!wizard && !hidden && (
        <aside className="sidebar">
          <div className="search">
            <Search />
            <input
              ref={finder}
              aria-label="봇 검색"
              placeholder="봇 검색"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {query ? (
              <button aria-label="검색 지우기" onClick={() => search("")}>
                <X />
              </button>
            ) : (
              <kbd>Ctrl+K</kbd>
            )}
          </div>
          <div className="listTitle">
            <b>내 봇</b>
            {data.items.length}
          </div>
          <div className="list">
            {filtered.map((item) => (
              <button
                key={item.id}
                className={"bot" + (item.id === b.id ? " chosen" : "")}
                aria-current={item.id === b.id}
                title={item.config.name + "\n" + item.config.folder}
                onClick={() => choose(item.id)}
              >
                <Avatar name={item.config.name} size={36} />
                <span>
                  <b className="cut">{item.config.name}</b>
                  <small className="cut">
                    {data.items.some(
                      (x) =>
                        x.id !== item.id && x.config.name === item.config.name,
                    )
                      ? leaf(item.config.folder) + " · "
                      : ""}
                    {labels[item.phase]}
                  </small>
                </span>
                <i className={"dot " + item.phase} />
              </button>
            ))}
            {!filtered.length && loaded && !data.readError && (
              <p>{query ? "검색 결과가 없습니다." : "등록한 봇이 없습니다."}</p>
            )}
          </div>
          {data.items.length > 0 && (
            <AddMenu
              open={popup === "add"}
              toggle={() => step("add")}
              disabled={busy || data.closing}
            >
              {add}
            </AddMenu>
          )}
          <div className="pc">
            <Monitor />
            <b>내 컴퓨터</b>
            <span>{active.length}개 실행 중</span>
          </div>
        </aside>
      )}
      <div className="main">
        {alert}
        {wizard ? (
          editor
        ) : data.readError ? (
          <div className="empty">
            <AlertCircle size={50} />
            <h2>등록 목록을 보호하고 있습니다.</h2>
            <p>{data.readError}</p>
          </div>
        ) : !b ? (
          loaded && (
            <section className="empty">
              <div className="art">
                <img src={logo} />
                <Sparkle />
                <Sparkle />
              </div>
              <h1>첫 번째 봇을 등록하세요</h1>
              <p>
                이 컴퓨터에서 실행해 본 봇의 폴더를 선택하세요.
                <br />
                실행 방법을 확인한 뒤 원할 때 켤 수 있습니다.
              </p>
              <div className="actions">{add}</div>
              <small>
                <ShieldCheck />
                등록만으로 봇이 실행되거나 파일이 변경되지 않습니다.
              </small>
            </section>
          )
        ) : (
          <div className={"content " + (alert ? "hasWarnings" : "")}>
            <header className="identity">
              <Avatar name={b.config.name} size={52} />
              <div className="botmeta">
                <div>
                  <h1 className="cut" title={b.config.name}>
                    {b.config.name}
                  </h1>
                  <b className={"status " + b.phase}>
                    <i className={"dot " + b.phase} />
                    {labels[b.phase]}
                  </b>
                </div>
                <div className="sub">
                  <span>{methods[runConfig.method]}</span>
                  <span>
                    {count
                      ? (b.owned ? "현재 실행 " : "마지막 실행 ") +
                        number(count)
                      : "첫 실행 전"}
                  </span>
                  {!b.owned && b.live && (
                    <span
                      className="nextCommand"
                      title={command(b.config, true)}
                    >
                      다음 실행 · {command(b.config)}
                    </span>
                  )}
                  {b.owned && runConfig.method !== "exe" && (
                    <span>Discord 연결 미확인</span>
                  )}
                  {b.live &&
                    b.owned &&
                    JSON.stringify(b.config) !==
                      JSON.stringify(b.live.config) && (
                      <span className="light">다음 실행에 변경 적용</span>
                    )}
                </div>
              </div>
              {editing ? (
                <b className="editTag">
                  <PenLine />
                  실행 설정 편집 중
                </b>
              ) : (
                <div className="actions">
                  {b.owned ? (
                    <button
                      className="btn"
                      disabled={busy || data.closing || b.phase !== "running"}
                      onClick={(e) => {
                        if (e.detail <= 1) void run("stop", b);
                      }}
                    >
                      <Square />
                      {b.phase === "running" ? "중지" : labels[b.phase]}
                    </button>
                  ) : (
                    <button
                      className="btn primary"
                      disabled={disabled}
                      onClick={(e) => {
                        if (e.detail <= 1) void run("start", b);
                      }}
                    >
                      <Play />
                      실행
                    </button>
                  )}
                  {menuButton}
                </div>
              )}
            </header>
            {tabs}
            {!editing && b.error && (
              <div className="warn bad">
                <AlertCircle />
                {b.error.message}
                <button
                  disabled={busy || data.closing}
                  onClick={() => modify(b)}
                >
                  설정 수정
                </button>
              </div>
            )}
            {editing ? (
              editor
            ) : (
              <Logs
                key={b.id + b.run}
                bot={b}
                rows={
                  b.live &&
                  cache.current.id === b.id &&
                  cache.current.rev.startsWith(b.run + "-")
                    ? cache.current.rows
                    : blank
                }
                follow={follow}
                setFollow={setFollow}
                setCopyLog={setCopyLog}
                start={() => run("start", b)}
                active={active.length}
                disabled={disabled}
                notify={notify}
              />
            )}
          </div>
        )}
      </div>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {q && <Dialog q={q} key={q.key || q.title} />}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
