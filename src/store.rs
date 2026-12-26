use crate::project::{Config, Result, id, invalid};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::{self, Read, Write},
    os::windows::ffi::OsStrExt,
    path::{Path, PathBuf},
};
use windows_sys::Win32::Storage::FileSystem::{
    MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH, MoveFileExW,
};

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(deny_unknown_fields)]
pub struct Outcome {
    pub id: String,
    pub number: u64,
    pub start: u64,
    pub end: u64,
    pub code: i32,
    pub forced: bool,
    pub incomplete: bool,
}
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(deny_unknown_fields)]
pub struct Bot {
    pub id: String,
    pub config: Config,
    pub last: Option<Outcome>,
}
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Library {
    version: u32,
    items: Vec<Bot>,
}
pub struct Store {
    pub bots: Vec<Bot>,
    path: PathBuf,
    previous: Option<Vec<u8>>,
    pub error: Option<String>,
}
const CAP: u64 = 8 * 1024 * 1024;
const BAD: &str = "저장된 목록을 읽지 못했습니다. 원본 보호를 위해 저장을 중단했습니다. 파일과 접근 권한을 확인한 뒤 앱을 다시 여세요.";
fn read(p: &Path) -> io::Result<Option<Vec<u8>>> {
    let f = match fs::File::open(p) {
        Err(e) if e.kind() == io::ErrorKind::NotFound && fs::symlink_metadata(p).is_err() => {
            return Ok(None);
        }
        other => other?,
    };
    let mut b = vec![];
    f.take(CAP + 1).read_to_end(&mut b)?;
    if b.len() as u64 > CAP {
        return Err(io::Error::other("size"));
    }
    Ok(Some(b))
}
fn replace(from: &Path, to: &Path) -> io::Result<()> {
    let wide = |p: &Path| p.as_os_str().encode_wide().chain([0]).collect::<Vec<_>>();
    let src = wide(from);
    let dst = wide(to);
    // SAFETY: both strings live through the call. Both files are in the same app directory.
    if unsafe {
        MoveFileExW(
            src.as_ptr(),
            dst.as_ptr(),
            MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
        )
    } == 0
    {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}
impl Store {
    pub fn open(path: PathBuf) -> Self {
        let mut s = Self {
            path,
            previous: None,
            bots: vec![],
            error: None,
        };
        match read(&s.path) {
            Ok(None) => {}
            Ok(Some(bytes)) => {
                if let Ok(lib) = serde_json::from_slice::<Library>(&bytes)
                    && lib.version == 1
                    && lib.items.iter().enumerate().all(|(i, b)| {
                        uuid::Uuid::parse_str(&b.id).is_ok()
                            && !b.config.name.is_empty()
                            && !b.config.folder.is_empty()
                            && !b.config.exe.is_empty()
                            && matches!(b.config.method.as_str(), "exe" | "node" | "npm" | "python")
                            && !lib.items[..i].iter().any(|x| x.id == b.id)
                    })
                {
                    s.bots = lib.items;
                    s.previous = Some(bytes);
                } else {
                    s.error = Some(BAD.into())
                }
            }
            Err(_) => s.error = Some(BAD.into()),
        }
        s
    }
    pub fn commit(&mut self, next: Vec<Bot>) -> Result<()> {
        if self.error.is_some() {
            return Err(invalid(BAD));
        }
        let data = serde_json::to_vec_pretty(&Library {
            version: 1,
            items: next.clone(),
        })
        .map_err(|_| invalid("저장할 내용을 확인하세요."))?;
        if data.len() as u64 > CAP {
            return Err(invalid("저장 가능한 설정 크기를 넘었습니다."));
        }
        let parent = self.path.parent().unwrap();
        let failed = || {
            invalid(
                "저장에 실패했습니다. 이전 파일을 보존했습니다. 폴더 권한과 여유 공간을 확인하세요.",
            )
        };
        fs::create_dir_all(parent).map_err(|_| failed())?;
        if read(&self.path).map_err(|_| failed())? != self.previous {
            return Err(invalid(
                "목록 파일이 외부에서 변경됐습니다. 원본을 유지했습니다. 앱을 다시 여세요.",
            ));
        }
        let tmp = parent.join(format!(".{}.tmp", id()));
        let mut file = fs::File::create_new(&tmp).map_err(|_| failed())?;
        let written = file.write_all(&data).and_then(|_| file.sync_all());
        drop(file);
        if written.and_then(|_| replace(&tmp, &self.path)).is_err() {
            let _ = fs::remove_file(&tmp);
            return Err(failed());
        }
        self.bots = next;
        self.previous = Some(data);
        Ok(())
    }
}
