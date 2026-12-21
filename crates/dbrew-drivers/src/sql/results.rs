use std::collections::HashMap;

use dbrew_core::{QueryColumn, QueryResult};
use tokio::sync::Mutex;

use crate::DriverError;

/// The server session of every run that has not ended, by run id, so `stop_query` can cancel it.
pub(crate) struct Runs<Session>(Mutex<HashMap<String, Session>>);

impl<Session> Default for Runs<Session> {
    fn default() -> Self {
        Self(Mutex::default())
    }
}

impl<Session: Clone> Runs<Session> {
    pub(crate) async fn start(&self, run_id: &str, session: Session) {
        self.0.lock().await.insert(run_id.to_owned(), session);
    }

    pub(crate) async fn end(&self, run_id: &str) {
        self.0.lock().await.remove(run_id);
    }

    pub(crate) async fn session(&self, run_id: &str) -> Option<Session> {
        self.0.lock().await.get(run_id).cloned()
    }
}

/// The result of a run, built from what the server sends statement by statement: the rows of the
/// last statement that returned rows (at most `QueryResult::MAX_ROWS`), and the rows the other
/// statements affected. `Column` is the engine's own column type.
pub(crate) struct Results<Column> {
    columns: Vec<Column>,
    rows: Vec<Vec<Option<String>>>,
    truncated: bool,
    rows_affected: u64,
    returning_rows: bool,
}

impl<Column> Default for Results<Column> {
    fn default() -> Self {
        Self {
            columns: Vec::new(),
            rows: Vec::new(),
            truncated: false,
            rows_affected: 0,
            returning_rows: false,
        }
    }
}

impl<Column> Results<Column> {
    /// A statement ended. One that returned rows affected none.
    pub(crate) fn done(&mut self, rows_affected: u64) {
        if !self.returning_rows {
            self.rows_affected += rows_affected;
        }
        self.returning_rows = false;
    }

    /// A row of a statement, with its columns, which are asked for at the first row only. The
    /// rows over the limit are still read by the caller: stopping would cancel the statement and
    /// undo what it changed.
    pub(crate) fn row(
        &mut self,
        columns: impl FnOnce() -> Vec<Column>,
        values: impl FnOnce() -> Result<Vec<Option<String>>, DriverError>,
    ) -> Result<(), DriverError> {
        if !self.returning_rows {
            self.returning_rows = true;
            self.columns = columns();
            self.rows.clear();
            self.truncated = false;
        }
        if self.rows.len() < QueryResult::MAX_ROWS {
            self.rows.push(values()?);
        } else {
            self.truncated = true;
        }
        Ok(())
    }

    pub(crate) fn columns(&self) -> &[Column] {
        &self.columns
    }

    /// The columns of a statement that returned no rows, which did not say what they are.
    pub(crate) fn set_columns(&mut self, columns: Vec<Column>) {
        self.columns = columns;
    }

    pub(crate) fn into_result(self, columns: Vec<QueryColumn>) -> QueryResult {
        QueryResult {
            columns,
            rows: self.rows,
            truncated: self.truncated,
            rows_affected: u32::try_from(self.rows_affected).unwrap_or(u32::MAX),
        }
    }
}

#[cfg(test)]
mod tests {
    use dbrew_core::DataKind;

    use super::*;

    fn value(text: &str) -> Result<Vec<Option<String>>, DriverError> {
        Ok(vec![Some(text.to_owned())])
    }

    fn column(name: &str) -> QueryColumn {
        QueryColumn {
            name: name.to_owned(),
            data_type: String::new(),
            kind: DataKind::Other,
        }
    }

    #[test]
    fn keeps_the_rows_of_the_last_statement_that_returned_rows() {
        let mut results = Results::default();
        results.row(|| vec!["first"], || value("1")).unwrap();
        results.done(1);
        results.row(|| vec!["second"], || value("2")).unwrap();
        results.done(1);
        results.done(3);

        let columns = results.columns().iter().map(|name| column(name)).collect();
        let result = results.into_result(columns);

        assert_eq!(
            (
                result.columns[0].name.as_str(),
                result.rows,
                result.rows_affected
            ),
            ("second", vec![vec![Some("2".to_owned())]], 3)
        );
    }

    #[test]
    fn counts_the_rows_over_the_limit_as_cut_off() {
        let mut results = Results::default();
        for _ in 0..=QueryResult::MAX_ROWS {
            results.row(|| vec!["n"], || value("1")).unwrap();
        }

        let result = results.into_result(Vec::new());

        assert_eq!(
            (result.rows.len(), result.truncated),
            (QueryResult::MAX_ROWS, true)
        );
    }
}
