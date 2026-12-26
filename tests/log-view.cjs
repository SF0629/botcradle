/* No OS clipboard. Render the real Logs function with the two already masked lines
 * from the synthetic fixture and exercise its menu callback for each filter. */
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const ts = require("typescript");
const source = fs.readFileSync(path.join(__dirname, "../ui/logs.tsx"), "utf8");
const file = process.argv[2] || path.join(__dirname, "fixtures/masked.jsonl");
const rows = fs.readFileSync(file, "utf8").trim().split(/\r?\n/).map(JSON.parse)
  .find(x => x.test === "mask").data.lines;
assert.match(rows[0].text, /^READY \*+$/);
assert.equal(rows[1].side, 1);
const js = ts.transpileModule(source, {compilerOptions:{
  target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX
}}).outputText;
let mode = 0;
const react = {
  useRef:current => ({current}), useMemo:f => f(), useCallback:f => f, useLayoutEffect:f => f(),
  useState:() => [mode, v => {mode=v;}],
};
const model = {
  clock:()=>"", time:()=> "12:34:56", command:()=>"", labels:{running:"실행 중"}
};
const requireUI = name => name === "react" ? react : name === "./model" ? model : require(name);
const clipboard = [];
const exportsUI = {};
new Function("exports","require","navigator",js)(exportsUI,requireUI,{
  clipboard:{writeText:async text=>clipboard.push(text)}
});
const copyLog = {current:null};
const args = {
  bot:{config:{},phase:"running",owned:true,live:{config:{folder:"sample"},elapsed:1,pid:1,errors:[],dropped:[]}},
  rows, follow:true, setCopyLog:f => {copyLog.current = f ? f() : null;}, setFollow:()=>{}, notify:()=>{}
};
const expected = ["12:34:56  READY  "+rows[0].text.slice(6),"12:34:56  ERR  "+rows[1].text];
for (mode=0;mode<3;mode++) {
  exportsUI.default(args);
  copyLog.current();
  assert.equal(clipboard.at(-1), mode === 0 ? expected.join("\n") : expected[mode-1]);
}
exportsUI.default({...args,rows:[rows[0]]});
assert.equal(copyLog.current,null);
console.log(JSON.stringify({source:"Synthetic masked output", clipboard:"stub", all:2,stdout:1,stderr:1,empty:"disabled",passed:4}));
