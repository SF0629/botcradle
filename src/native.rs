//! Only native creation path. No fallback spawn, no post-creation assignment.
use std::{
    ffi::OsStr,
    fs::File,
    io,
    mem::{self, size_of},
    os::windows::{
        ffi::OsStrExt,
        io::{AsRawHandle, FromRawHandle, OwnedHandle},
    },
    process::Command,
    ptr::{null, null_mut},
    sync::Arc,
};
use windows_sys::Win32::{
    Foundation::*,
    System::{JobObjects::*, Pipes::CreatePipe, Threading::*},
};

pub type Job = Arc<OwnedHandle>;
fn ok(rc: i32) -> io::Result<()> {
    if rc == 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
    }
}

pub fn active(job: &Job) -> io::Result<u32> {
    let mut info = JOBOBJECT_BASIC_ACCOUNTING_INFORMATION::default();
    // SAFETY: the caller retains the Job until this query returns.
    ok(unsafe {
        QueryInformationJobObject(
            job.as_raw_handle(),
            JobObjectBasicAccountingInformation,
            (&mut info as *mut JOBOBJECT_BASIC_ACCOUNTING_INFORMATION).cast(),
            mem::size_of_val(&info) as u32,
            null_mut(),
        )
    })?;
    Ok(info.ActiveProcesses)
}

fn inheritable(handle: HANDLE) -> io::Result<bool> {
    let mut bits = 0;
    // SAFETY: all callers own the handle for the duration of this call.
    ok(unsafe { GetHandleInformation(handle, &mut bits) })?;
    Ok(bits & HANDLE_FLAG_INHERIT != 0)
}
fn job() -> io::Result<Job> {
    // SAFETY: unnamed, no inheritable security attributes.
    let raw = unsafe { CreateJobObjectW(null(), null()) };
    if raw.is_null() {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: sole owner of a fresh successful CreateJobObjectW result.
    let job = Arc::new(unsafe { OwnedHandle::from_raw_handle(raw) });
    let mut limit = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
    limit.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    let size = mem::size_of_val(&limit) as u32;
    let mut actual = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
    // SAFETY: class, structure and byte size match. Query back the effective value.
    unsafe {
        ok(SetInformationJobObject(
            raw,
            JobObjectExtendedLimitInformation,
            (&limit as *const JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(),
            size,
        ))?;
        ok(QueryInformationJobObject(
            raw,
            JobObjectExtendedLimitInformation,
            (&mut actual as *mut JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(),
            size,
            null_mut(),
        ))?;
    }
    if actual.BasicLimitInformation.LimitFlags & JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE == 0
        || inheritable(raw)?
    {
        return Err(io::Error::other("unexpected job flags"));
    }
    Ok(job)
}
pub fn terminate(job: &Job, code: u32) -> io::Result<()> {
    // SAFETY: the core holds this exact run's Job until confirmation.
    ok(unsafe { TerminateJobObject(job.as_raw_handle(), code) })
}

struct Attributes(Vec<usize>);
impl Attributes {
    fn new() -> io::Result<Self> {
        let mut bytes = 0;
        // SAFETY: null-buffer size probe is required by InitializeProcThreadAttributeList.
        unsafe {
            InitializeProcThreadAttributeList(null_mut(), 2, 0, &mut bytes);
        }
        if bytes == 0 {
            return Err(io::Error::last_os_error());
        }
        let mut words = vec![0usize; bytes.div_ceil(size_of::<usize>())];
        // SAFETY: aligned buffer of at least 'bytes', never resized after initialization.
        ok(unsafe {
            InitializeProcThreadAttributeList(words.as_mut_ptr().cast(), 2, 0, &mut bytes)
        })?;
        Ok(Self(words))
    }
    fn ptr(&mut self) -> LPPROC_THREAD_ATTRIBUTE_LIST {
        self.0.as_mut_ptr().cast()
    }
    // Safety: value storage and handles must outlive the list.
    unsafe fn insert(&mut self, key: u32, values: &[HANDLE]) -> io::Result<()> {
        // SAFETY: only handle array attributes supplied by create() below.
        ok(unsafe {
            UpdateProcThreadAttribute(
                self.ptr(),
                0,
                key as usize,
                values.as_ptr().cast(),
                mem::size_of_val(values),
                null_mut(),
                null(),
            )
        })
    }
}
impl Drop for Attributes {
    fn drop(&mut self) {
        // SAFETY: only initialized lists are constructed. Free before the vector.
        unsafe {
            DeleteProcThreadAttributeList(self.ptr());
        }
    }
}

fn pipe() -> io::Result<(File, OwnedHandle)> {
    let (mut read, mut write) = (null_mut(), null_mut());
    // SAFETY: two distinct outputs, both non-inheritable initially.
    ok(unsafe { CreatePipe(&mut read, &mut write, null(), 0) })?;
    // SAFETY: successful CreatePipe transfers the two endpoints to us.
    Ok(unsafe {
        (
            File::from_raw_handle(read),
            OwnedHandle::from_raw_handle(write),
        )
    })
}

fn wide(s: &OsStr) -> io::Result<Vec<u16>> {
    let mut data: Vec<_> = s.encode_wide().collect();
    if data.contains(&0) {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "NUL"));
    }
    data.push(0);
    Ok(data)
}

// CRT-style argv for direct .exe launches only. Always quote each element,
// including empty arguments. lpApplicationName is separately specified.
fn quote(s: &OsStr, buf: &mut Vec<u16>) -> io::Result<()> {
    let mut slashes = 0;
    buf.push(34);
    for c in s.encode_wide() {
        if c == 0 {
            return Err(io::Error::new(io::ErrorKind::InvalidInput, "NUL"));
        }
        if c == 92 {
            slashes += 1;
            continue;
        }
        buf.extend(std::iter::repeat_n(
            92,
            if c == 34 { 2 * slashes + 1 } else { slashes },
        ));
        buf.push(c);
        slashes = 0;
    }
    buf.extend(std::iter::repeat_n(92, 2 * slashes));
    buf.push(34);
    Ok(())
}
pub struct Child {
    pub job: Job,
    pub process: OwnedHandle,
    pub pid: u32,
}
impl Child {
    pub fn signaled(&self, ms: u32) -> io::Result<bool> {
        // SAFETY: process handle is held throughout this synchronous wait.
        match unsafe { WaitForSingleObject(self.process.as_raw_handle(), ms) } {
            WAIT_OBJECT_0 => Ok(true),
            WAIT_TIMEOUT => Ok(false),
            _ => Err(io::Error::last_os_error()),
        }
    }
    pub fn code(&self) -> io::Result<i32> {
        let mut code = 0;
        // SAFETY: called only after a signaled wait. An exit code alone never proves exit.
        ok(unsafe { GetExitCodeProcess(self.process.as_raw_handle(), &mut code) })?;
        Ok(code as i32)
    }
    pub fn empty_code(&self) -> io::Result<Option<i32>> {
        if self.signaled(0)? && active(&self.job)? == 0 {
            return self.code().map(Some);
        }
        Ok(None)
    }
    // Roll back only a child that failed its checks before entering user code.
    pub fn abort_start(&self) -> bool {
        let _ = terminate(&self.job, 92);
        if self.signaled(0).ok() != Some(true) {
            // SAFETY: the original suspended process handle belongs to this pending start.
            unsafe {
                TerminateProcess(self.process.as_raw_handle(), 92);
            }
        }
        self.signaled(1500).ok() == Some(true) && active(&self.job).ok() == Some(0)
    }
}
pub struct Prepared {
    pub child: Child,
    pub thread: OwnedHandle,
    pub out: File,
    pub err: File,
    pub input: OwnedHandle,
    pub member: bool,
}

pub fn resume(thread: &OwnedHandle) -> io::Result<u32> {
    // SAFETY: original primary thread returned by CreateProcessW, used at most once.
    let prev = unsafe { ResumeThread(thread.as_raw_handle()) };
    if prev == u32::MAX {
        Err(io::Error::last_os_error())
    } else {
        Ok(prev)
    }
}

pub fn create(cmd: &Command) -> io::Result<Prepared> {
    let job = job()?;
    let app = wide(cmd.get_program())?;
    let cwd = wide(cmd.get_current_dir().unwrap().as_os_str())?;
    let mut line = vec![];
    quote(cmd.get_program(), &mut line)?;
    for a in cmd.get_args() {
        line.push(32);
        quote(a, &mut line)?;
    }
    line.push(0);
    let (stdin, input) = pipe()?;
    let (out, stdout) = pipe()?;
    let (err, stderr) = pipe()?;
    let jobs = [job.as_raw_handle()];
    let handles = [
        stdin.as_raw_handle(),
        stdout.as_raw_handle(),
        stderr.as_raw_handle(),
    ];
    for &h in &handles {
        // SAFETY: these three private handles are dropped before returning from create.
        ok(unsafe { SetHandleInformation(h, HANDLE_FLAG_INHERIT, HANDLE_FLAG_INHERIT) })?;
    }
    if inheritable(out.as_raw_handle())?
        || inheritable(err.as_raw_handle())?
        || handles.contains(&jobs[0])
    {
        return Err(io::Error::other("inheritance boundary"));
    }
    let mut attrs = Attributes::new()?;
    // SAFETY: arrays, their handles and the backing storage live through CreateProcessW.
    unsafe {
        attrs.insert(PROC_THREAD_ATTRIBUTE_JOB_LIST, &jobs)?;
        attrs.insert(PROC_THREAD_ATTRIBUTE_HANDLE_LIST, &handles)?;
    }
    let mut si = STARTUPINFOEXW::default();
    si.StartupInfo.cb = size_of::<STARTUPINFOEXW>() as u32;
    si.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
    [
        si.StartupInfo.hStdInput,
        si.StartupInfo.hStdOutput,
        si.StartupInfo.hStdError,
    ] = handles;
    si.lpAttributeList = attrs.ptr();
    let flags = EXTENDED_STARTUPINFO_PRESENT
        | CREATE_SUSPENDED
        | CREATE_UNICODE_ENVIRONMENT
        | CREATE_NO_WINDOW;
    let mut pi = PROCESS_INFORMATION::default();
    // SAFETY: terminated UTF-16 strings, writable command line, inherit the manager's environment unchanged.
    // STARTUPINFOEXW starts with STARTUPINFOW. No inherited process/thread handles.
    ok(unsafe {
        CreateProcessW(
            app.as_ptr(),
            line.as_mut_ptr(),
            null(),
            null(),
            1,
            flags,
            null(),
            cwd.as_ptr(),
            &si.StartupInfo,
            &mut pi,
        )
    })?;
    // SAFETY: successful CreateProcessW transfers exactly one process and one thread handle.
    let (process, thread) = unsafe {
        (
            OwnedHandle::from_raw_handle(pi.hProcess),
            OwnedHandle::from_raw_handle(pi.hThread),
        )
    };
    let mut member = 0;
    // SAFETY: both handles are held by this run, and the BOOL output is writable.
    let checked = unsafe { IsProcessInJob(pi.hProcess, job.as_raw_handle(), &mut member) };
    drop(attrs);
    drop((stdin, stdout, stderr));
    Ok(Prepared {
        child: Child {
            job,
            process,
            pid: pi.dwProcessId,
        },
        thread,
        out,
        err,
        input,
        member: checked != 0 && member != 0,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn crt_edges() {
        for (arg, encoded) in [
            ("", "\"\""),
            ("한 글", "\"한 글\""),
            ("a\\", "\"a\\\\\""),
            ("q\"z", "\"q\\\"z\""),
        ] {
            let mut out = vec![];
            quote(OsStr::new(arg), &mut out).unwrap();
            assert_eq!(String::from_utf16(&out).unwrap(), encoded);
        }
        assert!(quote(OsStr::new("x\0y"), &mut vec![]).is_err());
    }
}
