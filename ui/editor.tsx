import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Circle,
  CircleDot,
  ClipboardList,
  FileCode2,
  FileLock2,
  Folder,
  Info,
  Package,
  PenLine,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  X,
} from "lucide-react";
import {
  Form,
  Config,
  Issue,
  invoke,
  command,
  type pick,
  leaf,
  empty,
  title,
  problem,
} from "./model";
import { Avatar, Field } from "./shared";
type Props = {
  form: Form;
  browse: typeof pick;
  set: (f: Form) => void;
  error?: Issue;
  save: () => void;
  cancel: () => void;
  busy: boolean;
  running?: boolean;
};
export function Editor({
  form: f,
  browse,
  set,
  error,
  save,
  cancel,
  busy,
  running,
}: Props) {
  const c = f.config,
    edit = !!f.bot,
    scan = f.scan;
  const patch = (update: Partial<Config>) =>
    set({ ...f, config: { ...c, ...update } });
  const [preview, setPreview] = useState<{
    review: string;
    body: string;
  } | null>(null);
  const [warning, setWarning] = useState("");
  useEffect(() => {
    let ignore = false;
    setWarning("");
    setPreview(null);
    if (c.method === "npm") {
      const timer = setTimeout(
        () =>
          invoke<{ review: string; body: string }>("preview", { config: c })
            .then((v) => {
              if (!ignore) setPreview(v);
            })
            .catch((e) => {
              if (!ignore) setWarning(problem(e).message);
            }),
        120,
      );
      return () => {
        clearTimeout(timer);
        ignore = true;
      };
    }
  }, [c.folder, c.mask, c.method, c.script]);
  useEffect(() => {
    if (error) {
      const field = document.getElementById(error.field);
      field?.scrollIntoView({ block: "center" });
      field?.focus();
    }
  }, [error]);
  const browseMask = async () => {
    const value = await browse("mask");
    if (value) patch({ mask: value });
  };
  const name = (
    <div className="field namefield">
      <label htmlFor="name">표시 이름</label>
      <div className="box">
        <input
          id="name"
          value={c.name}
          maxLength={80}
          aria-invalid={error?.field === "name"}
          onChange={(e) => patch({ name: e.target.value })}
        />
        <PenLine />
      </div>
    </div>
  );
  const mask = (
    <div className={"mask " + (edit ? "panel" : "")}>
      <div>
        <b>
          {edit && <FileLock2 />}
          {edit ? "로그에서 가릴 값의 출처" : "환경변수 파일"}
        </b>
        {c.mask ? (
          <span className="maskitem">
            <span className="mono cut" title={c.mask}>
              {edit ? c.mask : leaf(c.mask)}
            </span>
            <em>읽기 전용</em>
            <button
              type="button"
              onClick={() => patch({ mask: "" })}
              aria-label="마스킹 파일 선택 해제"
            >
              <X />
            </button>
          </span>
        ) : (
          <>
            {scan?.env && (
              <button
                type="button"
                className="link"
                onClick={() => patch({ mask: scan.env })}
              >
                .env 선택
              </button>
            )}
            {!scan?.env && <span>선택 안 함</span>}
          </>
        )}
        <button
          type="button"
          className={edit ? "btn" : "link"}
          id="mask"
          onClick={browseMask}
        >
          {c.mask ? "변경" : "파일 선택"}
        </button>
      </div>
      <p>
        {edit
          ? "봇이 직접 읽는 파일입니다. 관리자는 값을 보관하지 않고 로그에서 일치하는 내용을 가립니다."
          : "봇이 직접 읽습니다. 선택한 파일의 값은 로그에서 가립니다."}
      </p>
      {error?.field === "mask" && (
        <small className="bad">{error.message}</small>
      )}
    </div>
  );
  const npm = c.method === "npm" && (
    <div className="npminfo">
      <b>
        <Package />
        npm run {c.script}
      </b>
      {preview && <pre>{preview.body}</pre>}
      <p>
        npm이 위 명령과 추가 작업을 실행할 수 있습니다. 신뢰하는 프로젝트만
        실행하세요.
      </p>
      {warning && <small className="bad">{warning}</small>}
      {preview && preview.review !== c.review && (
        <button
          type="button"
          className="link"
          onClick={() => patch({ review: preview.review })}
        >
          변경된 스크립트 확인
        </button>
      )}
    </div>
  );
  const fields = (
    <>
      <Field
        name="exe"
        browse={browse}
        label={
          c.method === "python"
            ? "실행 파일 · Python"
            : c.method === "npm"
              ? "실행 파일 · Node.js"
              : "실행 파일"
        }
        kind="exe"
        value={c.exe}
        placeholder="실행할 .exe 파일을 선택하세요"
        error={error}
        change={(exe) =>
          patch({
            exe,
            ...(f.manual &&
            !edit &&
            c.method !== "npm" &&
            leaf(exe).toLowerCase() !== leaf(c.exe).toLowerCase()
              ? { method: "exe" }
              : {}),
          })
        }
      />
      {c.method === "npm" && (
        <>
          <Field
            name="npm"
            browse={browse}
            label="npm 실행 경로"
            kind="npm"
            value={c.npm}
            error={error}
            change={(npm) => patch({ npm })}
          />
          {npm}
        </>
      )}
      <div className="field arguments" id="args" tabIndex={-1}>
        <label>{edit ? "시작 파일 또는 인수" : "인수"}</label>
        {c.args.map((a, i) => (
          <div className="arg" key={i}>
            <div className="box">
              <input
                className="mono"
                aria-label={"인수 " + (i + 1)}
                placeholder="빈 인수"
                value={a}
                onChange={(e) =>
                  patch({
                    args: c.args.map((s, j) => (j === i ? e.target.value : s)),
                  })
                }
              />
              <button
                type="button"
                onClick={() =>
                  patch({ args: c.args.filter((_, j) => i !== j) })
                }
                aria-label={"인수 " + (i + 1) + " 삭제"}
              >
                <X />
              </button>
            </div>
            {i === c.args.length - 1 && add()}
          </div>
        ))}
        {!c.args.length && add()}
        <small>한 칸에 인수 하나를 입력하세요. 비밀값은 입력하지 마세요.</small>
        {error?.field === "args" && (
          <small className="bad">{error.message}</small>
        )}
      </div>
      <Field
        name="folder"
        browse={browse}
        label="작업 폴더"
        kind="folder"
        value={c.folder}
        error={error}
        change={(folder) => patch({ folder })}
      />
    </>
  );
  function add() {
    return (
      <button
        type="button"
        className="btn"
        onClick={() => {
          patch({ args: [...c.args, ""] });
          requestAnimationFrame(() =>
            document
              .querySelectorAll<HTMLInputElement>(".arg input")
              [c.args.length]?.focus(),
          );
        }}
      >
        <Plus />
        추가
      </button>
    );
  }
  const footer = (
    <footer className="savebar">
      {!edit && (
        <button type="button" className="btn" onClick={cancel}>
          취소
        </button>
      )}
      {error ? (
        <span className="bad" role="alert">
          {error.message}
        </span>
      ) : (
        <span>
          {edit
            ? running
              ? "저장해도 실행 중인 " + f.initial.name + "는 그대로 유지됩니다."
              : "저장한 설정으로 다음에 실행합니다."
            : "등록 후 직접 실행할 수 있습니다."}
        </span>
      )}
      {edit && (
        <button type="button" className="btn" onClick={cancel}>
          취소
        </button>
      )}
      <button
        type="button"
        className="btn primary"
        disabled={busy}
        onClick={save}
      >
        {!edit && <Check />}
        {edit ? "저장" : "등록하기"}
      </button>
    </footer>
  );
  if (edit)
    return (
      <section className="editing">
        <div className="editorbody">
          <div className="sectiontitle">
            <h3>
              <Terminal />
              실행 방법
            </h3>
            {running && <em>다음 실행에 적용</em>}
          </div>
          {fields}
          {mask}
          {name}
          <div className="additional">
            <label>실행 명령</label>
            <code>{command(c, true)}</code>
          </div>
        </div>
        {footer}
      </section>
    );
  const first = scan?.candidates[0]?.config;
  return (
    <section className="wizard">
      <div className="stepbar">
        <button className="icon" onClick={cancel} aria-label="뒤로">
          <ArrowLeft />
        </button>
        <h1>봇 등록</h1>
        <div className="steps">
          <i>
            <Check />
          </i>
          프로젝트 선택
          <hr />
          <i>2</i>
          <b>실행 방법 확인</b>
          <hr />
          <i>3</i>등록 완료
        </div>
      </div>
      <div className="panels">
        <section className="panel selection">
          <h3>
            <Terminal />
            {f.manual ? "직접 실행 방법 지정" : "실행 방법 선택"}
          </h3>
          {f.manual ? (
            <>
              <p>
                {scan && !first ? "폴더에서 시작 파일을 찾지 못했습니다. " : ""}
                실행 파일을 고른 뒤 인수를 한 항목씩 추가하세요.
              </p>
              {fields}
              {first && (
                <button
                  className="link back"
                  onClick={() =>
                    set({
                      ...f,
                      manual: false,
                      config: { ...first, name: c.name, mask: c.mask },
                    })
                  }
                >
                  <ArrowLeft />
                  찾은 실행 방법으로 돌아가기
                </button>
              )}
            </>
          ) : (
            <>
              <p>
                폴더에서 실행 방법 {scan?.candidates.length}개를 찾았습니다.
                평소 쓰는 방법을 선택하세요.
              </p>
              <div className="choices">
                {scan?.candidates.map(({ config: v, body }, i) => {
                  const active =
                    c.method === v.method &&
                    c.script === v.script &&
                    c.exe === v.exe &&
                    JSON.stringify(c.args) === JSON.stringify(v.args);
                  const info = v.method === "npm" ? body : command(v);
                  return (
                    <button
                      className={"choice" + (active ? " chosen" : "")}
                      key={i}
                      aria-pressed={active}
                      title={v.exe + "\n" + info}
                      onClick={() =>
                        set({
                          ...f,
                          config: { ...v, name: c.name, mask: c.mask },
                        })
                      }
                    >
                      {active ? <CircleDot /> : <Circle />}
                      <span>
                        <b>{title(v)}</b>
                        <code className="cut">
                          {v.method === "python" ? v.exe + " · " + info : info}
                        </code>
                      </span>
                      {v.method === "npm" ? <Package /> : <FileCode2 />}
                    </button>
                  );
                })}
                <button
                  className="manual"
                  onClick={() =>
                    set({
                      ...f,
                      manual: true,
                      config:
                        c.method === "npm"
                          ? { ...empty(c.name, c.folder, c.exe), mask: c.mask }
                          : c,
                    })
                  }
                >
                  <SlidersHorizontal />
                  실행 파일과 인수 직접 지정
                  <ChevronRight />
                </button>
              </div>
              {scan?.note && <p>{scan.note}</p>}
              <div className="hint">
                <Info />
                npm을 선택하면 해당 스크립트에 지정된 작업도 함께 실행됩니다.
              </div>
              {(error?.field === "exe" ||
                error?.field === "npm" ||
                !c.exe ||
                (c.method === "npm" && !c.npm)) && (
                <button
                  className="link"
                  onClick={() => set({ ...f, manual: true })}
                >
                  실행 경로 직접 수정
                </button>
              )}
            </>
          )}
        </section>
        <section className="panel summary">
          <h3>
            <ClipboardList />
            등록 정보
          </h3>
          <div className="named">
            <Avatar size={60} name={c.name} />
            {name}
          </div>
          <label>작업 폴더</label>
          <code>{c.folder}</code>
          <label>실행 명령</label>
          <code className="light">{command(c)}</code>
          {!f.manual && (
            <details>
              <summary>실제 실행 경로</summary>
              <code>{command(c, true)}</code>
            </details>
          )}
          {!f.manual && npm}
          {mask}
          <div className="preserve">
            <b>
              <ShieldCheck />
              프로젝트의 원본을 유지합니다.
            </b>
            <p>경로와 실행 설정만 이 PC에 저장합니다.</p>
          </div>
        </section>
      </div>
      {footer}
    </section>
  );
}
