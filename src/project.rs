use crate::output::Secrets;
use serde::{Deserialize, Serialize};
use std::{
    env, fs,
    hash::{DefaultHasher, Hash, Hasher},
    io::Read,
    path::{Path, PathBuf},
    process::Command,
    sync::Arc,
};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(deny_unknown_fields)]
pub struct Config {
    pub name: String,
    pub folder: String,
    pub exe: String,
    pub args: Vec<String>,
    pub method: String,
    pub mask: String,
    pub npm: String,
    pub script: String,
    pub review: String,
}
#[derive(Serialize, Debug)]
pub struct Issue {
    pub field: &'static str,
    pub message: String,
}
pub type Result<T> = std::result::Result<T, Issue>;
pub fn issue(field: &'static str, msg: impl Into<String>) -> Issue {
    Issue {
        field,
        message: msg.into(),
    }
}
pub fn invalid(msg: impl Into<String>) -> Issue {
    issue("general", msg)
}
pub fn id() -> String {
    uuid::Uuid::new_v4().to_string()
}

fn path(p: &Path) -> String {
    p.to_string_lossy().into_owned()
}
fn locate(name: &str) -> String {
    env::split_paths(&env::var_os("PATH").unwrap_or_default())
        .filter(|p| p.is_absolute() && !path(p).to_lowercase().contains("\\microsoft\\windowsapps"))
        .map(|p| p.join(name))
        .find(|p| p.is_file())
        .map_or_else(String::new, |p| path(&p))
}
fn local_file(p: &Path) -> bool {
    p.symlink_metadata()
        .is_ok_and(|m| m.is_file() && !m.is_symlink())
}
fn read_manifest(folder: &Path) -> Result<serde_json::Value> {
    let bad = || issue("script", "package.json에서 스크립트를 확인하지 못했습니다.");
    let p = folder.join("package.json");
    if !local_file(&p) {
        return Err(bad());
    }
    let mut b = vec![];
    fs::File::open(p)
        .and_then(|f| f.take(2097153).read_to_end(&mut b))
        .map_err(|_| bad())?;
    if b.len() > 2097152 {
        return Err(bad());
    }
    serde_json::from_slice(b.strip_prefix(b"\xef\xbb\xbf").unwrap_or(&b)).map_err(|_| bad())
}
#[derive(Serialize, Clone)]
pub struct Script {
    pub body: String,
    pub review: String,
}
fn script_info(data: &serde_json::Value, name: &str, s: &Secrets) -> Result<Script> {
    let scripts = &data["scripts"];
    if !scripts[name].is_string() {
        return Err(issue(
            "script",
            "선택한 스크립트가 없습니다. 실행 방법을 다시 선택하세요.",
        ));
    }
    let mut lines = Vec::new();
    let mut hash = DefaultHasher::new();
    for key in [format!("pre{name}"), name.to_owned(), format!("post{name}")] {
        if let Some(value) = scripts[&key].as_str() {
            (key.as_str(), value).hash(&mut hash);
            lines.push(format!("{} → {}", key, s.sanitize(value)));
        }
    }
    Ok(Script {
        body: lines.join("\n"),
        review: format!("{:016x}", hash.finish()),
    })
}
pub fn preview(c: &Config) -> Result<Script> {
    let s = Secrets::read(&c.mask).map_err(|m| issue("mask", m))?;
    script_info(&read_manifest(Path::new(&c.folder))?, &c.script, &s)
}
#[derive(Serialize)]
pub struct Candidate {
    pub config: Config,
    pub body: String,
}
#[derive(Serialize)]
pub struct Scan {
    pub name: String,
    pub folder: String,
    pub candidates: Vec<Candidate>,
    pub env: String,
    pub note: String,
}
pub fn scan(folder: String) -> Result<Scan> {
    let dir = Path::new(&folder);
    if !dir.is_absolute() || !dir.is_dir() {
        return Err(issue("folder", "접근 가능한 프로젝트 폴더를 선택하세요."));
    }
    let name = dir
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    let base = Config {
        name: name.clone(),
        folder: folder.clone(),
        ..Default::default()
    };
    let mut found = vec![];
    let mut entries = vec![];
    let mut note = String::new();
    for (n, it) in fs::read_dir(dir)
        .map_err(|_| issue("folder", "폴더를 읽을 수 없습니다."))?
        .enumerate()
    {
        if n >= 4096 {
            note = "파일이 많아 일부만 확인했습니다. 직접 지정할 수도 있습니다.".into();
            break;
        }
        let Ok(it) = it else { continue };
        if !it.file_type().is_ok_and(|t| t.is_file()) {
            continue;
        }
        let p = it.path();
        if let Some(file) = p.file_name().and_then(|s| s.to_str())
            && matches!(
                p.extension()
                    .and_then(|s| s.to_str())
                    .map(str::to_ascii_lowercase)
                    .as_deref(),
                Some("py" | "js" | "mjs" | "cjs")
            )
        {
            entries.push(file.to_owned());
        }
    }
    let manifest = read_manifest(dir).ok();
    let main = manifest.as_ref().and_then(|d| d["main"].as_str());
    if let Some(v) = main
        && !entries.iter().any(|x| x == v)
        && Path::new(v).is_relative()
        && !v.contains("..")
        && v.ends_with(".js")
        && local_file(&dir.join(v))
    {
        entries.push(v.into())
    }
    entries.sort_by_key(|s| {
        (
            Some(s.as_str()) != main,
            !matches!(
                s.as_str(),
                "bot.py" | "main.py" | "app.py" | "index.js" | "index.mjs" | "bot.js" | "index.cjs"
            ),
            s.clone(),
        )
    });
    let mut pythons = Vec::new();
    for name in [".venv", "venv", "env", ".env", ""] {
        let root = dir.join(name);
        let p = root.join("Scripts").join("python.exe");
        if p.is_file() && root.join("pyvenv.cfg").is_file() {
            pythons.push(path(&p))
        }
    }
    if pythons.is_empty() {
        pythons.push(locate("python.exe"))
    }
    let node = locate("node.exe");
    let npm = Path::new(&node)
        .parent()
        .map(|p| {
            p.join("node_modules")
                .join("npm")
                .join("bin")
                .join("npm-cli.js")
        })
        .filter(|p| p.is_file())
        .map_or_else(String::new, |p| path(&p));
    if entries.len() > 100 {
        note = "시작 파일 후보를 100개까지 표시합니다.".into()
    }
    for file in entries.into_iter().take(100) {
        if file.to_ascii_lowercase().ends_with(".py") {
            for exe in &pythons {
                found.push(Candidate {
                    config: Config {
                        method: "python".into(),
                        exe: exe.clone(),
                        args: vec!["-u".into(), file.clone()],
                        ..base.clone()
                    },
                    body: String::new(),
                });
            }
        } else {
            found.push(Candidate {
                config: Config {
                    method: "node".into(),
                    exe: node.clone(),
                    args: vec![file],
                    ..base.clone()
                },
                body: String::new(),
            });
        }
    }
    if let Some(data) = manifest {
        if let Some(obj) = data["scripts"].as_object() {
            let mut keys: Vec<_> = obj.keys().collect();
            keys.sort_by_key(|k| (k.as_str() != "start", k.as_str() != "dev"));
            for key in keys.into_iter().take(100) {
                if let Ok(info) = script_info(&data, key, &Secrets::default()) {
                    found.push(Candidate {
                        config: Config {
                            method: "npm".into(),
                            exe: node.clone(),
                            npm: npm.clone(),
                            script: key.clone(),
                            review: info.review,
                            ..base.clone()
                        },
                        body: info.body,
                    })
                }
            }
        }
    } else if dir.join("package.json").exists() {
        note = "package.json을 읽지 못했습니다. 시작 파일이나 실행 파일을 직접 지정하세요.".into()
    }
    let file = dir.join(".env");
    let env = if local_file(&file) {
        path(&file)
    } else {
        String::new()
    };
    Ok(Scan {
        name,
        folder,
        candidates: found,
        env,
        note,
    })
}

impl Config {
    pub fn argv(&self) -> Vec<String> {
        if self.method != "npm" {
            return self.args.clone();
        }
        let mut a = vec![self.npm.clone(), "run".into(), self.script.clone()];
        if !self.args.is_empty() {
            a.push("--".into());
            a.extend(self.args.iter().cloned())
        }
        a
    }
    pub fn same(&self, other: &Self) -> bool {
        fn norm(s: &str) -> String {
            let p = Path::new(s);
            fs::canonicalize(p)
                .unwrap_or_else(|_| p.to_owned())
                .to_string_lossy()
                .to_lowercase()
        }
        if norm(&self.folder) != norm(&other.folder) || norm(&self.exe) != norm(&other.exe) {
            return false;
        }
        let key = |c: &Config| {
            let mut a = c.argv();
            let i = usize::from(c.method == "python" && a.first().is_some_and(|x| x == "-u"));
            if let Some(f) = a.get_mut(i)
                && (c.method != "exe" || f.ends_with(".py") || f.ends_with(".js"))
            {
                let p = PathBuf::from(&c.folder).join(&*f);
                if p.is_file() {
                    *f = norm(&path(&p))
                }
            }
            a
        };
        key(self) == key(other)
    }
    pub fn check(&self) -> Result<Arc<Secrets>> {
        if self.name.trim().is_empty()
            || self.name.chars().count() > 80
            || self.name.chars().any(char::is_control)
        {
            return Err(issue("name", "표시 이름은 1자에서 80자 사이로 입력하세요."));
        }
        if !matches!(self.method.as_str(), "python" | "npm" | "node" | "exe") {
            return Err(invalid("실행 방법을 확인하세요."));
        }
        let folder = Path::new(&self.folder);
        if !folder.is_absolute() || !folder.is_dir() {
            return Err(issue(
                "folder",
                "작업 폴더를 찾을 수 없습니다. 절대 경로를 확인하세요.",
            ));
        }
        let exe = Path::new(&self.exe);
        if !exe.is_absolute() || !exe.is_file() || !self.exe.to_ascii_lowercase().ends_with(".exe")
        {
            return Err(issue("exe", "사용할 .exe 파일의 전체 경로를 지정하세요."));
        }
        if self.args.iter().any(|a| a.contains('\0')) {
            return Err(issue("args", "인수에 사용할 수 없는 문자가 있습니다."));
        }
        let secrets = Secrets::read(&self.mask).map_err(|m| issue("mask", m))?;
        if matches!(self.method.as_str(), "python" | "node") {
            let i = usize::from(
                self.method == "python" && self.args.first().is_some_and(|s| s == "-u"),
            );
            if self
                .args
                .get(i)
                .is_none_or(|p| p.starts_with('-') || !folder.join(p).is_file())
            {
                return Err(issue(
                    "args",
                    "시작 파일을 찾을 수 없습니다. 작업 폴더와 파일 경로를 확인하세요.",
                ));
            }
        }
        if self.method == "npm" {
            let cli = Path::new(&self.npm);
            if !cli.is_absolute()
                || !cli.is_file()
                || !cli
                    .file_name()
                    .is_some_and(|f| f.eq_ignore_ascii_case("npm-cli.js"))
            {
                return Err(issue(
                    "npm",
                    "Node 설치 경로에서 npm-cli.js를 지정하세요. npm.cmd는 사용할 수 없습니다.",
                ));
            }
            if !exe
                .file_name()
                .is_some_and(|f| f.eq_ignore_ascii_case("node.exe"))
            {
                return Err(issue("exe", "npm을 실행할 node.exe를 선택하세요."));
            }
            if self.script.starts_with('-')
                || self.script.is_empty()
                || !self
                    .script
                    .chars()
                    .all(|c| c.is_alphanumeric() || "_.:-".contains(c))
            {
                return Err(issue(
                    "script",
                    "스크립트 이름을 확인하세요. 실행 파일 직접 지정도 가능합니다.",
                ));
            }
            if self
                .args
                .iter()
                .any(|s| s.contains(['\r', '\n', '&', '|', '>', '<', '%', '^', '!']))
            {
                return Err(issue(
                    "args",
                    "npm 추가 인수에 셸 특수 문자를 사용할 수 없습니다. 직접 실행을 선택하세요.",
                ));
            }
            let info = script_info(&read_manifest(folder)?, &self.script, &secrets)?;
            if info.review != self.review {
                return Err(issue(
                    "script",
                    "npm 스크립트가 바뀌었습니다. 내용을 다시 확인한 후 저장하세요.",
                ));
            }
        }
        if self.args.iter().any(|s| secrets.sanitize(s) != *s) {
            return Err(issue(
                "args",
                "마스킹 파일에 있는 값은 인수에 저장할 수 없습니다. 봇에서 직접 읽도록 해 주세요.",
            ));
        }
        Ok(secrets)
    }
    pub fn command(&self) -> Command {
        let mut cmd = Command::new(&self.exe);
        cmd.current_dir(&self.folder).args(self.argv());
        cmd
    }
}
