//! Nombre canónico de un atajo ("Ctrl+Shift+T") a partir de una tecla virtual.
//! Debe coincidir con `src/lib/core/shortcuts.ts`.

pub fn key_name(vk: u32) -> Option<String> {
    let name = match vk {
        0x30..=0x39 | 0x41..=0x5A => char::from_u32(vk)?.to_string(),
        0x70..=0x7B => format!("F{}", vk - 0x6F),
        0x09 => "Tab".into(),
        0x0D => "Enter".into(),
        0x20 => "Space".into(),
        0x21 => "PageUp".into(),
        0x22 => "PageDown".into(),
        0x23 => "End".into(),
        0x24 => "Home".into(),
        0x25 => "Left".into(),
        0x26 => "Up".into(),
        0x27 => "Right".into(),
        0x28 => "Down".into(),
        0xBC => "Comma".into(),
        0xBE => "Period".into(),
        _ => return None,
    };
    Some(name)
}

pub fn combo(vk: u32, ctrl: bool, shift: bool, alt: bool) -> Option<String> {
    let mut out = String::new();
    for (on, label) in [(ctrl, "Ctrl+"), (alt, "Alt+"), (shift, "Shift+")] {
        if on {
            out.push_str(label);
        }
    }
    out.push_str(&key_name(vk)?);
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn combos() {
        assert_eq!(combo(0x54, true, true, false).as_deref(), Some("Ctrl+Shift+T"));
        assert_eq!(combo(0x09, true, false, false).as_deref(), Some("Ctrl+Tab"));
        assert_eq!(combo(0x75, false, false, false).as_deref(), Some("F6"));
        assert_eq!(combo(0xBC, true, false, false).as_deref(), Some("Ctrl+Comma"));
        assert_eq!(combo(0x10, false, true, false), None);
    }
}
