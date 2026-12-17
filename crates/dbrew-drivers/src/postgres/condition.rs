use crate::DriverError;

const SEMICOLON: &str = "A filter is one condition: remove the semicolon.";
const COMMENT: &str = "Comments are not allowed in a filter.";
const PARENTHESES: &str = "The parentheses in the filter do not match.";
const QUOTE: &str = "A quote in the filter is not closed.";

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

/// Checks that `sql` is a single condition, as written after `WHERE`: no second statement, no
/// comment that could hide the rest of the query and no parenthesis that closes the ones the
/// condition is wrapped in. What the condition says is left to the server.
pub(super) fn check(sql: &str) -> Result<(), DriverError> {
    let mut depth = 0_u32;
    let mut index = 0;
    let mut previous = [' ', ' '];
    while let Some(character) = sql[index..].chars().next() {
        let rest = &sql[index..];
        let after_word = is_word(previous[1]) || previous[1] == '$';
        let length = match character {
            '\'' => {
                let escapes = previous[1].eq_ignore_ascii_case(&'e') && !is_word(previous[0]);
                quoted(rest, '\'', escapes).ok_or(DriverError::InvalidFilter(QUOTE))?
            }
            '"' => quoted(rest, '"', false).ok_or(DriverError::InvalidFilter(QUOTE))?,
            '$' if !after_word => match dollar_tag(rest) {
                Some(tag) => {
                    let body = &rest[tag.len()..];
                    let end = body.find(tag).ok_or(DriverError::InvalidFilter(QUOTE))?;
                    tag.len() * 2 + end
                }
                None => 1,
            },
            ';' => return Err(DriverError::InvalidFilter(SEMICOLON)),
            '-' if rest.starts_with("--") => return Err(DriverError::InvalidFilter(COMMENT)),
            '/' if rest.starts_with("/*") => return Err(DriverError::InvalidFilter(COMMENT)),
            '(' => {
                depth += 1;
                1
            }
            ')' => {
                depth = depth
                    .checked_sub(1)
                    .ok_or(DriverError::InvalidFilter(PARENTHESES))?;
                1
            }
            other => other.len_utf8(),
        };
        previous = [previous[1], character];
        index += length;
    }
    if depth == 0 {
        Ok(())
    } else {
        Err(DriverError::InvalidFilter(PARENTHESES))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_conditions() {
        let conditions = [
            "",
            "id = 12 AND slug = 'hello-world'",
            "(status = 'paid' OR total > 100) AND NOT archived",
            "name = 'O''Brien; DROP TABLE x --'",
            "\"Weird; (Name\" IS NOT NULL",
            "note = E'it\\'s (fine'",
            "body = $$a ; ) -- b$$",
            "body = $tag$a $$ ; b$tag$ AND id = 1",
            "id IN (SELECT customer_id FROM orders WHERE total > 5)",
            "total - 1 > 0 AND total / 2 < 9",
            "amount$ > 1",
        ];

        for condition in conditions {
            assert_eq!(check(condition), Ok(()), "{condition}");
        }
    }

    #[test]
    fn refuses_anything_that_is_not_one_condition() {
        let cases = [
            ("id = 1; DROP TABLE customers", SEMICOLON),
            ("id = 1;", SEMICOLON),
            ("id = 1 -- AND paid", COMMENT),
            ("id = 1 /* paid */", COMMENT),
            ("id = 1) OR (true", PARENTHESES),
            ("(id = 1", PARENTHESES),
            ("name = 'open", QUOTE),
            ("\"open = 1", QUOTE),
            ("body = $$open", QUOTE),
            ("name = 'it\\'s; x'", SEMICOLON),
        ];

        for (condition, reason) in cases {
            assert_eq!(
                check(condition),
                Err(DriverError::InvalidFilter(reason)),
                "{condition}"
            );
        }
    }
}
