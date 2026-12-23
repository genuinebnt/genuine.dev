//! What an answer's time went into: how long the API worked on it, and how much of that was the database.
//!
//! Every answer carries both in `Server-Timing`, so a browser that timed the whole round trip can tell the server from the
//! network. The names are the generic `total` and `db`: the header is on public answers too.
//!
//! sqlx reports each statement as a tracing event on the task that ran it. [`DatabaseTimeLayer`] adds it to the request the task
//! is answering, so no query has to be wrapped.

use std::cell::RefCell;
use std::future::Future;
use std::time::{Duration, Instant};

use axum::http::HeaderValue;
use tracing::field::{Field, Visit};
use tracing_subscriber::filter::EnvFilter;
use tracing_subscriber::layer::{Context, Layer};

/// Where sqlx reports a statement that finished, and the field with its seconds.
const STATEMENT_TARGET: &str = "sqlx::query";
const STATEMENT_SECONDS: &str = "elapsed_secs";

tokio::task_local! {
    static DATABASE: RefCell<BusyTime>;
}

/// The time covered by intervals that may overlap: two statements that wait side by side hold an answer up once.
#[derive(Debug, Default)]
struct BusyTime {
    /// Apart from each other and in order, because they are added as they end.
    spans: Vec<(Instant, Instant)>,
}

impl BusyTime {
    /// Adds an interval that ends no earlier than those added before it.
    fn add(&mut self, mut start: Instant, end: Instant) {
        while let Some(&(last_start, last_end)) = self.spans.last() {
            if last_end < start {
                break;
            }
            start = start.min(last_start);
            self.spans.pop();
        }
        self.spans.push((start, end));
    }

    fn total(&self) -> Duration {
        self.spans.iter().map(|(start, end)| *end - *start).sum()
    }
}

/// Runs `answer` and returns it with the time its own task spent waiting for the database.
pub async fn with_database_time<F: Future>(answer: F) -> (F::Output, Duration) {
    DATABASE
        .scope(RefCell::default(), async {
            let output = answer.await;
            let database = DATABASE.with(|busy| busy.borrow().total());
            (output, database)
        })
        .await
}

/// `total;dur=12.3, db;dur=4.1`, in milliseconds.
pub fn server_timing(total: Duration, database: Duration) -> Option<HeaderValue> {
    let millis = |time: Duration| time.as_secs_f64() * 1_000.0;
    let value = format!(
        "total;dur={:.1}, db;dur={:.1}",
        millis(total),
        millis(database.min(total))
    );
    HeaderValue::from_str(&value).ok()
}

/// Adds every finished statement to the request it was run for, and keeps it out of the log unless the log asks for statements.
///
/// It takes the statements in [`Layer::event_enabled`], before any other layer sees them. A filter for each layer would do the same,
/// but then every span is filtered again each time a future is polled, which cost about three times what this does.
pub struct DatabaseTimeLayer {
    logs_statements: bool,
}

impl DatabaseTimeLayer {
    /// The layer, and `logged` with the statements let through to it.
    pub fn beside(logged: EnvFilter) -> (Self, EnvFilter) {
        let logs_statements = logged.to_string().contains("sqlx");
        let filter = match format!("{STATEMENT_TARGET}=debug").parse() {
            Ok(statements) if !logs_statements => logged.add_directive(statements),
            _ => logged,
        };
        (Self { logs_statements }, filter)
    }
}

impl<S: tracing::Subscriber> Layer<S> for DatabaseTimeLayer {
    fn event_enabled(&self, event: &tracing::Event<'_>, _: Context<'_, S>) -> bool {
        if event.metadata().target() != STATEMENT_TARGET {
            return true;
        }
        // Background jobs run statements too, and have no answer to add them to.
        let _ = DATABASE.try_with(|busy| {
            let mut statement = StatementSeconds(None);
            event.record(&mut statement);
            let ended = Instant::now();
            if let Some(started) = statement
                .0
                .and_then(|seconds| Duration::try_from_secs_f64(seconds).ok())
                .and_then(|elapsed| ended.checked_sub(elapsed))
            {
                busy.borrow_mut().add(started, ended);
            }
        });
        // sqlx warns about a slow one, which belongs in the log.
        self.logs_statements || *event.metadata().level() <= tracing::Level::WARN
    }
}

struct StatementSeconds(Option<f64>);

impl Visit for StatementSeconds {
    fn record_f64(&mut self, field: &Field, value: f64) {
        if field.name() == STATEMENT_SECONDS {
            self.0 = Some(value);
        }
    }

    fn record_debug(&mut self, _: &Field, _: &dyn std::fmt::Debug) {}
}

#[cfg(test)]
mod tests {
    use tracing_subscriber::layer::SubscriberExt;

    use super::*;

    fn busy(intervals: &[(u64, u64)]) -> u128 {
        let origin = Instant::now();
        let mut busy = BusyTime::default();
        for (start, end) in intervals {
            busy.add(
                origin + Duration::from_millis(*start),
                origin + Duration::from_millis(*end),
            );
        }
        busy.total().as_millis()
    }

    #[test]
    fn statements_side_by_side_count_once() {
        assert_eq!(busy(&[(0, 10), (20, 30)]), 20);
        assert_eq!(busy(&[(0, 10), (5, 30)]), 30);
        assert_eq!(busy(&[(20, 30), (50, 60), (0, 70)]), 70);
        assert_eq!(busy(&[(0, 10), (20, 30), (25, 40)]), 30);
    }

    #[test]
    fn the_header_never_says_the_database_took_longer_than_the_answer() {
        let header = server_timing(Duration::from_micros(4_250), Duration::from_millis(9));
        assert_eq!(header.unwrap(), "total;dur=4.2, db;dur=4.2");
    }

    #[tokio::test]
    async fn a_statement_counts_for_the_request_that_ran_it_only() {
        let (layer, filter) = DatabaseTimeLayer::beside(EnvFilter::new("info"));
        let _guard = tracing::subscriber::set_default(
            tracing_subscriber::registry().with(filter).with(layer),
        );
        let statement =
            || tracing::debug!(target: "sqlx::query", elapsed_secs = 0.004, "a statement");
        statement();
        let ((), database) = with_database_time(async { statement() }).await;
        assert_eq!(database.as_millis(), 4);
        let ((), nothing) = with_database_time(async {}).await;
        assert_eq!(nothing, Duration::ZERO);
    }
}
