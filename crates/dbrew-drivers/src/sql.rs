//! What every engine that speaks SQL through sqlx shares: the table pages and row changes of
//! D-035, the filter check of D-036, the result of a run of D-039 and the schema tree. An engine
//! only says how its SQL differs (`Dialect`) and reads its own catalog. Engines that do not speak
//! SQL implement `Driver` without any of this.

use std::fmt::Write;

use dbrew_core::ServerEndpoint;

use crate::DriverError;

pub(crate) mod access;
mod details;
mod names;
mod relation;
mod results;
mod scan;
pub(crate) mod structure;
mod tree;

pub(crate) use details::{
    DetailRow, ForeignKeyPart, IndexPart, Indexes, foreign_keys, table_details,
};
pub(crate) use names::{quote, split_table_id, take_quoted, unquote};
pub(crate) use relation::{Bind, Column, Encode, Relation};
pub(crate) use results::{Results, Runs};
#[cfg(test)]
pub(crate) use scan::cases as filter_cases;
pub(crate) use scan::{
    check_filter, checks, single_statement, unfiltered_writes, unwrapped, words,
};
pub(crate) use tree::{Catalog, tree};

/// How a quoted string treats a backslash.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Escapes {
    Never,
    Always,
    /// Only in a string written as `E'...'` (PostgreSQL).
    AfterE,
}

/// How the SQL of an engine differs where the shared code builds or reads SQL.
pub(crate) struct Dialect {
    /// The placeholder of the bound value at a position, counted from 1.
    pub placeholder: fn(usize) -> String,
    /// What follows `INSERT INTO table` to insert a row of defaults.
    pub default_row: &'static str,
    /// The characters that start a quoted string or name, and their escapes.
    pub quotes: &'static [(char, Escapes)],
    /// `$tag$...$tag$` strings (PostgreSQL).
    pub dollar_quotes: bool,
    /// `#` starts a comment (MySQL).
    pub hash_comments: bool,
}

impl From<sqlx::Error> for DriverError {
    fn from(error: sqlx::Error) -> Self {
        match error {
            sqlx::Error::Database(error) => DriverError::Database(error.message().to_owned()),
            other => DriverError::Database(other.to_string()),
        }
    }
}

/// True and false, as an engine without a type for them writes them.
pub(crate) fn truth_values() -> Vec<String> {
    vec!["1".to_owned(), "0".to_owned()]
}

/// Binary data as the grid shows it: hex digits after `0x`.
pub(crate) fn hex(bytes: &[u8]) -> String {
    let mut text = String::from("0x");
    for byte in bytes {
        let _ = write!(text, "{byte:02X}");
    }
    text
}

/// The hex digits of binary data written as `0xCAFE` or `CAFE`, for the engine to unhex.
pub(crate) fn binary(text: &str) -> Result<&str, DriverError> {
    let digits = text
        .strip_prefix("0x")
        .or_else(|| text.strip_prefix("0X"))
        .unwrap_or(text);
    if digits.len().is_multiple_of(2) && digits.chars().all(|digit| digit.is_ascii_hexdigit()) {
        Ok(digits)
    } else {
        Err(DriverError::InvalidChange(
            "binary data is written in hex, for example 0xCAFE",
        ))
    }
}

/// A connection error, with the address when the server could not be reached at all.
pub(crate) fn connect_error(error: sqlx::Error, server: &ServerEndpoint) -> DriverError {
    match error {
        sqlx::Error::Io(source) => DriverError::Unreachable {
            address: format!("{}:{}", server.host, server.port),
            reason: source.to_string(),
        },
        other => other.into(),
    }
}
