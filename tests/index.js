const fs=require('node:fs')
const args=process.argv.slice(2)
fs.writeFileSync('observed.json',JSON.stringify({args,cwd:process.cwd(),pid:process.pid,exe:process.execPath}))
console.log('프로젝트 설정을 읽었습니다.')
console.log('명령 처리기를 등록했습니다.')
console.log('READY 로컬 작업을 시작했습니다.')
console.error('표준 오류 스트림 테스트')
if(args.includes('crash'))process.exit(17)
let n=0
const timer=setInterval(()=>console.log('작업 신호 '+(++n)),2000)
process.stdin.on('end',()=>{
 if(!args.includes('hold')){
  clearInterval(timer)
  console.log('일반 중지를 확인했습니다.')
 }
})
process.stdin.resume()
