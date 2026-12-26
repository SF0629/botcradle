// Included under #[cfg(test)] from scenarios.rs. Never linked to the product.
fn row(app: &Core, key: &str) -> Value {
    let s = app.runs.get(key);
    json!({"dirty":app.dirty,"closing":app.closing,"targets":app.targets(),
        "bot":key,"run":s.map(|s|&s.id),"pid":s.map(|s|s.pid),"owned":s.is_some_and(Session::owned),
        "phase":s.map(|s|s.phase),"forced":s.is_some_and(|s|s.forced),"last":app.store.bots[0].last,
        "error":app.failed.contains_key(key)})
}
fn check_request(
    root: &Path,
    app: &mut Core,
    op: &str,
    key: &str,
    run: &str,
    expect: bool,
) -> String {
    let before = row(app, key);
    let response = app.handle(Request {
        op: op.into(),
        bot: key.into(),
        run: run.into(),
        targets: if op == "shutdown" {
            app.targets()
        } else {
            vec![]
        },
        ..Default::default()
    });
    proof(
        root,
        op,
        json!({"before":before,"requested":run,"ok":response.is_ok(),"error":response.as_ref().err(),"after":row(app,key)}),
    );
    assert_eq!(response.is_ok(), expect, "{op}");
    response.unwrap_or_default()
}
fn laboratory(case: &str) -> (PathBuf, PathBuf, Core, String) {
    let base = PathBuf::from(env::var_os("DBM_SCENARIO_ROOT").unwrap());
    let path = base.join(case);
    fs::create_dir(&path).unwrap();
    let shelf = path.join("library.json");
    let mut app = Core::new(shelf.clone());
    let config = Config {
        name: "Recovery".into(),
        method: "exe".into(),
        folder: path.display().to_string(),
        exe: base.join("한글 공백/sample.exe").display().to_string(),
        ..Default::default()
    };
    let key = save(&mut app, "", config).unwrap();
    (path, shelf, app, key)
}
fn open_locked(p: &Path) -> fs::File {
    fs::OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(p)
        .unwrap()
}
fn await_release(app: &mut Core, k: &str) {
    wait(|| {
        app.tick();
        !app.runs[k].owned()
    });
}
fn await_empty(app: &Core, k: &str) {
    let s = &app.runs[k];
    wait(|| {
        s.child.as_ref().unwrap().empty_code().unwrap().is_some()
            && !s.feed.lock().unwrap().done.contains(&None)
    })
}
fn inject_unknown(root: &Path, app: &mut Core, k: &str) {
    app.runs
        .get_mut(k)
        .unwrap()
        .block("injected group query failure");
    proof(root, "fault_injection", row(app, k))
}
#[test]
#[ignore = "run scripts/test.ps1"]
fn prior_dirty_then_shutdown() {
    let (p, shelf, mut app, k) = laboratory("prior");
    let lock = open_locked(&shelf);
    let original = fs::read(&shelf).unwrap();
    check_request(&p, &mut app, "start", &k, "", true);
    let old = app.runs[&k].id.clone();
    check_request(&p, &mut app, "stop", &k, &old, true);
    await_release(&mut app, &k);
    assert!(app.dirty && !app.closing && fs::read(&shelf).unwrap() == original);
    check_request(&p, &mut app, "start", &k, &old, true);
    let id = app.runs[&k].id.clone();
    inject_unknown(&p, &mut app, &k);
    check_request(&p, &mut app, "start", &k, &id, false);
    check_request(&p, &mut app, "remove", &k, &id, false);
    check_request(&p, &mut app, "retry", &k, &old, false);
    check_request(&p, &mut app, "flush", &k, "", false);
    check_request(&p, &mut app, "shutdown", &k, "", true);
    check_request(&p, &mut app, "flush", &k, "", false);
    check_request(&p, &mut app, "stay", &k, "", true);
    check_request(&p, &mut app, "shutdown", &k, "", true);
    assert!(app.closing && app.dirty);
    assert_eq!(
        check_request(&p, &mut app, "retry", &k, &id, true),
        "shutdown_cancelled"
    );
    assert!(app.dirty && !app.closing && app.runs[&k].phase == Running && owned(&app, &k) > 0);
    check_request(&p, &mut app, "exit_unsaved", &k, "", false);
    drop(lock);
    check_request(&p, &mut app, "flush", &k, "", true);
    assert!(!app.dirty);
    check_request(&p, &mut app, "stop", &k, &id, true);
    finish(&mut app, &k);
    check_request(&p, &mut app, "exit", &k, "", true);
    assert_eq!(result(&app, &k).id, id);
}
#[test]
#[ignore = "run scripts/test.ps1"]
fn shutdown_then_error_and_finished() {
    let (p, shelf, mut app, k) = laboratory("during");
    check_request(&p, &mut app, "start", &k, "", true);
    let id = app.runs[&k].id.clone();
    check_request(&p, &mut app, "shutdown", &k, "", true);
    let lock = open_locked(&shelf);
    inject_unknown(&p, &mut app, &k);
    await_empty(&app, &k);
    assert!(app.closing && !app.dirty && app.runs[&k].owned());
    check_request(&p, &mut app, "exit_unsaved", &k, "", false);
    check_request(&p, &mut app, "retry", &k, &id, true);
    assert!(app.dirty && !app.closing && app.targets().is_empty());
    check_request(&p, &mut app, "exit", &k, "", false);
    check_request(&p, &mut app, "flush", &k, "", false);
    let mut abandon = Core::new(shelf.clone());
    abandon.dirty = true;
    check_request(&p, &mut abandon, "exit_unsaved", &k, "", true);
    assert!(abandon.exiting);
    drop(lock);
    check_request(&p, &mut app, "flush", &k, "", true);
    assert_eq!(result(&Core::new(shelf), &k).id, id);
}
#[test]
#[ignore = "run scripts/test.ps1"]
fn approved_force_retry() {
    let (p, _, mut app, k) = laboratory("approved");
    let mut config = app.store.bots[0].config.clone();
    config.args = vec!["parent".into()];
    save(&mut app, &k, config).unwrap();
    check_request(&p, &mut app, "start", &k, "", true);
    let id = app.runs[&k].id.clone();
    wait(|| p.join("child.pid").exists());
    check_request(&p, &mut app, "shutdown", &k, "", true);
    wait(|| {
        app.tick();
        app.runs[&k].phase == Confirm
    });
    check_request(&p, &mut app, "force", &k, &id, true);
    inject_unknown(&p, &mut app, &k);
    check_request(&p, &mut app, "retry", &k, &id, true);
    assert!(app.closing && app.runs[&k].forced && app.runs[&k].phase != Running);
    finish(&mut app, &k);
    assert!(result(&app, &k).forced);
    check_request(&p, &mut app, "exit", &k, "", true);
}
#[test]
#[ignore = "run scripts/test.ps1"]
fn pointers_and_failure() {
    let (p, shelf, mut app, k) = laboratory("paths");
    for (folder, file) in [("FirstA", "old.js"), ("NextB", "new.js")] {
        fs::create_dir(p.join(folder)).unwrap();
        fs::write(
            p.join(folder).join("package.json"),
            br#"{"type":"commonjs"}"#,
        )
        .unwrap();
        fs::copy(
            Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/index.js"),
            p.join(folder).join(file),
        )
        .unwrap();
    }
    let setup = |folder: &str, arg: &str| {
        let mut c = crate::project::scan(p.join(folder).display().to_string())
            .unwrap()
            .candidates[0]
            .config
            .clone();
        c.args.push(arg.into());
        c
    };
    let a = setup("FirstA", "현재 A");
    let mut b = setup("NextB", "다음 B");
    save(&mut app, &k, a.clone()).unwrap();
    check_request(&p, &mut app, "start", &k, "", true);
    let id = app.runs[&k].id.clone();
    assert_eq!(wait_marker(Path::new(&a.folder))["args"], json!(["현재 A"]));
    save(&mut app, &k, b.clone()).unwrap();
    assert_eq!(app.folder(&k, true).unwrap(), a.folder);
    assert_eq!(app.runs[&k].config, a);
    check_request(&p, &mut app, "stop", &k, &id, true);
    finish(&mut app, &k);
    assert_eq!(app.folder(&k, true).unwrap(), b.folder);
    let log = app.view(&k, "")["items"][0]["lines"].clone();
    let script = p.join("NextB/new.js");
    let temp = p.join("NextB/temp.js");
    fs::rename(&script, &temp).unwrap();
    check_request(&p, &mut app, "start", &k, &id, false);
    assert_eq!(app.folder(&k, false).unwrap(), b.folder);
    assert_eq!(app.runs[&k].config, a);
    assert_eq!(app.view(&k, "")["items"][0]["lines"], log);
    fs::rename(temp, script).unwrap();
    b.args.push("중지 후 추가".into());
    save(&mut app, &k, b.clone()).unwrap();
    assert_eq!(app.runs[&k].config, a);
    assert_eq!(app.view(&k, "")["items"][0]["lines"], log);
    check_request(&p, &mut app, "start", &k, &id, true);
    let next = app.runs[&k].id.clone();
    assert_ne!(id, next);
    let marker = wait_marker(Path::new(&b.folder));
    assert_eq!(marker["args"], json!(["다음 B", "중지 후 추가"]));
    assert_eq!(marker["cwd"], b.folder);
    check_request(&p, &mut app, "stop", &k, &id, false);
    check_request(&p, &mut app, "stop", &k, &next, true);
    finish(&mut app, &k);
    let restored = Core::new(shelf);
    assert_eq!(restored.store.bots[0].config, b);
    assert!(restored.targets().is_empty());
    proof(
        &p,
        "preserved",
        json!({"old":id,"new":next,"old_log_intact":true,"actual_args":marker["args"],"folder_matches":true,"auto":restored.targets().len()}),
    )
}
