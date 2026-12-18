use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use async_trait::async_trait;
use dbrew_core::McpApproval;
use tokio::sync::oneshot;

use crate::tools::{ApprovalRequest, Approver};

/// How long a change waits for the user before it counts as not approved.
pub const APPROVAL_TIMEOUT: Duration = Duration::from_secs(300);

struct Waiting {
    approval: McpApproval,
    answer: oneshot::Sender<bool>,
}

/// The changes that wait for the user. The app shows them and brings the answer back.
pub struct Approvals {
    waiting: Mutex<Vec<Waiting>>,
    next_id: AtomicU32,
    timeout: Duration,
    changed: Box<dyn Fn(bool) + Send + Sync>,
}

/// Takes the request off the list however the wait ends: answered, timed out, or the client
/// went away.
struct Listed<'a> {
    approvals: &'a Approvals,
    id: u32,
}

impl Drop for Listed<'_> {
    fn drop(&mut self) {
        if self.approvals.take(self.id).is_some() {
            (self.approvals.changed)(false);
        }
    }
}

impl Approvals {
    /// `changed` is called whenever the list changes, with `true` when a request was added.
    pub fn new(timeout: Duration, changed: impl Fn(bool) + Send + Sync + 'static) -> Self {
        Self {
            waiting: Mutex::default(),
            next_id: AtomicU32::new(1),
            timeout,
            changed: Box::new(changed),
        }
    }

    pub fn pending(&self) -> Vec<McpApproval> {
        self.lock()
            .iter()
            .map(|waiting| waiting.approval.clone())
            .collect()
    }

    /// The user's answer. One for a request that is gone does nothing.
    pub fn answer(&self, id: u32, approved: bool) {
        if let Some(waiting) = self.take(id) {
            let _ = waiting.answer.send(approved);
            (self.changed)(false);
        }
    }

    fn take(&self, id: u32) -> Option<Waiting> {
        let mut waiting = self.lock();
        let index = waiting.iter().position(|entry| entry.approval.id == id)?;
        Some(waiting.remove(index))
    }

    fn lock(&self) -> MutexGuard<'_, Vec<Waiting>> {
        self.waiting.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[async_trait]
impl Approver for Approvals {
    async fn approve(&self, request: ApprovalRequest) -> bool {
        let id = self.next_id.fetch_add(1, Ordering::Relaxed);
        let (answer, answered) = oneshot::channel();
        self.lock().push(Waiting {
            approval: McpApproval {
                id,
                connection_id: request.connection_id,
                connection: request.connection,
                client: request.client,
                sql: request.sql,
            },
            answer,
        });
        let _listed = Listed {
            approvals: self,
            id,
        };
        (self.changed)(true);
        matches!(
            tokio::time::timeout(self.timeout, answered).await,
            Ok(Ok(true))
        )
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;

    fn request() -> ApprovalRequest {
        ApprovalRequest {
            connection_id: "c1".to_owned(),
            connection: "Shop".to_owned(),
            client: Some("claude-code".to_owned()),
            sql: "DELETE FROM orders".to_owned(),
        }
    }

    fn approvals(timeout: Duration) -> Arc<Approvals> {
        Arc::new(Approvals::new(timeout, |_| ()))
    }

    /// Starts a request and waits until it is on the list.
    async fn ask(approvals: &Arc<Approvals>) -> (tokio::task::JoinHandle<bool>, McpApproval) {
        let asking = tokio::spawn({
            let approvals = Arc::clone(approvals);
            async move { approvals.approve(request()).await }
        });
        loop {
            if let Some(approval) = approvals.pending().pop() {
                return (asking, approval);
            }
            tokio::task::yield_now().await;
        }
    }

    #[tokio::test]
    async fn shows_the_change_that_waits_for_an_answer() {
        let approvals = approvals(APPROVAL_TIMEOUT);

        let (_asking, approval) = ask(&approvals).await;

        assert_eq!(
            (
                approval.connection.as_str(),
                approval.client.as_deref(),
                approval.sql.as_str()
            ),
            ("Shop", Some("claude-code"), "DELETE FROM orders")
        );
    }

    #[tokio::test]
    async fn passes_on_the_answer_of_the_user() {
        for answer in [true, false] {
            let approvals = approvals(APPROVAL_TIMEOUT);
            let (asking, approval) = ask(&approvals).await;

            approvals.answer(approval.id, answer);

            assert_eq!(asking.await.unwrap(), answer);
        }
    }

    #[tokio::test]
    async fn an_answered_change_no_longer_waits() {
        let approvals = approvals(APPROVAL_TIMEOUT);
        let (asking, approval) = ask(&approvals).await;

        approvals.answer(approval.id, true);
        asking.await.unwrap();

        assert!(approvals.pending().is_empty());
    }

    #[tokio::test]
    async fn a_change_nobody_answers_is_not_approved() {
        let approvals = approvals(Duration::from_millis(20));

        let approved = approvals.approve(request()).await;

        assert_eq!((approved, approvals.pending().len()), (false, 0));
    }

    #[tokio::test]
    async fn a_change_whose_client_went_away_no_longer_waits() {
        let approvals = approvals(APPROVAL_TIMEOUT);
        let (asking, _) = ask(&approvals).await;

        asking.abort();
        let _ = asking.await;

        assert!(approvals.pending().is_empty());
    }

    #[tokio::test]
    async fn tells_the_app_when_a_change_starts_to_wait() {
        let (told, mut added) = tokio::sync::mpsc::unbounded_channel();
        let approvals = Arc::new(Approvals::new(APPROVAL_TIMEOUT, move |new| {
            let _ = told.send(new);
        }));

        let (_asking, _) = ask(&approvals).await;

        assert_eq!(added.recv().await, Some(true));
    }
}
