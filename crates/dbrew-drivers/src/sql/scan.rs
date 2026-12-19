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
}
