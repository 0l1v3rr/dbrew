use dbrew_core::QueryResult;
use serde_json::{Map, Value, json};

pub(crate) const DEFAULT_ROWS: usize = 100;
pub(crate) const MAX_ROWS: usize = 1000;
const MAX_VALUE_CHARS: usize = 2000;
const MAX_OUTPUT_CHARS: usize = 100_000;

pub(crate) struct ResultText {
    pub text: String,
    pub rows: usize,
    pub cut: bool,
}

fn cell(value: Option<&String>) -> Value {
    let Some(value) = value else {
        return Value::Null;
    };
    match value.char_indices().nth(MAX_VALUE_CHARS) {
        None => Value::String(value.clone()),
        Some((end, _)) => Value::String(format!(
            "{}... [cut: {} characters in total]",
            &value[..end],
            value.chars().count()
        )),
    }
}

/// A query result as JSON for an AI client, small enough for its context: at most `max_rows`
/// rows, long values cut, and no more rows once the text is long.
pub(crate) fn result_text(
    result: &QueryResult,
    max_rows: usize,
    with_affected: bool,
) -> ResultText {
    let mut rows = Vec::new();
    let mut size = 0;
    for row in result.rows.iter().take(max_rows) {
        let cells: Vec<Value> = row.iter().map(|value| cell(value.as_ref())).collect();
        size += cells
            .iter()
            .map(|cell| cell.as_str().map_or(4, str::len) + 3)
            .sum::<usize>();
        rows.push(Value::Array(cells));
        if size > MAX_OUTPUT_CHARS {
            break;
        }
    }
    let shown = rows.len();
    let cut = result.truncated || shown < result.rows.len();

    let mut output = Map::new();
    if with_affected {
        output.insert("rowsAffected".to_owned(), json!(result.rows_affected));
    }
    if !result.columns.is_empty() {
        let columns: Vec<&str> = result
            .columns
            .iter()
            .map(|column| column.name.as_str())
            .collect();
        output.insert("columns".to_owned(), json!(columns));
        output.insert("rows".to_owned(), Value::Array(rows));
        output.insert("rowCount".to_owned(), json!(shown));
        if cut {
            output.insert(
                "note".to_owned(),
                json!(format!(
                    "Only the first {shown} rows are shown. Narrow the query with WHERE, LIMIT or fewer columns to see the rest."
                )),
            );
        }
    }
    ResultText {
        text: Value::Object(output).to_string(),
        rows: shown,
        cut,
    }
}

#[cfg(test)]
mod tests {
    use dbrew_core::{DataKind, QueryColumn};

    use super::*;

    fn result(rows: Vec<Vec<Option<String>>>) -> QueryResult {
        QueryResult {
            columns: vec![QueryColumn {
                name: "name".to_owned(),
                data_type: "text".to_owned(),
                kind: DataKind::Text,
            }],
            rows,
            truncated: false,
            rows_affected: 0,
        }
    }

    fn parsed(text: &ResultText) -> Value {
        serde_json::from_str(&text.text).unwrap()
    }

    #[test]
    fn gives_the_rows_with_null_for_a_missing_value() {
        let rows = vec![vec![Some("Tea".to_owned())], vec![None]];

        let text = result_text(&result(rows), DEFAULT_ROWS, false);

        assert_eq!(
            parsed(&text),
            json!({ "columns": ["name"], "rows": [["Tea"], [null]], "rowCount": 2 })
        );
    }

    #[test]
    fn shows_no_more_rows_than_asked_for_and_says_so() {
        let rows = (0..5).map(|n| vec![Some(n.to_string())]).collect();

        let text = result_text(&result(rows), 2, false);

        let output = parsed(&text);
        assert_eq!(
            (
                &output["rows"],
                output["note"]
                    .as_str()
                    .map(|note| note.starts_with("Only the first 2 rows")),
                text.cut
            ),
            (&json!([["0"], ["1"]]), Some(true), true)
        );
    }

    #[test]
    fn cuts_a_long_value_and_says_how_long_it_was() {
        let long = "\u{e9}".repeat(MAX_VALUE_CHARS + 10);

        let text = result_text(&result(vec![vec![Some(long)]]), DEFAULT_ROWS, false);

        let output = parsed(&text);
        let value = output["rows"][0][0].as_str().unwrap();
        assert!(
            value.ends_with("... [cut: 2010 characters in total]")
                && value.chars().filter(|char| *char == '\u{e9}').count() == MAX_VALUE_CHARS,
            "{value}"
        );
    }

    #[test]
    fn stops_adding_rows_when_the_text_gets_long() {
        let wide = "x".repeat(MAX_VALUE_CHARS);
        let rows = (0..MAX_ROWS).map(|_| vec![Some(wide.clone())]).collect();

        let text = result_text(&result(rows), MAX_ROWS, false);

        assert!(
            text.cut && text.text.len() < 2 * MAX_OUTPUT_CHARS,
            "{}",
            text.rows
        );
    }

    #[test]
    fn a_change_reports_the_rows_it_affected_and_no_columns() {
        let done = QueryResult {
            columns: Vec::new(),
            rows: Vec::new(),
            truncated: false,
            rows_affected: 3,
        };

        let text = result_text(&done, DEFAULT_ROWS, true);

        assert_eq!(parsed(&text), json!({ "rowsAffected": 3 }));
    }
}
