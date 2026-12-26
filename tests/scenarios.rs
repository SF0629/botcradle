use super::*;
use std::{
    env, fs, io::Write, os::windows::fs::OpenOptionsExt, path::Path, thread, time::Duration,
};
fn wait(mut f: impl FnMut() -> bool) {
    let start = Instant::now();
    while !f() {
        assert!(start.elapsed().as_secs() < 12, "timeout");
        thread::sleep(Duration::from_millis(20))
    }
}
fn cmd(app: &mut Core, op: &str, bot: &str, run: &str) -> Result<String> {
    app.handle(Request {
        op: op.into(),
        bot: bot.into(),
        run: run.into(),
        ..Default::default()
    })
}
fn save(app: &mut Core, bot: &str, c: Config) -> Result<String> {
    app.handle(Request {
        op: "save".into(),
        bot: bot.into(),
        config: Some(c),
        ..Default::default()
    })
}
fn finish(app: &mut Core, k: &str) {
    wait(|| {
        app.tick();
        !app.runs[k].owned()
    });
    assert!(app.runs[k].child.is_none() && !app.dirty);
}
fn proof(dir: &Path, case: &str, data: Value) {
    let mut log = fs::OpenOptions::new()
        .append(true)
        .create(true)
        .open(dir.join("results.jsonl"))
        .unwrap();
    writeln!(log, "{}", json!({"test":case,"at":now(),"data":data})).unwrap()
}
fn result(app: &Core, k: &str) -> Outcome {
    app.store
        .bots
        .iter()
        .find(|b| b.id == k)
        .unwrap()
        .last
        .clone()
        .unwrap()
}
fn wait_marker(folder: &Path) -> Value {
    let mut item = None;
    wait(|| {
        item = fs::read(folder.join("observed.json"))
            .ok()
            .and_then(|b| serde_json::from_slice::<Value>(&b).ok());
        item.is_some()
    });
    item.unwrap()
}
fn owned(app: &Core, k: &str) -> u32 {
    native::active(&app.runs[k].child.as_ref().unwrap().job).unwrap()
}

#[test]
#[ignore = "run scripts/test.ps1 with the temporary Windows samples"]
fn windows_acceptance() {
    let root = PathBuf::from(env::var_os("DBM_SCENARIO_ROOT").unwrap());
    let folder = root.join("한글 공백");
    let shelf = root.join("profile/settings.json");
    assert!(!shelf.exists() && !root.join("results.jsonl").exists());
    let mut app = Core::new(shelf.clone());
    let source_files = [
        "bot.py",
        "index.js",
        "package.json",
        ".env",
        ".venv/pyvenv.cfg",
        ".venv/Scripts/python.exe",
        "sample.exe",
    ];
    let originals = || source_files.map(|p| fs::read(folder.join(p)).unwrap());
    let before = originals();
    let scan = crate::project::scan(folder.to_str().unwrap().into()).unwrap();
    let mut ids = Vec::new();
    let mut configs = Vec::new();
    let edge = vec![
        "안녕 공백".to_owned(),
        String::new(),
        "word\"side".into(),
        "끝\\".into(),
    ];
    for method in ["python", "node", "npm", "exe"] {
        let mut c = if method == "exe" {
            Config {
                name: "sample".into(),
                method: method.into(),
                exe: folder.join("sample.exe").to_str().unwrap().into(),
                folder: scan.folder.clone(),
                ..Default::default()
            }
        } else {
            let item = scan
                .candidates
                .iter()
                .find(|a| {
                    a.config.method == method && (method != "npm" || a.config.script == "start")
                })
                .unwrap();
            item.config.clone()
        };
        c.name = format!("Echo {method}");
        if method == "python" {
            assert!(c.exe.ends_with(".venv\\Scripts\\python.exe"));
            c.mask = scan.env.clone();
        }
        c.args.extend(edge.clone());
        let key = save(&mut app, "", c.clone()).unwrap();
        assert_eq!(
            save(&mut app, "", c.clone()).unwrap_err().field,
            "duplicate"
        );
        configs.push(c);
        ids.push(key)
    }
    assert!(
        !folder.join("observed.json").exists()
            && !folder.join("argv").exists()
            && app.runs.is_empty()
    );
    proof(
        &root,
        "registration: static",
        json!({"ids":ids,"methods":["python","node","npm","exe"],"candidates":scan.candidates.len(),"starts":app.runs.len(),"markers":0,"duplicates_rejected":4}),
    );
    drop(app);
    app = Core::new(shelf.clone());
    assert_eq!(app.store.bots.len(), 4);
    assert!(app.runs.is_empty() && app.targets().is_empty());
    for (i, k) in ids.iter().enumerate() {
        let c = &configs[i];
        assert_eq!(&app.store.bots[i].config, c);
        let _ = fs::remove_file(folder.join("observed.json"));
        cmd(&mut app, "start", k, "").unwrap();
        let rid = app.runs[k].id.clone();
        let pid = app.runs[k].pid;
        assert!(cmd(&mut app, "start", k, "").is_err() && cmd(&mut app, "start", k, &rid).is_err());
        assert!(cmd(&mut app, "remove", k, &rid).is_err());
        assert_eq!(app.targets(), vec![rid.clone()]);
        let args = if i == 3 {
            wait(|| folder.join("argv").is_file() && folder.join("cwd").is_file());
            assert_eq!(
                fs::canonicalize(fs::read_to_string(folder.join("cwd")).unwrap()).unwrap(),
                fs::canonicalize(&folder).unwrap()
            );
            json!(
                fs::read_to_string(folder.join("argv"))
                    .unwrap()
                    .split('\u{1f}')
                    .collect::<Vec<_>>()
            )
        } else {
            let marker = wait_marker(&folder);
            assert_eq!(
                fs::canonicalize(marker["cwd"].as_str().unwrap()).unwrap(),
                fs::canonicalize(&folder).unwrap()
            );
            if i == 0 {
                assert!(marker["exe"].as_str().unwrap().contains(".venv"))
            }
            marker["args"].clone()
        };
        assert_eq!(args, json!(edge), "method {}", c.method);
        let count = owned(&app, k);
        assert!(count > 0);
        if i == 0 {
            wait(|| {
                let view = app.view(k, "").to_string();
                assert!(!view.contains("split-SYN"));
                view.contains("stderr opened") && view.contains("********")
            });
            let live = app.view(k, "");
            proof(
                &root,
                "mask",
                json!({"run":rid,"lines":live["items"][0]["lines"].as_array().unwrap().iter().filter(|line|line["side"]!=2).collect::<Vec<_>>(),"source_unchanged":fs::read(folder.join(".env")).unwrap()==before[3]}),
            )
        }
        cmd(&mut app, "stop", k, &rid).unwrap();
        wait(|| {
            app.tick();
            !app.runs[k].owned() || app.runs[k].phase == Confirm
        });
        if app.runs[k].owned() {
            cmd(&mut app, "force", k, &rid).unwrap();
        }
        finish(&mut app, k);
        let end = result(&app, k);
        assert_eq!(end.id, rid);
        assert_eq!(end.number, 1);
        proof(
            &root,
            "registration: launch",
            json!({"method":c.method,"bot":k,"run":rid,"pid":pid,"argv":args,"cwd_matches":true,"active":count,"duplicate_start_rejected":true,"remove_rejected":true,"outcome":end,"remaining":app.targets()}),
        );
    }
    cmd(&mut app, "exit", "", "").unwrap();
    drop(app);
    app = Core::new(shelf.clone());
    assert_eq!(app.store.bots.len(), 4);
    assert!(app.runs.is_empty());
    let key = &ids[1];
    let old = result(&app, key);
    let _ = fs::remove_file(folder.join("observed.json"));
    cmd(&mut app, "start", key, &old.id).unwrap();
    let new = app.runs[key].id.clone();
    assert_ne!(old.id, new);
    assert!(cmd(&mut app, "stop", key, &old.id).is_err());
    assert_eq!(app.targets(), vec![new.clone()]);
    let marker = wait_marker(&folder);
    assert_eq!(marker["args"], json!(edge));
    proof(
        &root,
        "restore: reopen",
        json!({"restored":app.store.bots.len(),"last":old,"autostarts":0,"selected":key,"targets":app.targets(),"same_args":true}),
    );
    let mut next = configs[1].clone();
    next.args.truncate(1);
    next.args.push("crash".into());
    save(&mut app, key, next.clone()).unwrap();
    assert_eq!(app.runs[key].config, configs[1]);
    assert_eq!(app.runs[key].id, new);
    let mut bad = next.clone();
    bad.exe = folder.join("missing.exe").display().to_string();
    assert_eq!(save(&mut app, key, bad).unwrap_err().field, "exe");
    let prior = fs::read(&shelf).unwrap();
    let lock = fs::OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(&shelf)
        .unwrap();
    let mut other = next.clone();
    other.name = "must not persist".into();
    assert!(save(&mut app, key, other).is_err());
    drop(lock);
    assert!(fs::read(&shelf).unwrap() == prior && app.store.bots[1].config == next);
    cmd(&mut app, "stop", key, &new).unwrap();
    finish(&mut app, key);
    cmd(&mut app, "start", key, &new).unwrap();
    finish(&mut app, key);
    let crash = result(&app, key);
    assert_eq!(crash.code, 17);
    assert_eq!(app.runs[key].phase, Crashed);
    assert_eq!(app.runs[key].config, next);
    let mut broken = next.clone();
    broken.exe = folder.join("broken.exe").display().to_string();
    save(&mut app, key, broken).unwrap();
    let log = app.view(key, "")["items"][1]["lines"].clone();
    assert!(cmd(&mut app, "start", key, &crash.id).is_err());
    assert_eq!(app.view(key, "")["items"][1]["phase"], "failed");
    assert_eq!(app.view(key, "")["items"][1]["lines"], log);
    let py = &ids[0];
    let pyid = result(&app, py).id;
    let p = folder.join(".env");
    fs::rename(&p, folder.join("mask-disabled")).unwrap();
    let fail = cmd(&mut app, "start", py, &pyid).unwrap_err();
    fs::rename(folder.join("mask-disabled"), &p).unwrap();
    assert_eq!(fail.field, "mask");
    assert!(app.targets().is_empty());
    proof(
        &root,
        "preservation: immutable",
        json!({"bot":key,"unchanged_run":new,"active_argv":edge,"next_argv":["crash"],"invalid_rejected":true,"locked_replace_rejected":true,"prior_file_equal":true,"next_result":crash,"invalid_image":"failed","old_log_kept":true,"missing_mask_rejected":true}),
    );
    let npm_key = &ids[2];
    let manifest = folder.join("package.json");
    let original = fs::read(&manifest).unwrap();
    let mut changed: Value = serde_json::from_slice(&original).unwrap();
    changed["scripts"]["prestart"] = json!("node index.js hold");
    fs::write(&manifest, serde_json::to_vec(&changed).unwrap()).unwrap();
    let prev = result(&app, npm_key);
    let reject = cmd(&mut app, "start", npm_key, &prev.id);
    fs::write(&manifest, original).unwrap();
    assert_eq!(reject.unwrap_err().field, "script");
    assert!(app.targets().is_empty());
    proof(
        &root,
        "npm review",
        json!({"changed_prestart_refused":true,"started":0,"restored":true}),
    );
    let tree = &ids[3];
    let old = result(&app, tree).id;
    let mut config = configs[3].clone();
    config.args = vec!["parent".into()];
    save(&mut app, tree, config).unwrap();
    cmd(&mut app, "start", tree, &old).unwrap();
    let run = app.runs[tree].id.clone();
    wait(|| {
        app.runs[tree].child.as_ref().unwrap().signaled(0).unwrap()
            && folder.join("child.pid").is_file()
    });
    app.tick();
    assert!(owned(&app, tree) > 0);
    let pid: u32 = fs::read_to_string(folder.join("child.pid"))
        .unwrap()
        .parse()
        .unwrap();
    use windows_sys::Win32::{Foundation::*, System::Threading::*};
    // Pin the newly created sample child before any stop, for independent exit confirmation.
    let pin = unsafe {
        OpenProcess(
            PROCESS_SYNCHRONIZE | PROCESS_QUERY_LIMITED_INFORMATION,
            0,
            pid,
        )
    };
    assert!(!pin.is_null());
    assert_eq!(unsafe { WaitForSingleObject(pin, 0) }, WAIT_TIMEOUT);
    assert!(cmd(&mut app, "exit", "", "").is_err());
    assert!(cmd(&mut app, "exit_unsaved", "", "").is_err());
    assert!(
        app.handle(Request {
            op: "shutdown".into(),
            targets: vec![old.clone()],
            ..Default::default()
        })
        .is_err()
    );
    app.handle(Request {
        op: "shutdown".into(),
        targets: vec![run.clone()],
        ..Default::default()
    })
    .unwrap();
    wait(|| {
        app.tick();
        app.runs[tree].phase == Confirm
    });
    assert!(cmd(&mut app, "force", tree, &old).is_err());
    cmd(&mut app, "cancel", tree, &run).unwrap();
    assert!(!app.closing && owned(&app, tree) > 0);
    // Only this test binary can insert the uncertainty state.
    app.runs
        .get_mut(tree)
        .unwrap()
        .block("injected verification uncertainty");
    assert!(
        cmd(&mut app, "remove", tree, &run).is_err() && cmd(&mut app, "start", tree, &run).is_err()
    );
    cmd(&mut app, "retry", tree, &run).unwrap();
    assert_eq!(app.runs[tree].phase, Running);
    cmd(&mut app, "stop", tree, &run).unwrap();
    cmd(&mut app, "force", tree, &run).unwrap();
    finish(&mut app, tree);
    assert_eq!(unsafe { WaitForSingleObject(pin, 0) }, WAIT_OBJECT_0);
    unsafe {
        CloseHandle(pin);
    }
    let end = result(&app, tree);
    assert!(end.forced);
    proof(
        &root,
        "lifecycle: group",
        json!({"bot":tree,"run":run,"parent_pid":app.runs[tree].pid,"parent_exited_first":true,"child_pid":pid,"close_guard":true,"stale_approval_rejected":true,"cancel_child_alive":true,"injected_uncertainty_blocks_both":true,"child_signaled":true,"outcome":end,"remaining":app.targets()}),
    );
    cmd(&mut app, "remove", tree, &run).unwrap();
    assert_eq!(app.store.bots.len(), 3);
    assert!(before == originals());
    let stored = fs::read_to_string(&shelf).unwrap();
    assert!(
        !stored.contains("split-SYN")
            && !stored.contains("실행 파일 시작")
            && !stored.contains("stdout")
    );
    let mut missing: Value = serde_json::from_str(&stored).unwrap();
    missing["items"][0]["config"]
        .as_object_mut()
        .unwrap()
        .remove("mask");
    fs::write(&shelf, serde_json::to_vec(&missing).unwrap()).unwrap();
    let incomplete = Core::new(shelf.clone());
    assert!(incomplete.store.error.is_some());
    fs::write(&shelf, b"{broken").unwrap();
    let mut bad = Core::new(shelf.clone());
    assert!(bad.store.error.is_some() && save(&mut bad, "", configs[1].clone()).is_err());
    assert_eq!(fs::read(&shelf).unwrap(), b"{broken");
    proof(
        &root,
        "lifecycle: remove",
        json!({"bot":tree,"remaining_entries":3,"unchanged_files":source_files,"malformed_file_preserved":true,"missing_field_detected":true,"no_raw_output":true}),
    );
}
include!("recovery.rs");
