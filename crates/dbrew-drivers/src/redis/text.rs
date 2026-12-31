//! Redis names and values are bytes. This is how they become text and, for names, bytes again
//! (D-056).

use std::fmt::Write;

use crate::DriverError;

const INVALID_NAME: DriverError = DriverError::InvalidFilter(
    "a backslash in a key name is written as \\\\ or as \\x and two digits",
);

/// Bytes as text that leads back to the same bytes.
pub(super) fn escape(bytes: &[u8]) -> String {
    let mut text = String::with_capacity(bytes.len());
    for chunk in bytes.utf8_chunks() {
        for char in chunk.valid().chars() {
            match char {
                '\\' => text.push_str("\\\\"),
                char if char.is_ascii_control() => {
                    let _ = write!(text, "\\x{:02x}", u32::from(char));
                }
                char => text.push(char),
            }
        }
        for byte in chunk.invalid() {
            let _ = write!(text, "\\x{byte:02x}");
        }
    }
    text
}

pub(super) fn unescape(text: &str) -> Result<Vec<u8>, DriverError> {
    let mut bytes = Vec::with_capacity(text.len());
    let mut rest = text;
    while let Some((plain, escaped)) = rest.split_once('\\') {
        bytes.extend_from_slice(plain.as_bytes());
        rest = if let Some(after) = escaped.strip_prefix('\\') {
            bytes.push(b'\\');
            after
        } else {
            let digits = escaped
                .strip_prefix('x')
                .and_then(|digits| digits.get(..2))
                .filter(|digits| digits.bytes().all(|digit| digit.is_ascii_hexdigit()))
                .ok_or(INVALID_NAME)?;
            bytes.push(u8::from_str_radix(digits, 16).map_err(|_| INVALID_NAME)?);
            &escaped[3..]
        };
    }
    bytes.extend_from_slice(rest.as_bytes());
    Ok(bytes)
}

/// A word of a command, quoted as in `redis-cli` only when it has to be.
pub(super) fn quote(word: &[u8]) -> String {
    let plain = |char: char| {
        !char.is_whitespace() && !char.is_control() && !matches!(char, '"' | '\'' | '\\' | '#')
    };
    if let Ok(text) = std::str::from_utf8(word)
        && !text.is_empty()
        && text.chars().all(plain)
    {
        return text.to_owned();
    }
    let mut quoted = String::from("\"");
    for chunk in word.utf8_chunks() {
        for char in chunk.valid().chars() {
            match char {
                '"' => quoted.push_str("\\\""),
                '\\' => quoted.push_str("\\\\"),
                '\n' => quoted.push_str("\\n"),
                '\r' => quoted.push_str("\\r"),
                '\t' => quoted.push_str("\\t"),
                char if char.is_ascii_control() => {
                    let _ = write!(quoted, "\\x{:02x}", u32::from(char));
                }
                char => quoted.push(char),
            }
        }
        for byte in chunk.invalid() {
            let _ = write!(quoted, "\\x{byte:02x}");
        }
    }
    quoted.push('"');
    quoted
}

/// A value to read: text as it is, and escaped when it is not UTF-8.
pub(super) fn value_text(bytes: Vec<u8>) -> String {
    String::from_utf8(bytes).unwrap_or_else(|error| escape(error.as_bytes()))
}

/// The start of a value that was cut at a byte, which may be in the middle of a character.
pub(super) fn cut_text(mut bytes: Vec<u8>) -> String {
    if let Err(error) = std::str::from_utf8(&bytes)
        && error.error_len().is_none()
    {
        bytes.truncate(error.valid_up_to());
    }
    value_text(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_name_leads_back_to_its_bytes() {
        let cases: [(&[u8], &str); 6] = [
            (b"shop:cart:1", "shop:cart:1"),
            ("shop:ключ:🔑".as_bytes(), "shop:ключ:🔑"),
            (b"key:\x00\xff", "key:\\x00\\xff"),
            (b"C:\\temp", "C:\\\\temp"),
            (b"\\xff", "\\\\xff"),
            (b"", ""),
        ];
        for (bytes, text) in cases {
            assert_eq!(escape(bytes), text);
            assert_eq!(unescape(text).unwrap(), bytes);
        }
    }

    #[test]
    fn refuses_a_name_with_a_broken_escape() {
        for text in ["\\", "a\\b", "\\x", "\\xf", "\\xzz", "\\x+1", "\\x\u{e1}"] {
            assert_eq!(unescape(text), Err(INVALID_NAME), "{text}");
        }
    }

    #[test]
    fn shows_text_as_it_is_and_escapes_other_values() {
        assert_eq!(
            value_text(b"{\"path\": \"C:\\\\\"}\n".to_vec()),
            "{\"path\": \"C:\\\\\"}\n"
        );
        assert_eq!(value_text(b"\x00\xffok".to_vec()), "\\x00\\xffok");
    }

    #[test]
    fn a_cut_value_loses_only_the_character_it_was_cut_in() {
        assert_eq!(cut_text("abé".as_bytes()[..3].to_vec()), "ab");
        assert_eq!(cut_text(b"\xffab".to_vec()), "\\xffab");
    }
}
