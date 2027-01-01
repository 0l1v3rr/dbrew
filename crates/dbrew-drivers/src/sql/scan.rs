use super::{Dialect, Escapes};
use crate::DriverError;

pub(crate) const SEMICOLON: &str = "A filter is one condition: remove the semicolon.";
pub(crate) const COMMENT: &str = "Comments are not allowed in a filter.";
const PARENTHESES: &str = "The parentheses in the filter do not match.";
pub(crate) const QUOTE: &str = "A quote in the filter is not closed.";

enum Token {
    Code(char),
    Comment,
    /// A string or quoted name that is not closed, which ends the scan.
    Unclosed,
}

fn is_word(character: char) -> bool {
    character.is_alphanumeric() || character == '_'
}

/// The tag of a dollar-quoted string that starts at `rest`, with both dollar signs.
fn dollar_tag(rest: &str) -> Option<&str> {
    let end = rest[1..].find('$')? + 2;
    let name = &rest[1..end - 1];
    let named =
        name.chars().all(is_word) && !name.starts_with(|first: char| first.is_ascii_digit());
    named.then(|| &rest[..end])
}

/// The length of the quoted text at the start of `rest`, with its quotes. A doubled quote, or a
/// backslash before any character when `backslash` is on, does not end it.
fn quoted(rest: &str, quote: char, backslash: bool) -> Option<usize> {
    let mut characters = rest.char_indices().skip(1).peekable();
    while let Some((index, character)) = characters.next() {
        if backslash && character == '\\' {
            characters.next();
        } else if character == quote {
            if characters.peek().is_some_and(|(_, next)| *next == quote) {
                characters.next();
            } else {
                return Some(index + quote.len_utf8());
            }
        }
    }
    None
}

/// The length of the comment at the start of `rest`, with what ends it.
fn comment(rest: &str) -> usize {
    if rest.starts_with("/*") {
        rest.find("*/").map_or(rest.len(), |end| end + 2)
    } else {
        rest.find('\n').unwrap_or(rest.len())
    }
}

/// The SQL outside strings, quoted names and comments, with the position of each character.
fn tokens(sql: &str, dialect: &Dialect) -> Vec<(usize, Token)> {
    let mut found = Vec::new();
    let mut index = 0;
    let mut previous = [' ', ' '];
    while let Some(character) = sql[index..].chars().next() {
        let rest = &sql[index..];
        let after_word = is_word(previous[1]) || previous[1] == '$';
        let quote = dialect.quotes.iter().find(|(quote, _)| *quote == character);
        let length = if let Some((_, escapes)) = quote {
            let backslash = match escapes {
                Escapes::Never => false,
                Escapes::Always => true,
                Escapes::AfterE => previous[1].eq_ignore_ascii_case(&'e') && !is_word(previous[0]),
            };
            quoted(rest, character, backslash)
        } else {
            match character {
                '$' if dialect.dollar_quotes && !after_word => match dollar_tag(rest) {
                    Some(tag) => rest[tag.len()..].find(tag).map(|end| tag.len() * 2 + end),
                    None => {
                        found.push((index, Token::Code('$')));
                        Some(1)
                    }
                },
                '#' if dialect.hash_comments => {
                    found.push((index, Token::Comment));
                    Some(comment(rest))
                }
                '-' | '/' if rest.starts_with("--") || rest.starts_with("/*") => {
                    found.push((index, Token::Comment));
                    Some(comment(rest))
                }
                other => {
                    found.push((index, Token::Code(other)));
                    Some(other.len_utf8())
                }
            }
        };
        let Some(length) = length else {
            found.push((index, Token::Unclosed));
            break;
        };
        previous = [previous[1], character];
        index += length;
    }
    found
}

/// Checks that `filter` is a single condition, as written after `WHERE`: no second statement, no
/// comment that could hide the rest of the query and no parenthesis that closes the ones the
/// condition is wrapped in. What the condition says is left to the server.
pub(crate) fn check_filter(filter: &str, dialect: &Dialect) -> Result<(), DriverError> {
    let mut depth = 0_u32;
    for (_, token) in tokens(filter, dialect) {
        match token {
            Token::Comment => return Err(DriverError::InvalidFilter(COMMENT)),
            Token::Unclosed => return Err(DriverError::InvalidFilter(QUOTE)),
            Token::Code(';') => return Err(DriverError::InvalidFilter(SEMICOLON)),
            Token::Code('(') => depth += 1,
            Token::Code(')') => {
                depth = depth
                    .checked_sub(1)
                    .ok_or(DriverError::InvalidFilter(PARENTHESES))?;
            }
            Token::Code(_) => {}
        }
    }
    if depth == 0 {
        Ok(())
    } else {
        Err(DriverError::InvalidFilter(PARENTHESES))
    }
}

/// The one statement in `sql`, without the semicolon after it. A second statement is refused.
/// SQL the scan cannot read is returned as it is, for the server to judge.
pub(crate) fn single_statement<'a>(
    sql: &'a str,
    dialect: &Dialect,
) -> Result<&'a str, DriverError> {
    let tokens = tokens(sql, dialect);
    if tokens
        .iter()
        .any(|(_, token)| matches!(token, Token::Unclosed))
    {
        return Ok(sql);
    }
    let Some(end) = tokens
        .iter()
        .find_map(|(index, token)| matches!(token, Token::Code(';')).then_some(*index))
    else {
        return Ok(sql);
    };
    let more = tokens.iter().any(|(index, token)| {
        *index > end
            && matches!(token, Token::Code(character) if !character.is_whitespace() && *character != ';')
    });
    if more {
        Err(DriverError::SeveralStatements)
    } else {
        Ok(&sql[..end])
    }
}

enum Part {
    /// In upper case.
    Word(String),
    Mark(char),
}

/// The words and marks outside strings, quoted names and comments, with their positions.
fn parts(sql: &str, tokens: &[(usize, Token)]) -> Vec<(usize, Part)> {
    let mut parts = Vec::new();
    let mut codes = tokens
        .iter()
        .filter_map(|(index, token)| match token {
            Token::Code(character) => Some((*index, *character)),
            Token::Comment | Token::Unclosed => None,
        })
        .peekable();
    while let Some((start, character)) = codes.next() {
        if character.is_whitespace() {
            continue;
        }
        if !is_word(character) {
            parts.push((start, Part::Mark(character)));
            continue;
        }
        let mut end = start + character.len_utf8();
        while let Some((index, next)) =
            codes.next_if(|(index, next)| *index == end && is_word(*next))
        {
            end = index + next.len_utf8();
        }
        parts.push((start, Part::Word(sql[start..end].to_ascii_uppercase())));
    }
    parts
}

/// The words outside strings, quoted names and comments, in upper case.
pub(crate) fn words(sql: &str, dialect: &Dialect) -> Vec<String> {
    parts(sql, &tokens(sql, dialect))
        .into_iter()
        .filter_map(|(_, part)| match part {
            Part::Word(word) => Some(word),
            Part::Mark(_) => None,
        })
        .collect()
}

/// What a statement, or the part of one in parentheses, does.
#[derive(Clone, Copy, PartialEq)]
enum Verb {
    Unknown,
    /// After `WITH`, until the word that says what the statement does.
    With,
    Write,
    Filtered,
    Other,
}

impl Verb {
    fn after(self, word: &str) -> Self {
        match (self, word) {
            (Self::Unknown | Self::With, "UPDATE" | "DELETE") => Self::Write,
            (Self::Unknown, "WITH") => Self::With,
            (Self::With, "SELECT" | "INSERT" | "REPLACE" | "MERGE" | "VALUES")
            | (Self::Unknown, _) => Self::Other,
            (Self::Write, "WHERE") => Self::Filtered,
            _ => self,
        }
    }
}

/// The statements in `sql` with an `UPDATE` or a `DELETE` that has no `WHERE` of its own. SQL the
/// scan cannot read gives none: the server judges it.
pub(crate) fn unfiltered_writes(sql: &str, dialect: &Dialect) -> Vec<String> {
    let tokens = tokens(sql, dialect);
    if tokens
        .iter()
        .any(|(_, token)| matches!(token, Token::Unclosed))
    {
        return Vec::new();
    }
    let mut found = Vec::new();
    let mut start = None;
    let mut unfiltered = false;
    let mut outer = Vec::new();
    let mut verb = Verb::Unknown;
    let end = (sql.len(), Part::Mark(';'));
    for (index, part) in parts(sql, &tokens).into_iter().chain([end]) {
        match part {
            Part::Mark(';') => {
                unfiltered |= verb == Verb::Write || outer.contains(&Verb::Write);
                if let Some(start) = start.take().filter(|_| unfiltered) {
                    found.push(sql[start..index].trim_end().to_owned());
                }
                unfiltered = false;
                outer.clear();
                verb = Verb::Unknown;
                continue;
            }
            Part::Mark('(') => outer.push(std::mem::replace(&mut verb, Verb::Unknown)),
            Part::Mark(')') => {
                unfiltered |= verb == Verb::Write;
                verb = outer.pop().unwrap_or(Verb::Other);
            }
            Part::Mark(_) => {}
            Part::Word(word) => verb = verb.after(&word),
        }
        start.get_or_insert(index);
    }
    found
}

/// Where the parenthesis at `open` closes.
fn closing(tokens: &[(usize, Token)], open: usize) -> Option<usize> {
    let mut depth = 0_u32;
    for (index, token) in tokens.iter().filter(|(index, _)| *index >= open) {
        match token {
            Token::Code('(') => depth += 1,
            Token::Code(')') => {
                depth = depth.checked_sub(1)?;
                if depth == 0 {
                    return Some(*index);
                }
            }
            _ => {}
        }
    }
    None
}

/// The expression without the parentheses around all of it, if it has any.
pub(crate) fn unwrapped<'a>(sql: &'a str, dialect: &Dialect) -> &'a str {
    let sql = sql.trim();
    let wrapped = sql.starts_with('(')
        && closing(&tokens(sql, dialect), 0) == Some(sql.len().wrapping_sub(1));
    if wrapped { &sql[1..sql.len() - 1] } else { sql }
}

/// The checks in a `CREATE TABLE` statement, each with its name when it has one, for an engine
/// that keeps them nowhere else.
pub(crate) fn checks(sql: &str, dialect: &Dialect) -> Vec<(Option<String>, String)> {
    const CHECK: &str = "check";
    let tokens = tokens(sql, dialect);
    tokens
        .iter()
        .filter(|(_, token)| matches!(token, Token::Code('c' | 'C')))
        .filter_map(|(index, _)| {
            let after = sql.get(index + CHECK.len()..)?;
            let is_check = sql[*index..index + CHECK.len()].eq_ignore_ascii_case(CHECK)
                && !sql[..*index].ends_with(is_word)
                && after.trim_start().starts_with('(');
            if !is_check {
                return None;
            }
            let open = sql.len() - after.trim_start().len();
            let close = closing(&tokens, open)?;
            let condition = sql[open + 1..close].trim().to_owned();
            Some((constraint_name(&sql[..*index], dialect), condition))
        })
        .collect()
}

/// The name in `CONSTRAINT name` at the end of the SQL.
fn constraint_name(before: &str, dialect: &Dialect) -> Option<String> {
    const CONSTRAINT: &str = "constraint";
    let start = before.to_ascii_lowercase().rfind(CONSTRAINT)? + CONSTRAINT.len();
    let name = before[start..].trim();
    match name.chars().next()? {
        '[' => name[1..].strip_suffix(']').map(str::to_owned),
        mark if dialect.quotes.iter().any(|(quote, _)| *quote == mark) => {
            super::names::unquote(name, mark)
        }
        _ => name.chars().all(is_word).then(|| name.to_owned()),
    }
}

/// The filter cases every dialect must get right, for the tests of each engine.
#[cfg(test)]
pub(crate) mod cases {
    use super::*;

    pub(crate) fn accepts(dialect: &Dialect, conditions: &[&str]) {
        let common = [
            "",
            "id = 12 AND slug = 'hello-world'",
            "(status = 'paid' OR total > 100) AND NOT archived",
            "name = 'O''Brien; DROP TABLE x --'",
            "id IN (SELECT customer_id FROM orders WHERE total > 5)",
            "total - 1 > 0 AND total / 2 < 9",
        ];
        for condition in common.iter().chain(conditions) {
            assert_eq!(check_filter(condition, dialect), Ok(()), "{condition}");
        }
    }

    pub(crate) fn refuses(dialect: &Dialect, cases: &[(&str, &'static str)]) {
        let common = [
            ("id = 1; DROP TABLE customers", SEMICOLON),
            ("id = 1;", SEMICOLON),
            ("id = 1 -- AND paid", COMMENT),
            ("id = 1 /* paid */", COMMENT),
            ("id = 1) OR (true", PARENTHESES),
            ("(id = 1", PARENTHESES),
            ("name = 'open", QUOTE),
        ];
        for (condition, reason) in common.iter().chain(cases) {
            assert_eq!(
                check_filter(condition, dialect),
                Err(DriverError::InvalidFilter(reason)),
                "{condition}"
            );
        }
    }

    pub(crate) use super::{COMMENT, QUOTE, SEMICOLON};
}

#[cfg(test)]
mod tests {
    use super::*;

    const PLAIN: Dialect = Dialect {
        placeholder: |_| "?".to_owned(),
        default_row: "DEFAULT VALUES",
        quotes: &[('\'', Escapes::Never), ('"', Escapes::Never)],
        dollar_quotes: false,
        hash_comments: false,
    };

    #[test]
    fn takes_the_one_statement_without_its_semicolon() {
        let cases = [
            ("SELECT 1", "SELECT 1"),
            ("SELECT 1;", "SELECT 1"),
            ("SELECT 1 ;\n  ;", "SELECT 1 "),
            ("SELECT 1; -- done", "SELECT 1"),
            ("SELECT ';' AS \"a;b\"", "SELECT ';' AS \"a;b\""),
            ("SELECT 'open; DELETE", "SELECT 'open; DELETE"),
        ];

        for (sql, expected) in cases {
            assert_eq!(single_statement(sql, &PLAIN), Ok(expected), "{sql}");
        }
    }

    #[test]
    fn refuses_a_second_statement() {
        let cases = [
            "COMMIT; DELETE FROM categories",
            "SELECT 1;DELETE FROM categories",
            "SELECT 1; /* x */ SET TRANSACTION READ WRITE",
        ];

        for sql in cases {
            assert_eq!(
                single_statement(sql, &PLAIN),
                Err(DriverError::SeveralStatements),
                "{sql}"
            );
        }
    }

    #[test]
    fn checks_a_filter_by_the_common_rules() {
        cases::accepts(&PLAIN, &[]);
        cases::refuses(&PLAIN, &[]);
    }

    #[test]
    fn splits_sql_into_words_without_strings_names_and_comments() {
        let sql = "create trigger \"the after\" -- after\n on t1(a_b) 'x' when";

        assert_eq!(
            words(sql, &PLAIN),
            ["CREATE", "TRIGGER", "ON", "T1", "A_B", "WHEN"]
        );
    }

    #[test]
    fn finds_an_update_or_delete_without_a_where_of_its_own() {
        let cases = [
            "DELETE FROM orders",
            "update orders set paid = true",
            "DELETE FROM orders -- WHERE id = 7",
            "DELETE FROM orders /* WHERE id = 7 */",
            "UPDATE orders SET note = 'WHERE id = 7'",
            "UPDATE \"where\" SET a = 1",
            "UPDATE orders SET total = (SELECT max(total) FROM items WHERE paid)",
            "WITH old AS (SELECT id FROM orders WHERE paid) DELETE FROM orders",
            "WITH gone AS (DELETE FROM orders RETURNING id) SELECT id FROM gone WHERE id > 1",
            "WITH RECURSIVE a AS (SELECT 1), b(x) AS (SELECT 2) UPDATE orders SET paid = true",
        ];

        for sql in cases {
            assert_eq!(unfiltered_writes(sql, &PLAIN), [sql], "{sql}");
        }
    }

    #[test]
    fn leaves_other_statements_alone() {
        let cases = [
            "",
            "SELECT 1",
            "DELETE FROM orders WHERE id = 7",
            "delete from orders\n\nwhere id = 7",
            "UPDATE orders SET paid = true WHERE false",
            "SELECT id FROM orders FOR UPDATE",
            "INSERT INTO t VALUES (1) ON CONFLICT (id) DO UPDATE SET a = 2",
            "INSERT INTO t VALUES (1) ON DUPLICATE KEY UPDATE a = 2",
            "CREATE TABLE t (a INT REFERENCES o (id) ON DELETE CASCADE ON UPDATE CASCADE)",
            "GRANT UPDATE, DELETE ON orders TO app",
            "WITH old AS (SELECT 1) DELETE FROM orders USING old WHERE orders.id = old.id",
            "SELECT 'DELETE FROM orders'",
            "-- DELETE FROM orders",
            "DELETE FROM orders WHERE note = 'open",
        ];

        for sql in cases {
            assert!(unfiltered_writes(sql, &PLAIN).is_empty(), "{sql}");
        }
    }

    #[test]
    fn names_only_the_statements_without_a_where() {
        let sql = "-- cleanup\nDELETE FROM a; DELETE FROM b WHERE id = 1;\nUPDATE c SET d = ';' ;";

        assert_eq!(
            unfiltered_writes(sql, &PLAIN),
            ["DELETE FROM a", "UPDATE c SET d = ';'"]
        );
    }

    #[test]
    fn takes_off_only_the_parentheses_around_everything() {
        let cases = [
            ("(a > 0)", "a > 0"),
            ("((a) or (b))", "(a) or (b)"),
            ("(a) or (b)", "(a) or (b)"),
            ("(a = ')')", "a = ')'"),
            ("a > 0", "a > 0"),
            ("", ""),
        ];

        for (sql, expected) in cases {
            assert_eq!(unwrapped(sql, &PLAIN), expected, "{sql}");
        }
    }

    #[test]
    fn finds_the_checks_of_a_table_and_nothing_that_only_looks_like_one() {
        let sql = "CREATE TABLE t (
            a TEXT CHECK (length(a) = 2), -- check (nothing)
            \"check (b)\" TEXT DEFAULT 'check (c)',
            checked INTEGER, recheck INTEGER,
            CONSTRAINT positive CHECK(a > ')' AND (a < 'z')),
            CONSTRAINT \"two words\" check ( checked IN (0, 1) )
        )";

        let found = checks(sql, &PLAIN);

        assert_eq!(
            found,
            [
                (None, "length(a) = 2".to_owned()),
                (
                    Some("positive".to_owned()),
                    "a > ')' AND (a < 'z')".to_owned()
                ),
                (Some("two words".to_owned()), "checked IN (0, 1)".to_owned()),
            ]
        );
    }
}
