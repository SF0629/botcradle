/* Run against the supplied Vite dist only. No host integrations, sample bots or Windows functions are executed. */
const path=require("node:path"),fs=require("node:fs"),assert=require("node:assert/strict");
const dir=path.resolve(process.argv[2]||"dist"), out=path.resolve(process.argv[3]||"observed");
fs.mkdirSync(out,{recursive:true})
const report=[],problems=[]
function log(test, result) {report.push({test,...result});console.log(test,JSON.stringify(result));fs.writeFileSync(path.join(out,"scan.json"), JSON.stringify(report,null,2))}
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
// Control the return of scan. Never write values to product state through the stub.
const cases=['clean','pre','pre-discard','pick-cancel','fail','late','late-key','pre-revert']
const replaceText=async (p,field,value)=>{
  await field.click({timeout:1500})
  await p.keyboard.press('Control+a')
  await p.keyboard.type(value,{delay:15})
  assert.equal(await field.inputValue(),value)
}
for(const variant of cases){
 const p=await start(1280,800,2)
 try {
  await p.locator('nav button').nth(1).click()
  const field=p.locator('.arg input').first()
  const initial=await field.inputValue()
  assert.equal(initial,'index.js')
  if(variant.startsWith('pre')||variant==='pick-cancel')await replaceText(p,field,'draft.js')
  const atStart=await field.inputValue()
  if(variant==='pick-cancel')await p.evaluate(()=>sim.skipPick=true)
  if(variant==='late-key'){
    await p.keyboard.press('Control+n')
    await p.keyboard.press('Enter')
  }else{
    await p.locator('.add > button').click()
    await p.locator('.add .popup button').first().click()
  }
  const requested=variant!=='pick-cancel'
  if(requested)await p.waitForFunction(()=>!!sim.finishScan)
  else await p.waitForFunction(()=>sim.calls.some(([k])=>k==='pick'))
  const editable=await field.isEditable()
  let typed=false
  if(['late','late-key','fail','pre-revert'].includes(variant)&&editable) {
    await replaceText(p,field,variant==='pre-revert'?'index.js':'late.js')
    typed=true
  }
  await p.waitForTimeout(150)
  const pending=await field.inputValue()
  if(requested)await p.evaluate(ok=>sim.finishScan(ok),variant!=='fail')
  // Wait until React presents the wizard, a guard, or the old form with Save re-enabled.
  await p.waitForFunction(()=>document.querySelector('dialog[open],.wizard')||
    [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='저장'&&!b.disabled))
  await p.waitForTimeout(100)
  const dialog=await p.locator('dialog[open]').count()>0
  const accept=variant==='pre-discard'
  const dialogTitle=dialog?await p.locator('dialog[open]').first().innerText():null
  if(dialog)await p.locator('dialog[open] footer button').nth(accept?-1:0).click()
  await p.waitForTimeout(70)
  const wizard=await p.locator('.wizard').count()>0
  if(wizard){
    await p.locator('.stepbar button').first().click()
    await p.locator('nav button').nth(1).click()
  }
  const finalValue=await field.inputValue()
  const calls=await p.evaluate(()=>sim.calls)
  const needDialog=requested&&variant!=='fail'&&pending!==initial
  const needWizard=requested&&variant!=='fail'&&(!needDialog||accept)
  const needValue=needWizard?initial:pending
  const ok=dialog===needDialog&&wizard===needWizard&&finalValue===needValue&&
    calls.map(c=>c[0]).join(',')===(requested?'pick,scan':'pick')&&calls[0][1].kind==='folder'
  log(variant,{initial,atStart,editable,typed,pending,dialog,dialogTitle,answer:dialog?(accept?'discard':'cancel'):null,wizard,finalValue,calls,expected:{dialog:needDialog,wizard:needWizard,finalValue:needValue},ok})
 }finally{await p.close()}
}
const failed=report.filter(v=>v.ok===false).map(v=>v.test)
log('summary',{total:cases.length,failed,problems})
if(failed.length||problems.length)process.exitCode=1
}finally{await br.close()}
})().catch(e=>{console.error(e);process.exitCode=2})
