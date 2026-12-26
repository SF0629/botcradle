// Focused extensions of the tests/scan.cjs fixture.
/* Run against the supplied Vite dist only. No host integrations, sample bots or Windows functions are executed. */
const path=require("node:path"),fs=require("node:fs"),assert=require("node:assert/strict");
const dir=path.resolve(process.argv[2]||"dist"), out=path.resolve(process.argv[3]||"observed");
fs.mkdirSync(out,{recursive:true})
const report=[],problems=[]
function log(test, result) {report.push({test,...result});console.log(test,JSON.stringify(result));fs.writeFileSync(path.join(out,"transitions.json"), JSON.stringify(report,null,2))}
function init({count,mode}){
 const names=['Echo','Beacon','Nimbus','Atlas','Relay','Prairie','Indigo','Beta','Lumen','Vega','Delta','Pico']
 const config=(name,arg="index.js")=>({name,folder:"C:\\Demo\\"+name,exe:"C:\\Demo\\node.exe",method:"node",args:[arg],mask:"",npm:"",script:"",review:""})
 const items=Array.from({length:count},(_,i)=>{
 let name=names[i]||"Bot"+i
 let id="bot-"+i,run="run-"+i,c=config(name)
 const live={pid:9000+i,config:c,at:1700000000000,elapsed:100,number:1,reason:"",errors:[false,false],dropped:[false,false,false],revision:run+"-1"}
 
 return {id,config:c,owned:true,run,phase:mode==="recovery"?"unverified":"running",live}
 })
 const sim=window.sim={items,calls:[],closing:mode==="recovery",dirty:mode==="recovery",copied:[],mode}
 Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>sim.copied.push(t),readText:async()=>''}})
 window.__TAURI__={core:{async invoke(cmd,a){
  if(cmd==="view"){
   const bots=structuredClone(sim.items)
   const b=bots.find(i=>i.id===a.selected)
   if(b?.live&&b.live.revision!==a.revision){
    b.lines=Array.from({length:sim.mode==='wrap'?(sim.n||100):3},(_,n)=>({at:b.live.at+n*1000,n:n+1,side:0,text:b.live.config.name+' - '+(n+1)+(sim.mode==='wrap'?' word'.repeat(sim.words||18):'')}))
   }
   return {items:bots,closing:sim.closing,dirty:sim.dirty}
  }
  if(cmd==="frame")return false;
  sim.calls.push([cmd,a])
  if(cmd==="pick"&&["mask","exe"].includes(a.kind))return new Promise(resolve=>{
    sim.finishBrowse=()=>resolve(a.kind==="mask"?"C:\\Demo\\proof.txt":"C:\\Demo\\new-node.exe")
  })
  if(cmd==="pick")return sim.skipPick ? null : "C:\\Demo\\NewBot"
  if(cmd==="scan")return new Promise((resolve,reject)=>{
     sim.finishScan=(ok)=>{if(ok)resolve({name:"NewBot",folder:"C:\\Demo\\NewBot",candidates:[{config:config("NewBot","main.js"),body:""}],env:"",note:""}); else reject({field:"general",message:"시험용 폴더 검색 실패"})}
  })
  if(cmd==="action"){
   return a.request.bot
  }
  return null
 }},event:{listen:async(k,fn)=>{sim.close=fn;return()=>{}}}}
}
const engine=async()=>{const {chromium}=require("playwright");if(process.env.LOCAL_CHROME)return chromium.launch({executablePath:process.env.LOCAL_CHROME});return chromium.launch()}
;(async()=>{
const br=await engine()
try{
log('runtime',{browser:br.version()})
async function start(w=1280,h=800,n=4,mode="normal"){
 const p=await br.newPage({viewport:{width:w,height:h}})
 p.on("pageerror",err=>problems.push(err.message))
 p.setDefaultTimeout(5000)
 await p.route("**/*",route=>{
 const u=new URL(route.request().url()),file=u.pathname==="/"?"index.html":u.pathname.slice(1)
 if(u.host!=="local.test"||!(/^(index\.html|assets\/[A-Za-z0-9_.-]+)$/.test(file)))return route.abort()
 return route.fulfill({path:path.join(dir,file)})})
 await p.addInitScript(init,{count:n,mode})
 await p.goto('http://local.test/')
 await p.waitForSelector('.line')
 await p.evaluate(()=>document.fonts.ready)
 return p
}

const cases = [
  "leave", "leave-failure", "help-open", "help-dismissed", "guard-cancel",
  "guard-discard", "guard-dismissed", "switch-bot", "multiple", "mask", "exe",
  "late-discard", "failure-retry", "menu-only"
]
for (const test of cases) {
  const p = await start(1280,800,2)
  try {
    const snapshots = []
    const arg = p.locator(".arg input").first()
    const logs = p.locator("nav button").first()
    const edit = p.locator("nav button").nth(1)
    const cancel = p.locator("dialog[open] footer button").first()
    const discard = p.locator("dialog[open] footer button").last()
    const choose = async () => {
      await p.locator(".add > button").click()
      assert.equal(await p.locator("dialog[open]").count(),0)
      await p.locator(".add .popup button").first().click()
      await p.waitForFunction(()=>!!sim.finishScan)
      assert.ok(await edit.isDisabled())
    }
    const resolve = async (ok=true) => {
      await p.evaluate(ok => {
        const finish = sim.finishScan
        sim.finishScan = undefined
        finish(ok)
      },ok)
      await p.waitForFunction(()=>document.querySelector(".wizard,nav button:nth-child(2):enabled"))
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))
    }
    const record = async (step,expected) => {
      const s = await p.evaluate(()=> {
        const q = x => document.querySelector(x)
        return {
          bot:q(".bot.chosen b")?.textContent, log:!!q(".log"), wizard:!!q(".wizard"),
          editing:!!q(".editing"), title:q("dialog[open] h2")?.textContent||"",
          args:[...document.querySelectorAll(".arg input")].map(n=>n.value),
          name:q("#name")?.value, exe:q("#exe")?.value, mask:q(".maskitem span")?.title,
          toast:q(".toast")?.textContent||"", save:!!q(".editing .savebar .primary:enabled")
        }
      })
      snapshots.push({step,...s})
      for (const [k,v] of Object.entries({wizard:false,title:"",...(expected.wizard?{}:{bot:"Echo"}),...expected}))
        assert.deepEqual(s[k],v,test+" "+step+" "+k+" "+JSON.stringify(s))
    }
    const dirty = "편집을 그만할까요?"
    const help = "키보드 단축키"
    const late = {editing:true, args:["late.js"]}
    await edit.click()
    assert.equal(await arg.inputValue(),"index.js")
    if (test==="menu-only") {
      await arg.fill("draft.js")
      await p.locator(".add > button").click()
      await p.locator(".add .popup").waitFor()
      await record("open",{args:["draft.js"]})
      await p.keyboard.press("Escape")
      await record("dismissed",{args:["draft.js"],save:true})
    } else {
      await choose()
      await record("pending",{args:["index.js"],save:false})
      if (test.startsWith("leave")) {
        await logs.click()
        await record("left",{log:true,editing:false})
        await resolve(test==="leave")
        await record("settled",{log:true,editing:false,toast:""})
        await edit.click()
        await record("reopened",{args:["index.js"],save:true})
      } else if (test.startsWith("help")) {
        await p.keyboard.press("F1")
        await p.locator("dialog[open]").waitFor()
        await record("help",{title:help})
        if (test==="help-open") {
          await resolve()
          await record("settled",{title:help,editing:true})
          await cancel.click()
          await record("returned",{save:true,args:["index.js"]})
        } else {
          await cancel.click()
          await arg.fill("late.js")
          await resolve()
          await record("settled",{...late,save:true})
        }
      } else if (test.startsWith("guard")) {
        await arg.fill("late.js")
        await logs.click()
        await p.locator("dialog[open]").waitFor()
        await record("other-question",{...late,title:dirty})
        if (test==="guard-dismissed") {
          await cancel.click()
          await arg.fill("newer.js")
          await resolve()
          await record("settled",{args:["newer.js"],save:true})
        } else {
          await resolve()
          await record("settled",{...late,title:dirty})
          if (test==="guard-discard") {
            await discard.click()
            await record("logs-only",{log:true,editing:false})
          } else {
            await cancel.click()
            await record("returned",{...late,save:true})
          }
        }
      } else if (test==="switch-bot") {
        await arg.fill("late.js")
        const second = p.locator(".bot").nth(1)
        await second.click()
        await record("blocked",{...late,save:false})
        await resolve()
        await record("settled",{title:dirty,...late})
        await cancel.click()
        await record("retained",{...late,save:true})
        await second.click()
        await p.locator("dialog[open]").waitFor()
        await record("can-navigate",{title:dirty,...late})
        await discard.click()
        await record("switched",{bot:"Beacon",log:true})
      } else if (test==="multiple") {
        await arg.fill("late.js")
        await p.locator("#args button.btn").click()
        // The editor focuses a newly added argument in requestAnimationFrame.
        // Complete that focus change before typing into the name field.
        await p.waitForFunction(() => document.activeElement === document.querySelectorAll(".arg input")[1])
        await p.locator(".arg input").nth(1).fill("--demo")
        await p.locator("#name").fill("변경한 이름")
        await resolve()
        await record("settled",{args:["late.js","--demo"],title:dirty})
        await p.keyboard.press("Escape")
        await p.locator("dialog[open]").waitFor({state:"detached"})
        await record("returned",{name:"변경한 이름",args:["late.js","--demo"],save:true})
      } else if (test==="mask" || test==="exe") {
        await arg.fill("late.js")
        await p.locator(test==="mask"?"#mask":"#exe + button").click()
        await p.waitForFunction(()=>!!sim.finishBrowse)
        await resolve()
        await record("new-picker",{...late})
        await p.evaluate(()=>sim.finishBrowse())
        await p.waitForFunction(()=>document.querySelector(".maskitem") || document.querySelector("#exe")?.value.endsWith("new-node.exe"))
        const field = test==="mask" ? {mask:"C:\\Demo\\proof.txt"} : {exe:"C:\\Demo\\new-node.exe"}
        await record("returned",{...late,...field,save:true})
      } else {
        await arg.fill("late.js")
        if (test==="failure-retry") {
          await resolve(false)
          await record("failed",{...late,toast:"시험용 폴더 검색 실패",save:true})
          await choose()
          await arg.fill("newer.js")
          await resolve()
          await record("retried",{title:dirty,args:["newer.js"]})
          await cancel.click()
          await record("returned",{args:["newer.js"],save:true})
        } else {
          await resolve()
          await record("settled",{title:dirty,...late})
          await discard.click()
          await record("accepted",{wizard:true,name:"NewBot"})
        }
      }
    }
    const calls = await p.evaluate(()=>sim.calls)
    const pair = [["pick",{kind:"folder"}],["scan",{folder:"C:\\Demo\\NewBot"}]]
    const expected = test==="menu-only" ? [] : test==="failure-retry" ? [...pair,...pair] :
      ["mask","exe"].includes(test) ? [...pair,["pick",{kind:test}]] : pair
    assert.deepEqual(calls,expected,test+" calls")
    log(test,{snapshots,calls,ok:true})
  } catch (e) {
    console.error("failed case",test)
    throw e
  } finally {await p.close()}
}
assert.deepEqual(problems,[])
log("summary",{total:cases.length,failed:[],problems})
} finally {await br.close()}
})().catch(e=>{console.error(e);process.exitCode=2})

