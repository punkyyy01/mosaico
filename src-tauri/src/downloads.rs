//! Rutas de descarga seguras.

use std::path::{Path, PathBuf};

/// Elimina separadores y caracteres no válidos de un nombre sugerido por la web.
pub fn safe_file_name(name: &str) -> String {
    let base = name.rsplit(['\\', '/']).next().unwrap_or("");
    let cleaned: String = base
        .chars()
        .map(|c| if c.is_control() || "<>:\"|?*".contains(c) { '_' } else { c })
        .collect();
    let cleaned = cleaned.trim_matches([' ', '.']).to_string();
    if cleaned.is_empty() {
        "descarga".into()
    } else {
        cleaned
    }
}

/// Nunca sobrescribe: añade " (2)", " (3)"…
pub fn unique_path(dir: &Path, name: &str) -> PathBuf {
    let name = safe_file_name(name);
    let first = dir.join(&name);
    if !first.exists() {
        return first;
    }
    let path = Path::new(&name);
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("descarga");
    let ext = path.extension().and_then(|s| s.to_str());
    (2u32..)
        .map(|n| match ext {
            Some(ext) => dir.join(format!("{stem} ({n}).{ext}")),
            None => dir.join(format!("{stem} ({n})")),
        })
        .find(|p| !p.exists())
        .expect("sufijo libre")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes() {
        assert_eq!(safe_file_name("..\\..\\Windows\\a.txt"), "a.txt");
        assert_eq!(safe_file_name("a<b>?.png"), "a_b__.png");
        assert_eq!(safe_file_name(" .. "), "descarga");
    }

    #[test]
    fn never_overwrites() {
        let d = std::env::temp_dir().join(format!("mosaico-dl-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("a.txt"), "x").unwrap();
        assert_eq!(unique_path(&d, "a.txt"), d.join("a (2).txt"));
        std::fs::remove_dir_all(d).unwrap();
    }
}
