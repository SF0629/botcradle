export type Config = {
  name: string;
  folder: string;
  exe: string;
  args: string[];
  method: string;
  mask: string;
  npm: string;
  script: string;
  review: string;
};
export type Form = {
  initial: Config;
  config: Config;
  scan?: Scan;
  manual: boolean;
  bot?: string;
};
export type Scan = {
  name: string;
  folder: string;
  candidates: { config: Config; body: string }[];
  env: string;
  note: string;
};
export type Issue = { field: string; message: string };
export type Line = { at: number; n: number; text: string; side: number };
export type Bot = {
  id: string;
  config: Config;
  phase: string;
  owned: boolean;
  run: string;
  error?: Issue;
  lines?: Line[];
  last?: {
    id: string;
    number: number;
    start: number;
    end: number;
    code: number;
    forced: boolean;
    incomplete: boolean;
  };
  live?: {
    number: number;
    pid: number;
    at: number;
    elapsed: number;
    config: Config;
    revision: string;
    dropped: boolean[];
    errors: boolean[];
    reason: string;
  };
};
export type View = {
  items: Bot[];
  readError?: string;
  dirty: boolean;
  closing: boolean;
};
declare global {
  interface Window {
    __TAURI__: {
      core: {
        invoke: <T = void>(
          cmd: string,
          args?: Record<string, unknown>,
        ) => Promise<T>;
      };
      event: { listen: (key: string, cb: () => void) => Promise<() => void> };
    };
  }
}
export const { invoke } = window.__TAURI__.core;
export const labels: Record<string, string> = {
  stopped: "중지됨",
  running: "실행 중",
  stopping: "중지 중",
  confirm: "승인 필요",
  checking: "종료 확인 중",
  unverified: "확인 필요",
  failed: "시작 실패",
  crashed: "비정상 종료",
};
export const methods: Record<string, string> = {
  python: "Python",
  node: "Node.js",
  npm: "npm",
  exe: "실행 파일",
};
export const leaf = (p: string) => p.split(/[\\/]/).at(-1) || p;
export const base = (p: string) =>
  p.slice(0, p.lastIndexOf("\\") + (p.lastIndexOf("\\") === 2 ? 1 : 0));
export const number = (n: number) => "#" + String(n).padStart(4, "0");
export const clock = (s: number) =>
  [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
export const time = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-GB", { hour12: false });
export const empty = (name: string, folder: string, exe = ""): Config => ({
  name,
  folder,
  exe,
  method: "exe",
  args: [],
  mask: "",
  script: "",
  npm: "",
  review: "",
});
function quote(s: string) {
  if (s && !/[\s"]/.test(s)) return s;
  return '"' + s.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1") + '"';
}
export function command(c: Config, full = false) {
  const exe = full ? c.exe : leaf(c.exe).replace(/\.exe$/i, "");
  let args = [exe, ...c.args];
  if (c.method === "npm") {
    args = [
      ...(full ? [exe, c.npm] : ["npm"]),
      "run",
      c.script,
      ...(c.args.length ? ["--", ...c.args] : []),
    ];
  }
  return args.map(quote).join(" ");
}
export const pick = (kind: string) => invoke<string | null>("pick", { kind });
export const problem = (e: unknown): Issue =>
  typeof e === "object" && e && "message" in e
    ? (e as Issue)
    : {
        field: "general",
        message: "요청을 완료하지 못했습니다. 대상과 앱 상태를 확인하세요.",
      };
export const title = (c: Config) =>
  c.method === "npm"
    ? "npm " + (c.script === "start" ? "start" : "run " + c.script)
    : c.method === "node"
      ? "Node.js로 직접 실행"
      : c.method === "python"
        ? "Python으로 직접 실행"
        : "실행 파일 직접 지정";
