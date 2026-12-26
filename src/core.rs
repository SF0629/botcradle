use crate::{
    native,
    output::{self, Feed, now},
    project::{Config, Issue, Result, id, invalid, issue},
    store::{Bot, Outcome, Store},
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    os::windows::io::OwnedHandle,
    path::PathBuf,
    sync::Arc,
    thread,
    time::{Duration, Instant},
};

const GRACE: Duration = Duration::from_secs(3);
const CHECK: Duration = Duration::from_secs(5);
#[derive(PartialEq, Debug, Copy, Clone, Serialize)]
#[serde(rename_all = "lowercase")]
enum Phase {
    Running,
    Stopping,
    Confirm,
    Checking,
    Unverified,
    Stopped,
    Crashed,
}
use Phase::*;

struct Session {
    id: String,
    number: u64,
    at: u64,
    started: Instant,
    pid: u32,
    config: Config,
    child: Option<native::Child>,
    input: Option<OwnedHandle>,
    feed: Feed,
    phase: Phase,
    deadline: Option<Instant>,
    forced: bool,
    reason: &'static str,
    rollback: bool,
}
impl Session {
    fn owned(&self) -> bool {
        self.child.is_some()
    }
    fn note(&self, text: &str) {
        self.feed.lock().unwrap().note(text)
    }
    fn block(&mut self, why: &'static str) {
        self.phase = Unverified;
        self.reason = why;
        self.deadline = None;
    }
    fn stop(&mut self) {
        if self.phase != Running {
            return;
        }
        self.note("일반 중지 요청 · 표준 입력 닫기");
        self.phase = Stopping;
        if self.input.take().is_none() {
            self.phase = Confirm;
            self.reason = "이미 일반 중지를 요청한 실행입니다.";
        } else {
            self.deadline = Some(Instant::now() + GRACE)
        }
    }
    fn confirm(&mut self, yes: bool) -> Result<()> {
        if self.phase != Confirm {
            return Err(stale());
        }
        self.deadline = None;
        if !yes {
            self.phase = Running;
            self.reason = "";
            self.note("강제 종료 취소");
            return Ok(());
        }
        let child = self.child.as_ref().ok_or_else(stale)?;
        if native::terminate(&child.job, 1).is_err() {
            self.block("그룹 종료를 확인하지 못했습니다.");
            return Err(invalid(self.reason));
        }
        self.forced = true;
        self.phase = Stopping;
        self.reason = "";
        self.deadline = Some(Instant::now() + CHECK);
        self.note("사용자 승인 후 강제 종료 요청");
        Ok(())
    }
    fn tick(&mut self, explicit: bool) -> Option<Outcome> {
        if self.phase == Unverified && !explicit {
            return None;
        }
        let child = self.child.as_ref()?;
        if self.rollback {
            if child.abort_start() {
                self.child = None;
                self.phase = Stopped;
                self.reason = "";
            }
            return None;
        }
        let result = child.empty_code();
        let code = match result {
            Err(_) => {
                self.block("프로세스 그룹 상태를 조회하지 못했습니다.");
                return None;
            }
            Ok(None) => {
                if explicit {
                    self.reason = "";
                    if self.forced {
                        self.phase = Stopping;
                        self.deadline = Some(Instant::now() + CHECK)
                    } else {
                        self.phase = Running;
                    }
                } else if self.deadline.is_some_and(|d| d <= Instant::now()) {
                    self.deadline = None;
                    if self.forced {
                        self.block("그룹 종료 확인 시간이 지났습니다.")
                    } else if self.phase == Stopping {
                        self.reason = "일반 중지 요청 후 3초 안에 종료되지 않았습니다.";
                        self.phase = Confirm
                    }
                }
                return None;
            }
            Ok(Some(code)) => code,
        };
        let readers = self.feed.lock().unwrap().done;
        if readers.contains(&None) {
            if self.phase != Checking {
                self.phase = Checking;
                self.deadline = Some(Instant::now() + CHECK);
            }
            if self.deadline.is_some_and(|d| d <= Instant::now()) {
                self.block("출력 읽기가 끝나지 않았습니다.")
            }
            return None;
        }
        if readers.contains(&Some(false)) && !explicit {
            self.block("일부 로그가 손실됐습니다. 종료 상태를 다시 확인하세요.");
            return None;
        }
        // The single release gate: leader is signalled, both readers finished, Job is empty.
        if !matches!(native::active(&child.job), Ok(0)) {
            self.block("종료 여부를 다시 확인하세요.");
            return None;
        }
        self.child = None;
        self.input = None;
        self.deadline = None;
        self.reason = "";
        self.phase = if code != 0 && !self.forced {
            Crashed
        } else {
            Stopped
        };
        self.note(&format!(
            "{} · 종료 코드 {code}",
            if self.forced {
                "강제 종료 확인"
            } else {
                "그룹 종료 확인"
            }
        ));
        Some(Outcome {
            id: self.id.clone(),
            number: self.number,
            start: self.at,
            end: now(),
            code,
            forced: self.forced,
            incomplete: readers != [Some(true); 2],
        })
    }
}

pub struct Core {
    pub store: Store,
    runs: HashMap<String, Session>,
    failed: HashMap<String, Issue>,
    pub closing: bool,
    pub exiting: bool,
    pub dirty: bool,
}
fn stale() -> Issue {
    invalid("실행 대상이 바뀌었습니다. 현재 상태를 확인하고 다시 시도하세요.")
}
#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
pub struct Request {
    pub op: String,
    pub bot: String,
    pub run: String,
    pub config: Option<Config>,
    pub targets: Vec<String>,
}
impl Core {
    pub fn new(path: PathBuf) -> Self {
        Self {
            store: Store::open(path),
            runs: HashMap::new(),
            failed: HashMap::new(),
            closing: false,
            exiting: false,
            dirty: false,
        }
    }
    pub fn folder(&self, bot: &str, current: bool) -> Result<String> {
        if current
            && let Some(s) = self.runs.get(bot)
            && s.owned()
        {
            return Ok(s.config.folder.clone());
        }
        self.store
            .bots
            .iter()
            .find(|b| b.id == bot)
            .map(|b| b.config.folder.clone())
            .ok_or_else(stale)
    }
    pub fn targets(&self) -> Vec<String> {
        self.store
            .bots
            .iter()
            .filter_map(|b| {
                self.runs
                    .get(&b.id)
                    .filter(|s| s.owned())
                    .map(|s| s.id.clone())
            })
            .collect()
    }
    pub fn tick(&mut self) {
        let mut changed = false;
        for bot in &mut self.store.bots {
            if let Some(s) = self.runs.get_mut(&bot.id)
                && let Some(end) = s.tick(false)
            {
                bot.last = Some(end);
                changed = true;
            }
        }
        if changed {
            self.flush()
        }
    }
    fn flush(&mut self) {
        self.dirty = self.store.commit(self.store.bots.clone()).is_err();
        if self.dirty {
            self.closing = false
        }
    }
    fn commit(&mut self, items: Vec<Bot>) -> Result<()> {
        self.store.commit(items)?;
        self.dirty = false;
        Ok(())
    }
    fn save(&mut self, bot: String, mut c: Config) -> Result<String> {
        c.name = c.name.trim().to_string();
        c.check()?;
        let mut items = self.store.bots.clone();
        if let Some(same) = items.iter().find(|b| b.id != bot && b.config.same(&c)) {
            return Err(issue(
                "duplicate",
                format!(
                    "같은 실행 설정이 ‘{}’에 등록되어 있습니다.",
                    same.config.name
                ),
            ));
        }
        let key = if bot.is_empty() {
            let key = id();
            items.push(Bot {
                id: key.clone(),
                config: c,
                last: None,
            });
            key
        } else {
            items
                .iter_mut()
                .find(|b| b.id == bot)
                .ok_or_else(stale)?
                .config = c;
            bot
        };
        self.commit(items)?;
        self.failed.remove(&key);
        Ok(key)
    }
    fn start(&mut self, b: &Bot) -> Result<()> {
        let c = &b.config;
        let secrets = c.check()?;
        let mut active = Session {
            id: id(),
            number: b.last.as_ref().map_or(1, |r| r.number.saturating_add(1)),
            at: now(),
            started: Instant::now(),
            pid: 0,
            config: c.clone(),
            child: None,
            input: None,
            feed: Feed::default(),
            phase: Running,
            deadline: None,
            forced: false,
            reason: "",
            rollback: false,
        };
        let prepared = native::create(&c.command()).map_err(|e| {
            issue(
                "exe",
                format!(
                    "시작 실패 · Windows 오류 {}. 실행 파일과 작업 폴더를 확인하세요.",
                    e.raw_os_error().unwrap_or(0)
                ),
            )
        })?;
        active.pid = prepared.child.pid;
        let abort = |app: &mut Self, mut s: Session, child: native::Child| {
            if !child.abort_start() {
                s.rollback = true;
                s.block("시작 취소 후 그룹 종료를 확인해야 합니다.");
                s.child = Some(child);
                app.runs.insert(b.id.clone(), s);
            }
            Err(invalid(
                "시작 전 그룹 확인에 실패했습니다. 관리되지 않는 실행을 차단했습니다.",
            ))
        };
        if !prepared.member {
            return abort(self, active, prepared.child);
        }
        active.note(&secrets.sanitize(&format!("{} > {}", c.folder, display_command(c))));
        // Readers are bound to this run's own buffer before the suspended leader can execute.
        let native::Prepared {
            child,
            thread,
            out,
            err,
            input,
            ..
        } = prepared;
        for (side, pipe) in [out, err].into_iter().enumerate() {
            let feed = Arc::clone(&active.feed);
            let masks = Arc::clone(&secrets);
            if thread::Builder::new()
                .spawn(move || output::drain(pipe, side, feed, masks))
                .is_err()
            {
                return abort(self, active, child);
            }
        }
        if !matches!(native::resume(&thread), Ok(1)) {
            return abort(self, active, child);
        }
        active.at = now();
        active.started = Instant::now();
        active.child = Some(child);
        active.input = Some(input);
        self.runs.insert(b.id.clone(), active);
        self.failed.remove(&b.id);
        Ok(())
    }
    pub fn handle(&mut self, q: Request) -> Result<String> {
        self.tick();
        if self.exiting {
            return Err(stale());
        }
        if self.closing
            && !matches!(
                q.op.as_str(),
                "force" | "cancel" | "retry" | "stay" | "exit"
            )
        {
            return Err(invalid("앱 종료를 진행하고 있습니다."));
        }
        match q.op.as_str() {
            "save" => return self.save(q.bot, q.config.ok_or_else(stale)?),
            "flush" => {
                self.commit(self.store.bots.clone())?;
                return Ok(String::new());
            }
            "stay" => {
                self.closing = false;
                return Ok(String::new());
            }
            "shutdown" => {
                if q.targets != self.targets() || q.targets.is_empty() {
                    return Err(stale());
                }
                self.closing = true;
                for s in self.runs.values_mut() {
                    s.stop()
                }
                return Ok(String::new());
            }
            "exit" | "exit_unsaved" => {
                if (self.dirty && q.op != "exit_unsaved") || !self.targets().is_empty() {
                    return Err(invalid("남은 실행과 저장 상태를 확인하세요."));
                }
                self.exiting = true;
                return Ok(String::new());
            }
            _ => {}
        }
        let index = self
            .store
            .bots
            .iter()
            .position(|b| b.id == q.bot)
            .ok_or_else(stale)?;
        let b = self.store.bots[index].clone();
        let sess = self.runs.get_mut(&b.id);
        let owned = sess.as_ref().is_some_and(|s| s.owned());
        let key = sess
            .as_ref()
            .map(|s| s.id.as_str())
            .or_else(|| b.last.as_ref().map(|s| s.id.as_str()))
            .unwrap_or("");
        if key != q.run {
            return Err(stale());
        }
        match q.op.as_str() {
            "remove" | "start" if owned => {
                return Err(invalid("실행 그룹이 끝난 뒤 다시 시도하세요."));
            }
            "remove" => {
                let mut items = self.store.bots.clone();
                items.remove(index);
                self.commit(items)?;
                self.runs.remove(&b.id);
                self.failed.remove(&b.id);
            }
            "start" => {
                if let Err(e) = self.start(&b) {
                    self.failed
                        .insert(b.id.clone(), issue(e.field, e.message.clone()));
                    return Err(e);
                }
            }
            "stop" if owned => {
                let s = sess.unwrap();
                if s.phase != Running {
                    return Err(stale());
                }
                s.stop()
            }
            "force" | "cancel" if owned => {
                sess.unwrap().confirm(q.op == "force")?;
                if q.op == "cancel" {
                    self.closing = false
                }
            }
            "retry" if owned => {
                let s = sess.unwrap();
                if s.phase != Unverified {
                    return Err(stale());
                }
                if let Some(end) = s.tick(true) {
                    self.store.bots[index].last = Some(end);
                    self.flush()
                } else if self.closing && s.owned() && s.phase == Running && !s.forced {
                    // A live group needs a fresh explicit stop. Do not leave it behind a closed gate.
                    self.closing = false;
                    s.note("종료 취소 · 그룹이 실행 중입니다. 필요하면 다시 중지하세요.");
                    return Ok("shutdown_cancelled".into());
                }
            }
            _ => return Err(stale()),
        }
        Ok(b.id)
    }
    pub fn view(&self, selected: &str, revision: &str) -> Value {
        let items=self.store.bots.iter().map(|b|{
      let s=self.runs.get(&b.id);
      let owned=s.is_some_and(Session::owned);
      let failed=self.failed.get(&b.id);
      let phase=if !owned&&failed.is_some(){json!("failed")}
         else if let Some(s)=s{json!(s.phase)}
         else if b.last.as_ref().is_some_and(|o|!o.forced&&o.code!=0){json!("crashed")}else{json!("stopped")};
      let mut result=json!({"id":b.id,"config":b.config,"last":b.last,"phase":phase,"error":failed,"owned":owned,
         "run":b.last.as_ref().map(|r|r.id.as_str()).unwrap_or("")});
      if let Some(s)=s{
         let log=s.feed.lock().unwrap();
         let token=format!("{}-{}",s.id,log.revision);
         result["run"]=json!(s.id);
         result["live"]=json!({"config":s.config,"number":s.number,"pid":s.pid,"at":s.at,"reason":s.reason,
           "elapsed":s.started.elapsed().as_secs(),"revision":token,"errors":log.done.map(|e|e==Some(false)),"dropped":log.dropped});
         if b.id==selected&&revision!=token{result["lines"]=json!(log.rows())}
      }
      result
    }).collect::<Vec<_>>();
        json!({"items":items,"closing":self.closing,"dirty":self.dirty,"readError":self.store.error})
    }
}
fn display_command(c: &Config) -> String {
    let mut parts = vec![
        std::path::Path::new(&c.exe)
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned(),
    ];
    parts.extend(c.argv());
    parts
        .iter()
        .map(|s| {
            if s.contains([' ', '"', '\t']) || s.is_empty() {
                format!("{s:?}")
            } else {
                s.clone()
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}
#[cfg(test)]
#[path = "../tests/scenarios.rs"]
mod scenarios;
