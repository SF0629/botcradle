/* Independent interaction assertions, adapted from the local UI fixture.
 * Run against the supplied Vite dist only. No host integrations, sample bots or Windows functions are executed. */
const path=require("node:path"),fs=require("node:fs"),assert=require("node:assert/strict");
const dir=path.resolve(process.argv[2]||"dist"), out=path.resolve(process.argv[3]||"observed");
fs.mkdirSync(out,{recursive:true})
const report=[],problems=[]
function log(test, result) {report.push({test,...result});console.log(test,JSON.stringify(result));fs.writeFileSync(path.join(out,"interactions.json"), JSON.stringify(report,null,2))}
function init({count,mode}){
 const names=['Echo','Beacon','Nimbus','Atlas','Relay','Prairie','Indigo','Beta','Lumen','Vega','Delta','Pico']
 const config=(name,arg="index.js")=>({name,folder:"C:\\Demo\\"+name,exe:"C:\\Demo\\node.exe",method:"node",args:[arg],mask:"",npm:"",script:"",review:""})
 const items=Array.from({length:count},(_,i)=>{
 let name=names[i]||"Bot"+i
 let id="bot-"+i,run="run-"+i,c=config(name)
 const live={pid:9000+i,config:c,at:1700000000000,elapsed:100,number:1,reason:"",errors:[false,false],dropped:[false,false,false],revision:run+"-1"}
 if(mode==="recovery"){live.reason="그룹 종료를 확인하지 못했습니다."}
 if(mode==="paths"&&i===0)return {id,config:config('NextB','new.js'),owned:false,run,phase:"failed",live:{...live,config:config('FirstA','old.js')},error:{field:"args",message:"시작 파일을 찾을 수 없습니다."},last:{id:run,number:1,start:live.at,end:live.at+40e3,code:0}}
 return {id,config:c,owned:true,run,phase:mode==="recovery"?"unverified":"running",live}
 })
 const sim=window.sim={items,calls:[],closing:mode==="recovery",dirty:mode==="recovery",copied:[],mode}
 Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>sim.copied.push(t),readText:async()=>''}})
 window.__TAURI__={core:{async invoke(cmd,a){
  if(cmd==="view"){
   const bots=structuredClone(sim.items)
   const b=bots.find(i=>i.id===a.selected)
   if(b?.live&&b.live.revision!==a.revision){
    b.lines=(b.id==="bot-0" ? sim.override : null) ?? Array.from({length:sim.mode==='wrap'?(sim.n||100):3},(_,n)=>({at:b.live.at+n*1000,n:n+1,side:0,text:b.live.config.name+' - '+(n+1)+(sim.mode==='wrap'?' word'.repeat(sim.words||18):'')}))
   }
   return {items:bots,closing:sim.closing,dirty:sim.dirty}
  }
  if(cmd==="frame")return false;
  sim.calls.push([cmd,a])
  if(cmd==="pick")return sim.picked||null
  if(cmd==="action"){
   if(a.request.op==="stay")sim.closing=false
   if(a.request.op==="retry"){sim.closing=false;sim.items.find(i=>i.id===a.request.bot).phase="running";return 'shutdown_cancelled'}
   if(a.request.op==="flush")sim.dirty=false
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
 p.setDefaultTimeout(6000)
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
const shot=(p,f)=>p.screenshot({path:path.join(out,f+'.png')})
const btn=(p,t)=>p.getByRole('button',{name:t,exact:true})
const key=(p,k)=>p.keyboard.press(k)
const menu=async(p,t)=>p.locator('.menubar>button').getByText(t,{exact:true}).click()
const trace=p=>p.evaluate(()=>sim.calls)
const title=p=>p.locator('h1').textContent()
const clickMenu=(p,t)=>p.locator('.dropdown button').filter({hasText:t}).click()
const details=p=>p.locator('.lined .line').first().textContent()
const inspectButtons=p=>p.evaluate(()=>Array.from(document.querySelectorAll('.add .popup button,.dropdown button')).map(x=>{
 let r=x.getBoundingClientRect(),mid=r.y+r.height/2
 return {label:x.innerText,top:r.top,bottom:r.bottom,visiblePx:Math.max(0,Math.min(innerHeight,r.bottom)-Math.max(0,r.y)),centerHit:x.contains(document.elementFromPoint(r.x+r.width/2,mid))}
}))
const settle=async (p)=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))));
const snap=async (p)=>p.evaluate(()=>{
 const el=document.querySelector('.lined'),b=el.getBoundingClientRect()
 const first=[...el.children].find(v=>v.getBoundingClientRect().bottom>b.top)
 return {first:first?.dataset.idx,offset:Math.round(first?.getBoundingClientRect().y-b.y),top:el.scrollTop,max:el.scrollHeight-el.clientHeight,follow:document.querySelector('[role=switch]').getAttribute('aria-checked')}
})



const original = process.argv[4]==="before"
const choices=["folder","exe"]
async function pickResult(p,kind,via) {
  await settle(p)
  const calls=await trace(p)
  const last=calls.at(-1)
  assert.deepEqual(last,["pick",{kind}],via)
  assert.equal(await p.locator(".add .popup,.dropdown").count(),0)
  await p.evaluate(()=>sim.calls=[])
  return {via,kind:last[1].kind,returned:null}
}
for (const [w,h,n] of [[720,490,4],[1280,800,4],[720,490,5],[1280,800,9],[1280,800,10]]) {
  const p=await start(w,h,n)
  const trigger=p.locator(".add > button")
  const list=()=>p.locator(".bot").allTextContents()
  const prior=await list()
  const actions=[]
  for(const i of [0,1]){
    await trigger.click()
    const r=(await inspectButtons(p))[i]
    const rect=await p.locator(".add .popup button").nth(i).boundingBox()
    const center=[rect.x+rect.width/2,rect.y+rect.height/2]
    if(!r.centerHit) {
      assert(original)
      actions.push({via:"mouse",...r,center,skipped:"center outside client"})
      await key(p,"Escape")
    } else {
      await p.mouse.click(...center)
      actions.push({...r,center,...await pickResult(p,choices[i],"mouse")})
    }
    await trigger.focus()
    await key(p,"Enter")
    if(original) await key(p,"Tab")
    if(i)await key(p,original?"Tab":"ArrowDown")
    const focused=await p.evaluate(()=>document.activeElement.textContent)
    assert.equal(focused,r.label)
    await key(p,"Enter")
    actions.push({focused,...await pickResult(p,choices[i],"keyboard")})
    await menu(p,"파일")
    await clickMenu(p,"봇 등록")
    await p.locator(".dropdown button").nth(i).click()
    actions.push(await pickResult(p,choices[i],"file"))
    await p.mouse.move(w-65,h-65)
    await key(p,"Control+n")
    await p.waitForSelector(".dropdown[aria-activedescendant='mi-0']")
    if(i) {
      await key(p,"ArrowDown")
      await p.waitForSelector(".dropdown[aria-activedescendant='mi-1']")
    }
    await settle(p)
    await key(p,"Enter")
    actions.push(await pickResult(p,choices[i],"Ctrl+N"))
  }
  assert.deepEqual(await list(),prior)
  assert.equal(await title(p),"Echo")
  assert.deepEqual(await trace(p),[])
  log("activate-"+w+"x"+h+"-"+n,{actions,unchanged:true})
  await p.close()
}

{
  const p=await start(1280,800,5)
  await p.locator(".add > button").click()
  const large=await inspectButtons(p)
  await p.setViewportSize({width:720,height:490})
  await settle(p)
  const small=await inspectButtons(p)
  if(!original){
    assert(large.every(x=>x.centerHit)&&small.every(x=>x.centerHit))
    // Simulate enlarged controls while keeping the real minimum viewport.
    await p.addStyleTag({content:".add .popup button.btn {height:180px!important}"})
    await settle(p)
    await key(p,"End")
    await settle(p)
    const limit=await p.locator(".add .popup").evaluate(el=>{
      const b=el.getBoundingClientRect(),focus=document.activeElement.getBoundingClientRect()
      return {top:b.top,bottom:b.bottom,client:el.clientHeight,scroll:el.scrollHeight,
        scrollTop:el.scrollTop,focused:document.activeElement.textContent,
        focusedVisible:focus.top>=b.top&&focus.bottom<=b.bottom}
    })
    assert(limit.top>=36 && limit.bottom<=490 && limit.client<limit.scroll)
    assert(limit.scrollTop>0 && limit.focusedVisible)
    await shot(p,"constrained-test-only")
    await key(p,"Enter")
    log("constrained-test-only",{limit,...await pickResult(p,"exe","End+Enter")})
  }
  log("resize-open",{large,small})
  await p.close()
}
{
  const p=await start()
  await p.locator("nav button").nth(1).click()
  const input=p.locator(".arg input").first()
  const before=await input.inputValue()
  await p.locator(".add > button").click()
  await key(p,"Escape")
  const cleanRetained=await input.count()===1
  if(!cleanRetained){
    assert(original)
    await p.locator("nav button").nth(1).click()
  }
  await input.fill("draft.js")
  const cases=[]
  for(const via of ["sidebar","Ctrl+N","file"]){
    if(via==="sidebar")await p.locator(".add > button").click()
    if(via==="Ctrl+N")await key(p,"Control+n")
    if(via==="file"){
      await menu(p,"파일")
      await clickMenu(p,"봇 등록")
    }
    if(!await p.locator("dialog[open]").count())
      await p.locator(".add .popup button,.dropdown button").last().click()
    const prompt=await p.locator("dialog[open]").count()
    if(prompt){
      assert(original)
      await p.locator('dialog footer button').first().click()
    }else await pickResult(p,"exe",via)
    assert.equal(await input.inputValue(),"draft.js")
    cases.push({via,prompt:!!prompt,retained:await input.inputValue()})
  }
  if(!original){
    await p.evaluate(()=>sim.picked="C:\\Demo\\Selected.exe")
    await p.locator(".add > button").click()
    await p.locator(".add .popup button").last().click()
    await p.locator("dialog footer button").first().click()
    assert.equal(await input.inputValue(),"draft.js")
    assert.deepEqual(await trace(p),[["pick",{kind:"exe"}]])
    cases.push({via:"selected path, cancel discard",prompt:true,retained:"draft.js"})
  }
  log("draft",{before,cleanRetained,cases,actions:(await trace(p)).filter(x=>x[0]==="action")})
  await p.close()
}
async function replaceRows(p,rows,dropped=false){
  await p.evaluate(({rows,dropped})=>{
    sim.override=rows
    const b=sim.items[0]
    b.live.revision=b.run+"-"+(sim.revision=(sim.revision||1)+1)
    b.live.dropped[0]=dropped
  },{rows,dropped})
  await p.waitForFunction(({count,first,last})=>{
    const r=document.querySelectorAll(".line")
    return r.length===count && (!count ||
      (+r[0].dataset.idx===first && +r[r.length-1].dataset.idx===last))
  },{count:rows.length,first:rows[0]?.n,last:rows.at(-1)?.n})
  await settle(p)
}
function sameSpot(a,b){
  assert.deepEqual([a.first,a.offset,a.follow],[b.first,b.offset,b.follow])
}
{
  const p=await start()
  const numbered=(first,last)=>Array.from({length:last-first+1},(_,k)=>({
    n:first+k,at:1700000000000+k*100,side:0,text:"row "+(first+k)
  }))
  await replaceRows(p,numbered(1,120))
  const initial=await snap(p)
  await menu(p,"보기")
  await clickMenu(p,"자동 스크롤")
  await settle(p)
  const switchOff=await snap(p)
  assert.equal(switchOff.follow,"false")
  await replaceRows(p,numbered(1,121))
  const paused=await snap(p)
  sameSpot(switchOff,paused)
  await p.locator('.lined').evaluate(box=>box.scrollTop=box.children[35].offsetTop+6)
  await settle(p)
  const pinned=await snap(p)
  await replaceRows(p,numbered(19,139),true)
  const retained=await snap(p)
  sameSpot(pinned,retained)
  await replaceRows(p,numbered(52,172),true)
  const evicted=await snap(p)
  if(!original){
    assert.equal(evicted.first,"52")
    assert.equal(evicted.top,0)
    assert.equal(evicted.follow,"false")
  }
  await p.locator('.filter button').nth(1).click()
  await settle(p)
  const filter=await snap(p)
  assert.equal(filter.follow,"true")
  assert.equal(filter.top,filter.max)
  await replaceRows(p,numbered(62,182),true)
  const following=await snap(p)
  assert.equal(following.follow,"true")
  assert.equal(following.top,following.max)
  log("retention",{initial,switchOff,paused,pinned,retained,evicted,filter,following})
  await p.close()
}

{
  const p=await start()
  const mask=fs.readFileSync(process.argv[5]||"tests/fixtures/masked.jsonl","utf8")
    .trim().split(/\r?\n/).map(JSON.parse).find(x=>x.test==="mask").data.lines
  assert.match(mask[0].text,/^READY \*+$/)
  assert.equal(mask[1].side,1)
  const states=[]
  const header=p.locator(".log header [aria-label='표시된 로그 복사']")
  const entry=p.locator(".dropdown button").filter({hasText:"표시된 로그 복사"})
  async function sample(name,already=false){
    if(!already) await menu(p,"편집")
    await settle(p)
    const rows=await p.locator(".line").evaluateAll(a=>a.map(l=>Array.from(l.children).slice(1).map(x=>x.textContent).join("  ")))
    const button=await header.count()?await header.isEnabled():null
    const edit=await entry.isEnabled()
    if(button!==null)assert.equal(button,!!rows.length)
    if(!original)assert.equal(edit,!!rows.length)
    if(edit)await entry.click()
    else await key(p,"Escape")
    if(button)await header.click()
    const writes=await p.evaluate(()=>sim.copied.splice(0))
    assert.deepEqual(writes,rows.length?[rows.join("\n"),rows.join("\n")]:[])
    states.push({name,rows,button,edit,writes})
  }
  await replaceRows(p,[mask[0]])
  await sample("all-stdout")
  await p.locator(".filter button").nth(2).click()
  await sample("empty-stderr")
  await menu(p,"편집")
  await p.evaluate(rows=>{sim.override=rows;sim.items[0].live.revision="run-0-error"},mask)
  await p.waitForSelector(".line .ERR")
  await sample("first-stderr-open-menu",true)
  await p.locator(".filter button").nth(1).click()
  await sample("stdout")
  await p.locator(".filter button").first().click()
  await sample("all")
  await p.locator(".bot").nth(1).click()
  await p.waitForFunction(()=>document.querySelector(".line")?.textContent.includes("Beacon"))
  await sample("other-bot")
  await p.locator(".bot").first().click()
  await p.waitForSelector(".line .READY")
  await sample("original-bot")
  await menu(p,"편집")
  await replaceRows(p,[])
  await sample("cleared-open-menu",true)
  await replaceRows(p,mask)
  await p.locator("nav button").nth(1).click()
  await sample("settings")
  await p.locator("nav button").first().click()
  await p.waitForSelector(".line .READY")
  await p.evaluate(()=>{const b=sim.items[0];b.live=null;b.phase="stopped";b.owned=false})
  await p.waitForSelector(".success")
  await sample("no-session")
  assert.deepEqual(await trace(p),[])
  assert(states[2].rows[0].includes("ERR"))
  assert(states[3].rows[0].includes("READY  ***"))
  assert.equal(states[4].rows.length,2)
  assert(states[5].rows.every(v=>v.includes("Beacon")))
  log("copy",{backend:"Synthetic mask rows, isolated clipboard",states})
  await p.close()
}

assert.deepEqual(problems,[])
log("page-errors",{problems})
}finally{await br.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
