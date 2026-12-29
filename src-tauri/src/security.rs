//! Validación de todo lo que entra desde la interfaz o desde páginas web.

/// Solo http/https con host. Rechaza file:, javascript:, data:, etc.
pub fn web_url(input: &str) -> Option<url::Url> {
    let parsed = url::Url::parse(input.trim()).ok()?;
    let ok = matches!(parsed.scheme(), "http" | "https") && parsed.host_str().is_some();
    ok.then_some(parsed)
}

/// Hosts internos de Tauri: ninguna página externa debe navegar a ellos.
pub fn is_internal_host(input: &str) -> bool {
    url::Url::parse(input)
        .ok()
        .and_then(|u| u.host_str().map(str::to_ascii_lowercase))
        .is_some_and(|h| h == "tauri.localhost" || h == "ipc.localhost")
}

/// Proveedores de identidad que deben abrirse como popup real (conservan `window.opener`).
pub fn is_auth_host(input: &str) -> bool {
    const HOSTS: &[&str] = &[
        "accounts.google.com",
        "appleid.apple.com",
        "login.microsoftonline.com",
        "login.live.com",
        "auth.openai.com",
        "auth0.openai.com",
        "github.com",
    ];
    url::Url::parse(input)
        .ok()
        .and_then(|u| u.host_str().map(str::to_ascii_lowercase))
        .is_some_and(|h| HOSTS.contains(&h.as_str()))
}

/// Mismo sitio de forma aproximada (dos últimas etiquetas del host).
pub fn same_site(a: &str, b: &str) -> bool {
    fn site(s: &str) -> Option<String> {
        let u = url::Url::parse(s).ok()?;
        let h = u.host_str()?.to_ascii_lowercase();
        let mut parts: Vec<&str> = h.rsplit('.').take(2).collect();
        parts.reverse();
        Some(parts.join("."))
    }
    matches!((site(a), site(b)), (Some(x), Some(y)) if x == y)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_web_urls() {
        assert!(web_url("https://claude.ai/code/").is_some());
        assert!(web_url(" http://localhost:3000 ").is_some());
        for bad in ["file:///c:/x", "javascript:alert(1)", "data:text/html,x", "claude.ai", ""] {
            assert!(web_url(bad).is_none(), "{bad}");
        }
    }

    #[test]
    fn internal_and_auth_hosts() {
        assert!(is_internal_host("http://tauri.localhost/index.html"));
        assert!(!is_internal_host("https://claude.ai"));
        assert!(is_auth_host("https://accounts.google.com/o/oauth2"));
        assert!(!is_auth_host("https://accounts.google.com.evil.example/"));
    }

    #[test]
    fn site_comparison() {
        assert!(same_site("https://claude.ai/a", "https://www.claude.ai/b"));
        assert!(!same_site("https://claude.ai", "https://example.com"));
        assert!(!same_site("nada", "nada"));
    }
}
