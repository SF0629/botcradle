use aho_corasick::AhoCorasick;
use serde::Serialize;
use std::{
    collections::VecDeque,
    fs::File,
    io::Read,
    path::Path,
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};

pub fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}
pub const LIMIT: usize = 65536;
#[derive(Default)]
pub struct Secrets {
    values: Vec<Vec<u8>>,
    matcher: Option<AhoCorasick>,
}
impl Secrets {
    pub fn read(path: &str) -> Result<Arc<Self>, &'static str> {
        if path.is_empty() {
            return Ok(Arc::default());
        }
        let fail = "선택한 파일을 읽을 수 없습니다. 경로와 읽기 권한을 확인하세요.";
        let p = Path::new(path);
        if !p.is_absolute() || !p.is_file() {
            return Err(fail);
        }
        let mut raw = String::new();
        File::open(p)
            .and_then(|f| f.take(262145).read_to_string(&mut raw))
            .map_err(|_| fail)?;
        if raw.len() > 262144 {
            return Err("마스킹 파일은 UTF-8로 256 KiB까지 읽을 수 있습니다.");
        }
        Self::parse(&raw)
    }
    pub fn parse(raw: &str) -> Result<Arc<Self>, &'static str> {
        let mut values = vec![];
        let syntax = "마스킹 파일의 각 줄을 이름=값 형식으로 확인하세요. 여러 줄에 걸친 값은 지원하지 않습니다.";
        for l in raw.trim_start_matches('\u{feff}').lines() {
            let l = l.trim();
            if l.is_empty() || l.starts_with('#') {
                continue;
            }
            let (key, value) = l.split_once('=').ok_or(syntax)?;
            if key.trim().is_empty() {
                return Err(syntax);
            }
            let v = value.trim();
            let v = if v.starts_with(['\'', '"', '\u{60}']) {
                let q = v.as_bytes()[0] as char;
                let end = v.rfind(q).filter(|i| *i > 0).ok_or(syntax)?;
                let rest = v[end + 1..].trim();
                if !rest.is_empty() && !rest.starts_with('#') {
                    return Err(syntax);
                }
                &v[1..end]
            } else {
                if let Some((pre, _)) = v.split_once('#')
                    && !pre.trim().is_empty()
                {
                    values.push(pre.trim().as_bytes().to_vec())
                }
                v
            };
            if !v.is_empty() {
                values.push(v.as_bytes().to_vec())
            }
        }
        values.sort();
        values.dedup();
        if values.len() > 512 || values.iter().any(|s| s.len() > 4096) {
            return Err("한 파일에 값 512개, 값마다 4096바이트까지 지원합니다.");
        }
        let matcher = if values.is_empty() {
            None
        } else {
            Some(AhoCorasick::new(&values).map_err(|_| syntax)?)
        };
        Ok(Arc::new(Self { values, matcher }))
    }
    pub fn sanitize(&self, s: &str) -> String {
        let mut b = s.as_bytes().to_vec();
        if let Some(m) = &self.matcher {
            for hit in m.find_overlapping_iter(s.as_bytes()) {
                b[hit.range()].fill(b'*')
            }
        }
        String::from_utf8_lossy(&b).into_owned()
    }
}

// The undecided suffix and match flags are private to the reader. Even overlapping values
// or a prefix split across pipe reads must never be sent to the window.
#[derive(Default)]
struct Filter {
    raw: Vec<u8>,
    flags: Vec<bool>,
}
impl Filter {
    fn push(&mut self, data: &[u8], eof: bool, secrets: &Secrets) -> String {
        self.raw.extend_from_slice(data);
        let b = &self.raw;
        self.flags.resize(b.len(), false);
        let mut cut = b.len();
        if let Some(m) = &secrets.matcher {
            for hit in m.find_overlapping_iter(b) {
                self.flags[hit.range()].fill(true)
            }
            if !eof {
                for v in &secrets.values {
                    let start = b.len().saturating_sub(v.len() - 1);
                    if let Some(i) = (start..cut).find(|i| v.starts_with(&b[*i..])) {
                        cut = i
                    }
                }
            }
        }
        let mut clean = b[..cut].to_vec();
        for (i, ch) in clean.iter_mut().enumerate() {
            if self.flags[i] {
                *ch = b'*'
            }
        }
        if !eof {
            // Only withhold a trailing partial codepoint. Invalid complete sequences become U+FFFD.
            let start = clean.len().saturating_sub(4);
            if let Some(i) = (start..clean.len())
                .rev()
                .find(|&i| clean[i] & 0xc0 != 0x80)
                && std::str::from_utf8(&clean[i..]).is_err_and(|e| e.error_len().is_none())
            {
                cut = i;
            }
        }
        self.raw.drain(..cut);
        self.flags.drain(..cut);
        String::from_utf8_lossy(&clean[..cut]).into_owned()
    }
}

#[derive(Serialize, Clone, Debug)]
pub struct Line {
    pub n: u64,
    pub at: u64,
    pub side: usize,
    pub text: String,
}
#[derive(Default)]
pub struct Log {
    lines: VecDeque<Line>,
    size: [usize; 3],
    open: [Option<u64>; 3],
    seq: u64,
    pub dropped: [bool; 3],
    pub done: [Option<bool>; 2],
    pub revision: u64,
}
pub type Feed = Arc<Mutex<Log>>;
impl Log {
    pub fn rows(&self) -> Vec<Line> {
        self.lines.iter().cloned().collect()
    }
    pub fn append(&mut self, side: usize, text: &str) {
        if text.is_empty() {
            return;
        }
        self.revision += 1;
        for piece in text.split_inclusive('\n') {
            let part = piece.trim_end_matches('\n');
            if let Some(id) = self.open[side]
                && let Some(last) = self.lines.iter_mut().rev().find(|r| r.n == id)
            {
                last.text.push_str(part);
            } else {
                self.seq += 1;
                self.open[side] = Some(self.seq);
                self.lines.push_back(Line {
                    n: self.seq,
                    at: now(),
                    side,
                    text: part.to_owned(),
                });
            }
            if piece.ends_with('\n') {
                self.open[side] = None;
            }
            self.size[side] += piece.len();
            let max = if side == 2 { 8192 } else { LIMIT };
            while self.size[side] > max {
                let Some(pos) = self.lines.iter().position(|r| r.side == side) else {
                    break;
                };
                let row = &mut self.lines[pos];
                let excess = self.size[side] - max;
                let len = row.text.len() + usize::from(Some(row.n) != self.open[side]);
                if len <= excess {
                    self.size[side] -= len;
                    self.lines.remove(pos);
                } else {
                    let skip = row.text.ceil_char_boundary(excess);
                    self.size[side] -= skip;
                    row.text.drain(..skip);
                }
                self.dropped[side] = true;
            }
        }
    }
    pub fn note(&mut self, msg: &str) {
        self.append(2, &format!("{msg}\n"))
    }
}
pub fn drain(mut file: File, side: usize, feed: Feed, secrets: Arc<Secrets>) {
    let mut filter = Filter::default();
    let mut data = [0; 8192];
    loop {
        let read = file.read(&mut data);
        if read
            .as_ref()
            .is_err_and(|e| e.kind() == std::io::ErrorKind::Interrupted)
        {
            continue;
        }
        let n = read.as_ref().copied().unwrap_or(0);
        let text = filter.push(&data[..n], n == 0, &secrets);
        let mut log = feed.lock().unwrap();
        log.append(side, &text);
        if n == 0 {
            log.done[side] = Some(read.is_ok());
            log.revision += 1;
            return;
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn split_and_overlap() {
        let s = Secrets::parse("A=abcde\nB=defgh\nC='한글 비밀'\nD=abc").unwrap();
        let data = "읽기 abcdefgh 한글 비밀 끝".as_bytes();
        for step in 1..=data.len() {
            let mut f = Filter::default();
            let mut out = String::new();
            for chunk in data.chunks(step) {
                out.push_str(&f.push(chunk, false, &s))
            }
            out.push_str(&f.push(&[], true, &s));
            assert_eq!(out, "읽기 ******** ************* 끝");
        }
    }
    #[test]
    fn capped_independently() {
        let mut l = Log::default();
        l.append(1, "경고\n");
        l.append(0, &"봇".repeat(33000));
        l.append(0, "끝\n새 줄\n");
        assert!(l.size[0] <= LIMIT && l.dropped[0] && !l.dropped[1]);
        assert_eq!(l.rows()[0].text, "경고");
        assert_eq!(l.rows().last().unwrap().text, "새 줄");
    }
}
