//! Estado en un único JSON con escritura atómica (temporal + fsync + rename) y copia anterior.

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};

const FILE: &str = "state.json";
const BACKUP: &str = "state.json.bak";
const TEMP: &str = "state.json.tmp";
const MAX_BYTES: usize = 8 * 1024 * 1024;

#[derive(serde::Serialize)]
pub struct Loaded {
    pub data: Option<String>,
    /// "main", "backup" o "none"
    pub source: &'static str,
}

fn read_valid(path: &Path) -> Option<String> {
    let text = fs::read_to_string(path).ok()?;
    let value: serde_json::Value = serde_json::from_str(&text).ok()?;
    value.is_object().then_some(text)
}

pub fn load(dir: &Path) -> Loaded {
    let main = dir.join(FILE);
    if let Some(data) = read_valid(&main) {
        return Loaded { data: Some(data), source: "main" };
    }
    // Conserva el archivo dañado para poder inspeccionarlo.
    if main.exists() {
        let _ = fs::rename(&main, dir.join("state.corrupt.json"));
    }
    match read_valid(&dir.join(BACKUP)) {
        Some(data) => Loaded { data: Some(data), source: "backup" },
        None => Loaded { data: None, source: "none" },
    }
}

/// Aparta una copia del estado actual que la interfaz no ha podido leer entero.
pub fn preserve(dir: &Path) -> io::Result<()> {
    let main = dir.join(FILE);
    if !main.exists() {
        return Ok(());
    }
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    fs::copy(main, dir.join(format!("state.preserved-{stamp}.json"))).map(|_| ())
}

/// Antes de la primera escritura con una revisión mayor guarda el archivo tal como estaba.
fn preserve_before_upgrade(dir: &Path, previous: &str, next: &serde_json::Value) -> io::Result<()> {
    let revision = |v: &serde_json::Value| v.get("revision").and_then(|r| r.as_u64()).unwrap_or(1);
    let old: serde_json::Value = serde_json::from_str(previous).unwrap_or_default();
    if old.get("version").is_some() && revision(&old) < revision(next) {
        let copy = dir.join(format!("state.rev{}.json", revision(&old)));
        if !copy.exists() {
            fs::write(copy, previous)?;
        }
    }
    Ok(())
}

pub fn save(dir: &Path, data: &str) -> io::Result<()> {
    let invalid = |m: &str| io::Error::new(io::ErrorKind::InvalidData, m.to_string());
    if data.len() > MAX_BYTES {
        return Err(invalid("estado demasiado grande"));
    }
    let value: serde_json::Value = serde_json::from_str(data).map_err(|e| invalid(&e.to_string()))?;
    if !value.is_object() {
        return Err(invalid("el estado debe ser un objeto"));
    }
    fs::create_dir_all(dir)?;
    let temp: PathBuf = dir.join(TEMP);
    {
        let mut file = fs::File::create(&temp)?;
        file.write_all(data.as_bytes())?;
        file.sync_all()?;
    }
    let main = dir.join(FILE);
    if let Some(previous) = read_valid(&main) {
        preserve_before_upgrade(dir, &previous, &value)?;
        fs::copy(&main, dir.join(BACKUP))?;
    }
    fs::rename(&temp, &main)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("mosaico-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn round_trip_and_backup() {
        let d = temp_dir("roundtrip");
        assert_eq!(load(&d).source, "none");
        save(&d, r#"{"a":1}"#).unwrap();
        save(&d, r#"{"a":2}"#).unwrap();
        assert_eq!(load(&d).data.as_deref(), Some(r#"{"a":2}"#));
        assert_eq!(fs::read_to_string(d.join(BACKUP)).unwrap(), r#"{"a":1}"#);
        assert!(!d.join(TEMP).exists());
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn corrupt_main_falls_back_to_backup() {
        let d = temp_dir("corrupt");
        save(&d, r#"{"a":1}"#).unwrap();
        save(&d, r#"{"a":2}"#).unwrap();
        fs::write(d.join(FILE), "{\"a\":").unwrap();
        let loaded = load(&d);
        assert_eq!(loaded.source, "backup");
        assert_eq!(loaded.data.as_deref(), Some(r#"{"a":1}"#));
        assert!(d.join("state.corrupt.json").exists());
        // Guardar de nuevo no sustituye la copia buena por el archivo dañado.
        save(&d, r#"{"a":3}"#).unwrap();
        assert_eq!(load(&d).source, "main");
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn keeps_a_copy_before_a_newer_revision() {
        let d = temp_dir("upgrade");
        save(&d, r#"{"version":1,"a":1}"#).unwrap();
        save(&d, r#"{"version":1,"revision":2}"#).unwrap();
        save(&d, r#"{"version":1,"revision":2,"a":3}"#).unwrap();
        save(&d, r#"{"version":1,"revision":2,"a":4}"#).unwrap();
        assert_eq!(fs::read_to_string(d.join("state.rev1.json")).unwrap(), r#"{"version":1,"a":1}"#);
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn preserves_the_current_file() {
        let d = temp_dir("preserve");
        preserve(&d).unwrap();
        save(&d, r#"{"a":1}"#).unwrap();
        preserve(&d).unwrap();
        let copies: Vec<_> = fs::read_dir(&d).unwrap().filter_map(|e| e.ok()).filter(|e| e.file_name().to_string_lossy().starts_with("state.preserved-")).collect();
        assert_eq!(copies.len(), 1);
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn rejects_invalid_data() {
        let d = temp_dir("invalid");
        save(&d, r#"{"a":1}"#).unwrap();
        assert!(save(&d, "no json").is_err());
        assert!(save(&d, "[1]").is_err());
        assert_eq!(load(&d).data.as_deref(), Some(r#"{"a":1}"#));
        fs::remove_dir_all(d).unwrap();
    }
}
