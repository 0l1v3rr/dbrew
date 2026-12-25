use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use async_trait::async_trait;
use dbrew_core::{McpApproval, McpConnectionDraft, McpDiagram, McpDrawing};
use tokio::sync::oneshot;

use crate::tools::{AppUi, ApprovalRequest, DiagramRequest, DraftAnswer, DraftRequest, McpError};

/// How long a question waits for the user: a change then counts as not approved.
pub const APPROVAL_TIMEOUT: Duration = Duration::from_secs(300);

/// How long the UI may take to draw a diagram.
const DRAWING_TIMEOUT: Duration = Duration::from_secs(30);

/// What the app has to know about.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum McpEvent {
    /// What waits for the UI is something else now. `ask_user` is true for a new question only
    /// the user can answer.
    WaitingChanged { ask_user: bool },
    /// An AI client changed a project or added a connection.
    WorkspaceChanged,
}

type Notify = Arc<dyn Fn(McpEvent) + Send + Sync>;

struct Waiting<Q, A> {
    id: u32,
    question: Q,
    answer: oneshot::Sender<A>,
}

/// The questions of one kind that wait for the UI. It shows them to the user, or answers them
/// itself, and brings the answer back.
struct Questions<Q, A> {
    waiting: Mutex<Vec<Waiting<Q, A>>>,
    next_id: AtomicU32,
    timeout: Duration,
    /// The user answers, not the UI on its own.
    for_user: bool,
    notify: Notify,
}

/// Takes the question off the list however the wait ends: answered, timed out, or the client
/// went away.
struct Listed<'a, Q, A> {
    questions: &'a Questions<Q, A>,
    id: u32,
}

impl<Q, A> Drop for Listed<'_, Q, A> {
    fn drop(&mut self) {
        if self.questions.take(self.id).is_some() {
            (self.questions.notify)(McpEvent::WaitingChanged { ask_user: false });
        }
    }
}

impl<Q, A> Questions<Q, A> {
    fn new(timeout: Duration, for_user: bool, notify: Notify) -> Self {
        Self {
            waiting: Mutex::default(),
            next_id: AtomicU32::new(1),
            timeout,
            for_user,
            notify,
        }
    }

    fn pending(&self) -> Vec<Q>
    where
        Q: Clone,
    {
        self.lock()
            .iter()
            .map(|waiting| waiting.question.clone())
            .collect()
    }

    /// One for a question that is gone does nothing.
    fn answer(&self, id: u32, answer: A) {
        if let Some(waiting) = self.take(id) {
            let _ = waiting.answer.send(answer);
            (self.notify)(McpEvent::WaitingChanged { ask_user: false });
        }
    }

    /// `None` when nobody answered in time.
    async fn ask(&self, question: impl FnOnce(u32) -> Q) -> Option<A> {
        let id = self.next_id.fetch_add(1, Ordering::Relaxed);
        let (answer, answered) = oneshot::channel();
        self.lock().push(Waiting {
            id,
            question: question(id),
            answer,
        });
        let _listed = Listed {
            questions: self,
            id,
        };
        (self.notify)(McpEvent::WaitingChanged {
            ask_user: self.for_user,
        });
        tokio::time::timeout(self.timeout, answered)
            .await
            .ok()?
            .ok()
    }

    fn take(&self, id: u32) -> Option<Waiting<Q, A>> {
        let mut waiting = self.lock();
        let index = waiting.iter().position(|entry| entry.id == id)?;
        Some(waiting.remove(index))
    }

    fn lock(&self) -> MutexGuard<'_, Vec<Waiting<Q, A>>> {
        self.waiting.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// What waits for the user, changes on production to approve and connections to save, and for
/// the UI, diagrams to draw.
pub struct Approvals {
    changes: Questions<McpApproval, bool>,
    drafts: Questions<McpConnectionDraft, DraftAnswer>,
    diagrams: Questions<McpDiagram, Option<McpDrawing>>,
    notify: Notify,
}

impl Approvals {
    pub fn new(timeout: Duration, notify: impl Fn(McpEvent) + Send + Sync + 'static) -> Self {
        let notify: Notify = Arc::new(notify);
        Self {
            changes: Questions::new(timeout, true, Arc::clone(&notify)),
            drafts: Questions::new(timeout, true, Arc::clone(&notify)),
            diagrams: Questions::new(DRAWING_TIMEOUT, false, Arc::clone(&notify)),
            notify,
        }
    }

    pub fn pending(&self) -> Vec<McpApproval> {
        self.changes.pending()
    }

    pub fn answer(&self, id: u32, approved: bool) {
        self.changes.answer(id, approved);
    }

    pub fn drafts(&self) -> Vec<McpConnectionDraft> {
        self.drafts.pending()
    }

    /// `saved` is the id of the connection the user saved, or `None` when they closed the form.
    pub fn answer_draft(&self, id: u32, saved: Option<String>) {
        let answer = saved.map_or(DraftAnswer::Closed, DraftAnswer::Saved);
        self.drafts.answer(id, answer);
    }

    pub fn diagrams(&self) -> Vec<McpDiagram> {
        self.diagrams.pending()
    }

    /// `drawing` is `None` when the UI could not draw the diagram.
    pub fn answer_diagram(&self, id: u32, drawing: Option<McpDrawing>) {
        self.diagrams.answer(id, drawing);
    }
}

#[async_trait]
impl AppUi for Approvals {
    async fn approve(&self, request: ApprovalRequest) -> bool {
        self.changes
            .ask(|id| McpApproval {
                id,
                connection_id: request.connection_id,
                connection: request.connection,
                client: request.client,
                sql: request.sql,
            })
            .await
            .unwrap_or(false)
    }

    async fn save_connection(&self, request: DraftRequest) -> DraftAnswer {
        self.drafts
            .ask(|id| McpConnectionDraft {
                id,
                client: request.client,
                connection_id: request.connection_id,
                connection: request.connection,
                changes: request.changes,
            })
            .await
            .unwrap_or(DraftAnswer::NoAnswer)
    }

    async fn draw_diagram(&self, request: DiagramRequest) -> Result<McpDrawing, McpError> {
        self.diagrams
            .ask(|id| McpDiagram {
                id,
                connection_id: request.connection_id,
                schema: request.schema,
                keys: request.keys,
                details: request.details,
                all_tables: request.all_tables,
                keys_only: request.keys_only,
            })
            .await
            .ok_or(McpError::DrawingTimeout)?
            .ok_or(McpError::NotDrawn)
    }

    fn workspace_changed(&self) {
        (self.notify)(McpEvent::WorkspaceChanged);
    }
}

#[cfg(test)]
mod tests {
    use dbrew_core::Engine;

    use super::*;
    use crate::connection_draft::{ConnectionFields, new_connection};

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

        assert_eq!(
            added.recv().await,
            Some(McpEvent::WaitingChanged { ask_user: true })
        );
    }

    fn draft() -> DraftRequest {
        let fields = ConnectionFields {
            host: Some("db.internal".to_owned()),
            ..ConnectionFields::default()
        };
        DraftRequest {
            client: Some("claude-code".to_owned()),
            connection_id: None,
            connection: new_connection(Engine::Postgres, fields).unwrap(),
            changes: Vec::new(),
        }
    }

    #[tokio::test]
    async fn passes_on_what_the_user_did_with_a_connection() {
        let cases = [
            (Some("c1".to_owned()), DraftAnswer::Saved("c1".to_owned())),
            (None, DraftAnswer::Closed),
        ];
        for (saved, expected) in cases {
            let approvals = approvals(APPROVAL_TIMEOUT);
            let asking = tokio::spawn({
                let approvals = Arc::clone(&approvals);
                async move { approvals.save_connection(draft()).await }
            });
            let waiting = loop {
                if let Some(waiting) = approvals.drafts().pop() {
                    break waiting;
                }
                tokio::task::yield_now().await;
            };

            approvals.answer_draft(waiting.id, saved);

            assert_eq!(asking.await.unwrap(), expected);
        }
    }

    #[tokio::test]
    async fn a_diagram_is_drawn_without_asking_the_user() {
        let (told, mut events) = tokio::sync::mpsc::unbounded_channel();
        let approvals = Arc::new(Approvals::new(APPROVAL_TIMEOUT, move |event| {
            let _ = told.send(event);
        }));
        let drawing = McpDrawing {
            image: "cG5n".to_owned(),
            preview: "cG5n".to_owned(),
            readable: true,
            tables: 1,
        };
        let asking = tokio::spawn({
            let approvals = Arc::clone(&approvals);
            let request = DiagramRequest {
                connection_id: "c1".to_owned(),
                schema: Vec::new(),
                keys: Vec::new(),
                details: Vec::new(),
                all_tables: true,
                keys_only: None,
            };
            async move { approvals.draw_diagram(request).await }
        });
        let event = events.recv().await;

        approvals.answer_diagram(approvals.diagrams()[0].id, Some(drawing.clone()));

        assert_eq!(event, Some(McpEvent::WaitingChanged { ask_user: false }));
        assert_eq!(asking.await.unwrap().unwrap(), drawing);
    }

    #[tokio::test]
    async fn tells_a_connection_nobody_saved_from_one_the_user_closed() {
        let approvals = approvals(Duration::from_millis(20));

        let answer = approvals.save_connection(draft()).await;

        assert_eq!(
            (answer, approvals.drafts().len()),
            (DraftAnswer::NoAnswer, 0)
        );
    }
}
