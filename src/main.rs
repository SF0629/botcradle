#![windows_subsystem = "windows"]
mod core;
mod native;
mod output;
mod project;
mod store;
use crate::core::{Core, Request};
use project::{Config, Result, invalid};
use std::{
    os::windows::ffi::OsStrExt,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::{Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
type Shared = Arc<Mutex<Core>>;
#[tauri::command]
fn view(core: State<Shared>, selected: String, revision: String) -> serde_json::Value {
    core.lock().unwrap().view(&selected, &revision)
}
#[tauri::command]
async fn action(
    app: tauri::AppHandle,
    core: State<'_, Shared>,
    request: Request,
) -> Result<String> {
    let exit = matches!(request.op.as_str(), "exit" | "exit_unsaved");
    let state = core.inner().clone();
    let res = tauri::async_runtime::spawn_blocking(move || state.lock().unwrap().handle(request))
        .await
        .map_err(|_| invalid("요청을 완료하지 못했습니다."))??;
    if exit {
        app.exit(0)
    }
    Ok(res)
}
#[tauri::command]
async fn scan(folder: String) -> Result<project::Scan> {
    tauri::async_runtime::spawn_blocking(move || project::scan(folder))
        .await
        .map_err(|_| invalid("폴더를 확인할 수 없습니다."))?
}
#[tauri::command]
async fn preview(config: Config) -> Result<project::Script> {
    tauri::async_runtime::spawn_blocking(move || project::preview(&config))
        .await
        .map_err(|_| invalid("스크립트를 확인할 수 없습니다."))?
}
fn choose(kind: &str, owner: isize) -> windows::core::Result<String> {
    use windows::{
        Win32::{Foundation::HWND, System::Com::*, UI::Shell::*},
        core::w,
    };
    // SAFETY: isolated STA for the native picker, borrowed owner HWND. The Shell allocates
    // the returned path with the COM allocator. Release all objects before CoUninitialize.
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()?;
        let res = (|| -> windows::core::Result<String> {
            let picker: IFileOpenDialog =
                CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
            let mut opts = picker.GetOptions()?
                | FOS_FORCEFILESYSTEM
                | FOS_PATHMUSTEXIST
                | FOS_DONTADDTORECENT
                | FOS_NOCHANGEDIR;
            if kind == "folder" {
                opts |= FOS_PICKFOLDERS;
                picker.SetTitle(w!("프로젝트 폴더 선택"))?;
            } else {
                opts |= FOS_FILEMUSTEXIST;
                let (title, label, pat) = match kind {
                    "exe" => (w!("실행 파일 지정"), w!("실행 파일"), w!("*.exe")),
                    "npm" => (w!("npm 실행 경로 선택"), w!("npm CLI"), w!("npm-cli.js")),
                    _ => (w!("로그에서 가릴 값의 출처"), w!("모든 파일"), w!("*.*")),
                };
                picker.SetTitle(title)?;
                picker.SetFileTypes(&[Common::COMDLG_FILTERSPEC {
                    pszName: label,
                    pszSpec: pat,
                }])?;
            }
            picker.SetOptions(opts)?;
            picker.Show(Some(HWND(owner as _)))?;
            let ptr = picker.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?;
            let result = ptr
                .to_string()
                .map_err(|_| windows::core::Error::from(windows::Win32::Foundation::E_INVALIDARG));
            CoTaskMemFree(Some(ptr.0.cast()));
            result
        })();
        CoUninitialize();
        res
    }
}
#[tauri::command]
async fn pick(window: WebviewWindow, kind: String) -> Result<Option<String>> {
    let hwnd = window
        .hwnd()
        .map_err(|_| invalid("관리 창을 확인하세요."))?
        .0 as isize;
    let choice = tauri::async_runtime::spawn_blocking(move || choose(&kind, hwnd))
        .await
        .map_err(|_| invalid("선택 창을 열 수 없습니다."))?;
    match choice {
        Ok(p) => Ok(Some(p)),
        Err(e) if e.code().0 as u32 == 0x800704c7 => Ok(None),
        _ => Err(invalid("경로를 선택할 수 없습니다.")),
    }
}
#[tauri::command]
fn frame(window: WebviewWindow, op: String) -> Result<bool> {
    let failure = |_| invalid("창 상태를 변경하지 못했습니다.");
    match op.as_str() {
        "min" => window.minimize().map_err(failure)?,
        "drag" => window.start_dragging().map_err(failure)?,
        "max" => {
            if window.is_maximized().map_err(failure)? {
                window.unmaximize()
            } else {
                window.maximize()
            }
            .map_err(failure)?;
        }
        "system" => {
            use windows_sys::Win32::{Foundation::POINT, UI::WindowsAndMessaging::*};
            let hwnd = window.hwnd().map_err(failure)?.0;
            // Borrow the window's system menu. Let Windows process the chosen command,
            // including WM_CLOSE, so the normal shutdown guard still runs.
            unsafe {
                let menu = GetSystemMenu(hwnd, 0);
                let mut pos = POINT::default();
                if menu.is_null() || GetCursorPos(&mut pos) == 0 {
                    return Err(invalid("시스템 메뉴를 열 수 없습니다."));
                }
                let selection = TrackPopupMenu(
                    menu,
                    TPM_RETURNCMD | TPM_NONOTIFY | TPM_RIGHTBUTTON,
                    pos.x,
                    pos.y,
                    0,
                    hwnd,
                    std::ptr::null(),
                );
                if selection != 0 {
                    PostMessageW(hwnd, WM_SYSCOMMAND, selection as usize, 0);
                }
            }
        }
        "state" => {}
        _ => return Err(invalid("창 동작을 확인하세요.")),
    }
    window.is_maximized().map_err(failure)
}
#[tauri::command]
fn folder(core: State<Shared>, bot: String, current: bool) -> Result<()> {
    use windows_sys::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};
    let state = core.lock().unwrap();
    let path = state.folder(&bot, current)?;
    if !Path::new(&path).is_dir() || !Path::new(&path).is_absolute() {
        return Err(invalid("작업 폴더가 없습니다."));
    }
    let wide: Vec<u16> = Path::new(&path)
        .as_os_str()
        .encode_wide()
        .chain([0])
        .collect();
    drop(state);
    // SAFETY: only an existing directory from a registered entry, no arguments.
    let ok = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            windows_sys::w!("open"),
            wide.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    if ok as isize <= 32 {
        return Err(invalid("폴더를 열 수 없습니다."));
    }
    Ok(())
}
fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.unminimize();
                let _ = win.show();
                let _ = win.set_focus();
            }
        }))
        .invoke_handler(tauri::generate_handler![
            action, view, scan, preview, pick, frame, folder
        ])
        .setup(|app| {
            let root = std::env::var_os("LOCALAPPDATA")
                .map(PathBuf::from)
                .filter(|p| p.is_absolute())
                .unwrap_or(app.path().app_local_data_dir()?)
                .join("Discord Bot Manager");
            let shared = Arc::new(Mutex::new(Core::new(root.join("library-v1.json"))));
            app.manage(shared.clone());
            let weak = Arc::downgrade(&shared);
            thread_tick(weak);
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("BotCradle")
                .data_directory(root.join("WebView"))
                .inner_size(1280., 800.)
                .min_inner_size(720., 490.)
                .center()
                .decorations(false)
                .disable_drag_drop_handler()
                .background_color(tauri::window::Color(25, 27, 32, 255))
                .build()?;
            Ok(())
        })
        .on_window_event(|w, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = w.emit("request-close", ());
            }
        })
        .build(tauri::generate_context!())
        .expect("desktop initialization");
    app.run(|handle, event| {
        if let tauri::RunEvent::ExitRequested { api, .. } = event
            && !handle.state::<Shared>().lock().unwrap().exiting
        {
            api.prevent_exit();
            let _ = handle.emit("request-close", ());
        }
    })
}
fn thread_tick(weak: std::sync::Weak<Mutex<Core>>) {
    std::thread::spawn(move || {
        while let Some(state) = weak.upgrade() {
            state.lock().unwrap().tick();
            std::thread::sleep(Duration::from_millis(80));
        }
    });
}
