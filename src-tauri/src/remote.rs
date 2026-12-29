//! Remote Control de Claude Code: arranca la orden oficial `claude remote-control` en una
//! carpeta del usuario y publica las direcciones que imprime. No toca la web de Claude.

use std::io::Read;
use std::os::windows::io::AsRawHandle;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use windows::Win32::Foundation::{CloseHandle, HANDLE};
use windows::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
    SetInformationJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
    JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteState {
    pub running: bool,
    pub folder: Option<String>,
    pub session_url: Option<String>,
    pub env_url: Option<String>,
    pub error: Option<String>,
}

struct Server {
    child: Child,
    /// Al cerrarse el trabajo (también si Mosaico muere), Windows termina todo el árbol.
    job: isize,
}

impl Drop for Server {
    fn drop(&mut self) {
        unsafe {
            let _ = CloseHandle(HANDLE(self.job as *mut _));
        }
        let _ = self.child.wait();
    }
}

static SERVER: Mutex<Option<Server>> = Mutex::new(None);
static STATE: Mutex<Option<RemoteState>> = Mutex::new(None);
/// Distingue el servidor actual de uno ya detenido cuyo hilo lector aún no ha terminado.
static GENERATION: AtomicU64 = AtomicU64::new(0);

pub fn state() -> RemoteState {
    STATE.lock().unwrap().clone().unwrap_or_default()
}

fn publish(app: &AppHandle, next: RemoteState) {
    *STATE.lock().unwrap() = Some(next.clone());
    let _ = app.emit("remote-state", next);
}

fn find_claude() -> Option<PathBuf> {
    if let Some(custom) = std::env::var_os("MOSAICO_CLAUDE") {
        return Some(PathBuf::from(custom)).filter(|p| p.is_file());
    }
    let path = std::env::var_os("PATH").unwrap_or_default();
    let local = std::env::var_os("LOCALAPPDATA").map(|d| PathBuf::from(d).join(r"Microsoft\WinGet\Links"));
    let home = std::env::var_os("USERPROFILE").map(|d| PathBuf::from(d).join(r".local\bin"));
    std::env::split_paths(&path)
        .chain(local)
        .chain(home)
        .map(|dir| dir.join("claude.exe"))
        .find(|p| p.is_file())
}

/// Carpeta de trabajo: la elegida o `%USERPROFILE%\dev\remoto`, propia de Mosaico porque la app de
/// Claude no permite dos servidores en la misma carpeta. Nunca Windows ni la raíz de un disco.
fn work_folder(chosen: Option<String>) -> Result<PathBuf, String> {
    let folder = match chosen {
        Some(path) => PathBuf::from(path),
        None => {
            let home = std::env::var_os("USERPROFILE").ok_or("Sin carpeta de usuario")?;
            let folder = PathBuf::from(home).join(r"dev\remoto");
            std::fs::create_dir_all(&folder).map_err(|e| format!("No se pudo crear la carpeta: {e}"))?;
            folder
        }
    };
    if !folder.is_absolute() || !folder.is_dir() {
        return Err("Elige una carpeta de proyectos en Configuración.".into());
    }
    let windows = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
    if folder.parent().is_none() || is_inside(&folder, Path::new(&windows)) {
        return Err("Por seguridad no se usa una carpeta del sistema ni la raíz de un disco.".into());
    }
    Ok(folder)
}

fn is_inside(path: &Path, base: &Path) -> bool {
    let lower = |p: &Path| PathBuf::from(p.to_string_lossy().replace('/', "\\").to_lowercase());
    lower(path).starts_with(lower(base))
}

/// Extrae de la salida del terminal la dirección de la sesión y la del equipo.
fn parse_urls(output: &str) -> (Option<String>, Option<String>) {
    const BASE: &str = "https://claude.ai/code";
    let (mut session, mut env) = (None, None);
    for (start, _) in output.match_indices(BASE) {
        let rest = &output[start..];
        // Solo se acepta una dirección ya completa (seguida de un separador).
        let Some(end) = rest.find(|c: char| !(c.is_ascii_alphanumeric() || "/:._-?=&".contains(c))) else {
            continue;
        };
        let url = &rest[..end];
        if url.starts_with("https://claude.ai/code/session_") {
            session = url.split('?').next().map(str::to_string);
        } else if url.starts_with("https://claude.ai/code?environment=env_") {
            env = Some(url.to_string());
        }
    }
    (session, env)
}

const BUSY: &str = "already served";

fn failure_message(output: &str) -> String {
    if output.contains(BUSY) {
        "La app de Claude ya usa esa carpeta para Remote Control: elige otra en Configuración.".into()
    } else if output.contains("Workspace not trusted") || output.contains("Trust ") {
        "Claude aún no confía en esa carpeta: ejecuta `claude` en ella una vez y acepta.".into()
    } else if output.contains("Enable Remote Control?") {
        "Falta activar Remote Control: ejecuta `claude remote-control` una vez y responde y.".into()
    } else if output.contains("logged in") || output.contains("/login") {
        "Inicia sesión en Claude Code (`claude auth login`).".into()
    } else {
        "Remote Control se ha detenido.".into()
    }
}

pub fn start(app: &AppHandle, chosen: Option<String>) -> RemoteState {
    let folder = match work_folder(chosen) {
        Ok(folder) => folder,
        Err(error) => return fail(app, None, error),
    };
    let name = folder.to_string_lossy().into_owned();
    {
        let mut server = SERVER.lock().unwrap();
        let alive = server.as_mut().is_some_and(|s| matches!(s.child.try_wait(), Ok(None)));
        if alive && state().folder.as_deref() == Some(name.as_str()) {
            return state();
        }
    }
    stop(app);
    match launch(&folder) {
        Ok(mut server) => {
            let generation = GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
            let stdout = server.child.stdout.take();
            let stderr = server.child.stderr.take();
            *SERVER.lock().unwrap() = Some(server);
            let next = RemoteState { running: true, folder: Some(name), ..Default::default() };
            publish(app, next);
            let log = std::sync::Arc::new(Mutex::new(String::new()));
            if let Some(pipe) = stderr {
                let (app, log) = (app.clone(), log.clone());
                std::thread::spawn(move || follow(&app, pipe, &log, generation, false));
            }
            if let Some(pipe) = stdout {
                let app = app.clone();
                std::thread::spawn(move || follow(&app, pipe, &log, generation, true));
            }
            state()
        }
        Err(error) => fail(app, Some(name), error),
    }
}

fn fail(app: &AppHandle, folder: Option<String>, error: String) -> RemoteState {
    stop(app);
    let next = RemoteState { folder, error: Some(error), ..Default::default() };
    publish(app, next.clone());
    next
}

fn launch(folder: &Path) -> Result<Server, String> {
    let claude = find_claude().ok_or("No se encuentra Claude Code (claude.exe) en este equipo.")?;
    let mut command = Command::new(claude);
    command
        .args(["remote-control", "--name", "Mosaico", "--permission-mode", "default"])
        .current_dir(folder)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .creation_flags(CREATE_NO_WINDOW);
    // Variables heredadas de otra sesión de Claude romperían las sesiones nuevas.
    for (key, _) in std::env::vars_os() {
        let upper = key.to_string_lossy().to_uppercase();
        if upper.starts_with("CLAUDE_CODE_") || upper.starts_with("ANTHROPIC_") || upper == "CLAUDECODE" || upper == "AI_AGENT" {
            command.env_remove(&key);
        }
    }
    let child = command.spawn().map_err(|e| format!("No se pudo iniciar Claude Code: {e}"))?;
    let job = unsafe {
        let job = CreateJobObjectW(None, None).map_err(|e| e.to_string())?;
        let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        SetInformationJobObject(
            job,
            JobObjectExtendedLimitInformation,
            &limits as *const _ as *const _,
            std::mem::size_of_val(&limits) as u32,
        )
        .and_then(|_| AssignProcessToJobObject(job, HANDLE(child.as_raw_handle())))
        .map_err(|e| e.to_string())?;
        job.0 as isize
    };
    Ok(Server { child, job })
}

fn follow(app: &AppHandle, mut pipe: impl Read, log: &Mutex<String>, generation: u64, main: bool) {
    let mut chunk = [0u8; 4096];
    loop {
        let read = pipe.read(&mut chunk).unwrap_or(0);
        if GENERATION.load(Ordering::SeqCst) != generation {
            return;
        }
        if read == 0 {
            break;
        }
        let (session, env, busy) = {
            let mut log = log.lock().unwrap();
            log.push_str(&String::from_utf8_lossy(&chunk[..read]));
            // La salida se redibuja continuamente: basta con la cola.
            if log.len() > 16_384 {
                let mut cut = log.len() - 8_192;
                while !log.is_char_boundary(cut) {
                    cut += 1;
                }
                log.drain(..cut);
            }
            let (session, env) = parse_urls(&log);
            (session, env, log.contains(BUSY))
        };
        // La orden tarda un minuto en salir sola: se avisa y se detiene ya.
        if busy {
            fail(app, state().folder, failure_message(BUSY));
            return;
        }
        let mut next = state();
        let changed = (session.is_some() && session != next.session_url) || (env.is_some() && env != next.env_url);
        if changed {
            next.session_url = session.or(next.session_url);
            next.env_url = env.or(next.env_url);
            publish(app, next);
        }
    }
    if main {
        // Margen para que llegue el texto de error antes de interpretarlo.
        std::thread::sleep(std::time::Duration::from_millis(200));
        if GENERATION.load(Ordering::SeqCst) == generation {
            let error = failure_message(&log.lock().unwrap());
            publish(app, RemoteState { folder: state().folder, error: Some(error), ..Default::default() });
        }
    }
}

pub fn stop(app: &AppHandle) {
    GENERATION.fetch_add(1, Ordering::SeqCst);
    let server = SERVER.lock().unwrap().take();
    if server.is_some() {
        drop(server);
        publish(app, RemoteState::default());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lee_las_direcciones_de_la_salida() {
        let out = "\x1b]8;;https://claude.ai/code/session_01AbC?from=cli\x07Mosaico\x1b]8;;\x07\r\n\
                   or https://claude.ai/code?environment=env_01Xy\r\n";
        let (session, env) = parse_urls(out);
        assert_eq!(session.as_deref(), Some("https://claude.ai/code/session_01AbC"));
        assert_eq!(env.as_deref(), Some("https://claude.ai/code?environment=env_01Xy"));
    }

    #[test]
    fn ignora_direcciones_cortadas_y_otros_sitios() {
        assert_eq!(parse_urls("https://claude.ai/code/session_01Ab"), (None, None));
        assert_eq!(parse_urls("https://claude.ai.evil.test/code/session_1 "), (None, None));
    }

    #[test]
    fn no_trabaja_en_carpetas_del_sistema() {
        assert!(work_folder(Some(r"C:\Windows\System32".into())).is_err());
        assert!(work_folder(Some(r"C:\".into())).is_err());
    }
}
