/* Independent interaction assertions, adapted from the local UI fixture.
 * Run against the supplied Vite dist only. No host integrations, sample bots or Windows functions are executed. */
const path=require("node:path"),fs=require("node:fs"),assert=require("node:assert/strict");
const dir=path.resolve(process.argv[2]||"dist"), out=path.resolve(process.argv[3]||"observed");
fs.mkdirSync(out,{recursive:true})
const report=[],problems=[]
function log(test, result) {report.push({test,...result});console.log(test,JSON.stringify(result));fs.writeFileSync(path.join(out,"stationary.json"), JSON.stringify(report,null,2))}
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



const p=await start()
for(const placement of ["second","away","first"]) {
  const results=[]
  for(let i=0;i<5;i++){
    await p.mouse.move(...(placement==="second"?[210,88]:placement==="first"?[210,53]:[522,532]))
    await key(p,"Control+n")
    const selected=()=>p.locator(".dropdown").getAttribute("aria-activedescendant")
    const opening=await selected()
    await settle(p)
    const settled=await selected()
    await key(p,"ArrowDown")
    await settle(p)
    const down=await selected()
    await key(p,"Enter")
    await settle(p)
    const choice=await p.evaluate(()=>sim.calls.splice(0).at(-1)?.[1]?.kind)
    results.push({opening,settled,down,choice})
  }
  log("stationary-"+placement,{results})
}
await p.close()
}finally{await br.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
