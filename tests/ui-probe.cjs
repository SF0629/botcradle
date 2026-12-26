/* Run against the supplied Vite dist only. No host integrations, sample bots or Windows functions are executed. */
const path=require("node:path"),fs=require("node:fs"),assert=require("node:assert/strict");
const dir=path.resolve(process.argv[2]||"dist"), out=path.resolve(process.argv[3]||"observed");
fs.mkdirSync(out,{recursive:true})
const report=[],problems=[]
function log(test, result) {report.push({test,...result});console.log(test,JSON.stringify(result));fs.writeFileSync(path.join(out,"results.json"), JSON.stringify(report,null,2))}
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
    b.lines=Array.from({length:sim.mode==='wrap'?(sim.n||100):3},(_,n)=>({at:b.live.at+n*1000,n:n+1,side:0,text:b.live.config.name+' - '+(n+1)+(sim.mode==='wrap'?' word'.repeat(sim.words||18):'')}))
   }
   return {items:bots,closing:sim.closing,dirty:sim.dirty}
  }
  if(cmd==="frame")return false;
  sim.calls.push([cmd,a])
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
 p.setDefaultTimeout(3000)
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
for (let [w,h,n] of [[720,490,4],[1280,800,4],[720,490,5],[1280,800,9],[1280,800,10]]){
 const p=await start(w,h,n)
 await p.locator('.add > button').click()
 let a=await inspectButtons(p)
 if(n===5||n===9||n===10)await shot(p,'sidebar-'+w+'-'+n)
 await key(p,"Escape")
 await key(p,"Control+n")
 let b=await inspectButtons(p)
 log("add-"+w+"x"+h+"-"+n,{sidebar:a,keyboard:b})
 await p.close()
}
let p=await start()
await p.locator('.bot').nth(2).click()
await p.waitForFunction(()=>document.querySelector('.line')?.textContent.includes('Nimbus'))
await key(p,'Alt+ArrowLeft')
await p.waitForFunction(()=>document.querySelector('.line')?.textContent.includes('Echo'))
await key(p,'Alt+ArrowRight')
await p.waitForFunction(()=>document.querySelector('.line')?.textContent.includes('Nimbus'))
await key(p,'Control+b')
await key(p,'Control+k')
await p.waitForFunction(()=>document.activeElement===document.querySelector('.search input'))
await p.locator('nav button').nth(1).click()
await p.locator('.arg input').first().fill("changed.js")
await key(p,'Alt+ArrowLeft')
await p.waitForSelector('dialog')
await key(p,"Control+b")
await p.locator('dialog footer button').first().click()
log("unsaved-navigation",{title:await title(p),value:await p.locator(".arg input").first().inputValue(),sidebar:await p.locator(".sidebar").count(),calls:await trace(p)})
await p.close()
p=await start(720,490,2,"recovery")
await p.locator(".search input").fill("Beacon")
const warn=await p.locator(".recovery button").allTextContents()
await p.locator(".recovery button").nth(1).click()
await p.locator(".recovery button").filter({hasText:'다시 저장'}).click()
log("recovery",{warn,calls:await trace(p)})
await p.close()
p=await start(1280,800,1,"paths")
await p.locator('.identity .more').click()
await p.locator('.identity .popup button').filter({hasText:"전체 경로"}).click()
const cmd=await p.locator('dialog').innerText()
await key(p,'Escape')
await p.locator('nav .right').click()
log("paths",{dialog:cmd,history:await p.locator('.metrics').innerText(),line:await details(p),calls:await trace(p)})
await p.close()
p=await start()
await p.locator('.filter button').nth(2).click()
await menu(p,"편집")
const copy=p.locator(".dropdown button").filter({hasText:"표시된 로그 복사"})
const available=await copy.isEnabled()
await shot(p,'empty-copy')
if(available)await copy.click()
log("empty-filter",{buttonEnabled:await p.locator('.log header button[aria-label]').last().isEnabled(),menuEnabled:available,clipboardCalls:await p.evaluate(()=>sim.copied.length),toast:await p.locator(".toast").allTextContents()})
await p.close()
const settle=async (p)=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))));
const snap=async (p)=>p.evaluate(()=>{
 const el=document.querySelector('.lined'),b=el.getBoundingClientRect()
 const first=[...el.children].find(v=>v.getBoundingClientRect().bottom>b.top)
 return {first:first?.dataset.idx,offset:Math.round(first?.getBoundingClientRect().y-b.y),top:el.scrollTop,max:el.scrollHeight-el.clientHeight,follow:document.querySelector('[role=switch]').getAttribute('aria-checked')}
})
p=await start(1280,800,3,'wrap')
const jump=async target=>{await p.evaluate(target=>{const q=document.querySelector('.lined');q.scrollTop=target==='end'?q.scrollHeight:q.children[target].offsetTop+5},target);await settle(p)}
await jump(25)
let before=await snap(p);await key(p,'Control+b');await settle(p);let after=await snap(p)
await key(p,'Control+b');await settle(p);let expanded=await snap(p)
log("wrap-toggle",{before,after,expanded})
await jump(8);before=await snap(p)
await jump("end");after=await snap(p)
await p.evaluate(()=>{sim.n=101;sim.items[0].live.revision=sim.items[0].run+'-2'})
await p.waitForFunction(()=>document.querySelectorAll('.line').length===101)
await settle(p)
log('manual-return',{before,scrolledToEnd:after,afterNewLine:await snap(p)})
await p.close()

for (const pathKey of ['End','Wheel']){
 p=await start(1280,800,3,'wrap')
 await p.locator('.lined').focus()
 await p.mouse.move(700,430)
 const topState=await snap(p)
 if(pathKey==='End'){await key(p,'Home')}else{await p.mouse.wheel(0,-1450)}
 await p.waitForFunction(()=>document.querySelector('[role=switch]').getAttribute('aria-checked')==='false')
 await p.waitForTimeout(350)
 const upState=await snap(p)
 if(pathKey==='End'){await key(p,'End')}else{await p.mouse.wheel(0,6000)}
 await p.waitForFunction(()=>{const n=document.querySelector('.lined');return n.scrollHeight-n.scrollTop-n.clientHeight<2})
 await p.waitForTimeout(310)
 const endState=await snap(p)
 await p.evaluate(()=>{sim.n=101;sim.items[0].live.revision=sim.items[0].run+'-2'})
 await p.waitForFunction(()=>document.querySelectorAll('.line').length===101)
 await p.waitForTimeout(240)
 log('return-via-'+pathKey,{initial:topState,readEarlier:upState,returnToEnd:endState,afterNewLine:await snap(p)})
 await p.close()
}
p=await start(1280,800,3,'wrap')
await p.locator('.lined').focus()
await key(p,'Home')
await p.waitForTimeout(400)
const pinned=await snap(p)
await p.evaluate(()=>{sim.n=101;sim.items[0].live.revision=sim.items[0].run+'-2'})
await p.waitForFunction(()=>document.querySelectorAll('.line').length===101)
await settle(p)
const afterAppend=await snap(p)
await p.locator('[role=switch]').click()
await settle(p)
log('pinned-and-follow',{pinned,afterAppend,afterSwitch:await snap(p)})
await p.close()
p=await start(1280,800,3,'wrap')
await p.evaluate(()=>{sim.words=23;sim.items[0].live.revision=sim.items[0].run+'-2'})
await p.waitForTimeout(510)
await jump(20)
const beforeFold=await snap(p)
await key(p,'Control+b');await settle(p);const afterFold=await snap(p)
await key(p,'Control+b');await settle(p)
log("wrapped-shift",{beforeFold,afterFold,reopened:await snap(p)})
await p.close()

log('page-errors',{problems})
}finally{await br.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
