const ts = require("typescript");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../ui/history.ts"), "utf8");
const js = ts.transpileModule(source, {compilerOptions:{target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS}});
const moduleExports = {};
new Function("exports", js.outputText)(moduleExports);
const trail = new moduleExports.Visits();
const ids = new Set(["one", "two", "three", "other"]);
let current = "one";
const log=[];
function check(expectedBack,expectedForward,action){
  const back=trail.adjacent(-1,current,ids);
  const next=trail.adjacent(1,current,ids);
  assert.deepEqual([back,next],[expectedBack,expectedForward]);
  log.push({action,current,back:back||null,forward:next||null});
}
function select(to,direction=0){
  trail.select(current,to,direction);current=to;
}
check(undefined,undefined,"initial");
select("two");select("three");
check("two",undefined,"choice");
for(let i=0;i<100;i++)trail.adjacent(-1,current,ids);
check("two",undefined,"no commit on inspection");
select("two",-1);
check("one","three","back");
select("three",1);
check("two",undefined,"forward");
select("two",-1);select("other");
check("two",undefined,"new choice discards future");
ids.delete("two");
check("one",undefined,"absent id skipped");
trail.forget("two");select("one",-1);
check(undefined,"other","removed id pruned");
select("other",1);select("other");
check("one",undefined,"repeated selection");
console.log(JSON.stringify({test:"history", passed:log.length,steps:log},null,2));
