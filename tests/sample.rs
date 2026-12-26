use std::{env,fs,io::{self,Read},process,thread,time::Duration};
fn main(){
 let args:Vec<_>=env::args().skip(1).collect();
 if args.first().map(String::as_str)==Some("child"){
    fs::write("child.pid",process::id().to_string()).unwrap();
    loop{thread::sleep(Duration::from_secs(1))}
 }
 fs::write("cwd",env::current_dir().unwrap().to_str().unwrap()).unwrap();
 fs::write("argv",args.join("\u{1f}")).unwrap();
 println!("실행 파일 시작");
 if args.first().map(String::as_str)==Some("parent"){
    process::Command::new(env::current_exe().unwrap()).arg("child").spawn().unwrap();
    return
 }
 io::stdin().read_to_end(&mut Vec::new()).unwrap();
 println!("입력 종료");
}
