use agent_core::RunId;
use agent_ports::stores::{
    About, Clearing, Conversation, ConversationChange, ConversationFilter, ConversationId,
    ConversationStore, NewTurn, RepliesTo, Shelf, StoreFailed, Subject, Summary, Turn, TurnEnd,
    TurnFilter, TurnMark, TurnSearch, TurnState, Wanted, versions, way_to,
};
use serde_json::json;
use uuid::Uuid;

/// Later than any time a store can note.
const EVER: u64 = 32_503_680_000_000;

/// Runs every conversation case against a store that starts empty; panics with what went wrong on the first failure.
pub async fn conversation_store_conformance(store: &dyn ConversationStore) {
    a_turn_reads_back_and_ends(store).await;
    going_another_way_keeps_the_way_it_leaves(store).await;
    a_turn_that_never_started_leaves_no_trace(store).await;
    a_stop_closes_what_was_running(store).await;
    a_copy_shares_the_turns_and_outlives_the_original(store).await;
    the_list_finds_words_and_keeps_shelves_apart(store).await;
    the_list_finds_one_turn_that_is_all_that_was_asked(store).await;
    the_list_finds_what_a_conversation_is_about(store).await;
    changes_and_marks_are_kept(store).await;
    one_of_two_summaries_wins(store).await;
    a_clearing_can_be_taken_back_until_it_is_due(store).await;
}

fn ok<T>(result: Result<T, StoreFailed>) -> T {
    match result {
        Ok(value) => value,
        Err(error) => unreachable!("the store answers: {error}"),
    }
}

fn run() -> RunId {
    use std::sync::atomic::{AtomicU64, Ordering};
    static NEXT: AtomicU64 = AtomicU64::new(1);
    RunId(Uuid::from_u128(
        0xC0DE_0000_0000 + u128::from(NEXT.fetch_add(1, Ordering::Relaxed)),
    ))
}

async fn begun(
    store: &dyn ConversationStore,
    id: ConversationId,
    after: Option<RunId>,
    question: &str,
) -> RunId {
    let run = run();
    let turn = NewTurn {
        run,
        after,
        question: question.to_owned(),
        replies_to: after.map(|run| RepliesTo {
            run,
            words: Some("a few words".to_owned()),
        }),
        given: json!([{ "kind": "earlier", "count": 1 }]),
    };
    ok(store.begin(id, turn).await);
    run
}

fn answered(answer: &str) -> TurnEnd {
    TurnEnd {
        state: TurnState::Finished,
        answer: answer.to_owned(),
        findings: json!([]),
        outside_text: false,
        offered: Vec::new(),
    }
}

async fn said(
    store: &dyn ConversationStore,
    id: ConversationId,
    after: Option<RunId>,
    question: &str,
    answer: &str,
) -> RunId {
    let run = begun(store, id, after, question).await;
    ok(store.end(run, answered(answer)).await);
    run
}

async fn one(store: &dyn ConversationStore, id: ConversationId) -> Conversation {
    match ok(store.get(id).await) {
        Some(conversation) => conversation,
        None => unreachable!("the conversation is there"),
    }
}

async fn turn(store: &dyn ConversationStore, run: RunId) -> Turn {
    match ok(store.by_run(&[run]).await).pop() {
        Some(turn) => turn,
        None => unreachable!("the turn is there"),
    }
}

fn runs(turns: &[Turn]) -> Vec<RunId> {
    turns.iter().map(|turn| turn.asked.run).collect()
}

fn deleted(deleted: bool) -> ConversationChange {
    ConversationChange {
        deleted: Some(deleted),
        ..ConversationChange::default()
    }
}

async fn a_turn_reads_back_and_ends(store: &dyn ConversationStore) {
    let id = ok(store.open("Reads back").await);
    let run = begun(store, id, None, "Why a ring?").await;
    let going = turn(store, run).await;
    assert_eq!(going.conversation, id);
    assert_eq!(going.asked.question, "Why a ring?");
    assert_eq!(going.asked.given[0]["count"], 1);
    assert_eq!(going.asked.replies_to, None);
    let about_it = begun(store, id, Some(run), "This part?").await;
    let replies_to = turn(store, about_it).await.asked.replies_to;
    assert_eq!(replies_to.as_ref().map(|to| to.run), Some(run));
    let words = replies_to.and_then(|to| to.words);
    assert_eq!(words.as_deref(), Some("a few words"));
    ok(store.withdraw(about_it, Some(run)).await);
    assert_eq!((going.state, going.answer), (TurnState::Running, None));
    assert_eq!(one(store, id).await.last, Some(run));

    let end = TurnEnd {
        findings: json!([{ "tool": "find", "found": "two" }]),
        outside_text: true,
        offered: vec!["ring".to_owned()],
        ..answered("It wraps.")
    };
    ok(store.end(run, end).await);
    let ended = turn(store, run).await;
    assert_eq!(ended.state, TurnState::Finished);
    assert_eq!(ended.answer.as_deref(), Some("It wraps."));
    assert_eq!(ended.findings[0]["tool"], "find");
    assert!(ended.outside_text);
    assert_eq!(ended.offered, ["ring"]);
    assert!(ok(store.by_run(&[self::run()]).await).is_empty());

    let going = begun(store, id, Some(run), "Still going").await;
    let newest = ok(store.finished_after(0, 1).await);
    assert_eq!(runs(&newest), [run], "one still going is not finished");
    let after = ok(store.finished_after(ended.asked_at_ms, 10).await);
    assert!(!runs(&after).contains(&run), "a turn is not after itself");
    ok(store.end(going, answered("Done.")).await);
}

async fn going_another_way_keeps_the_way_it_leaves(store: &dyn ConversationStore) {
    let id = ok(store.open("Two ways").await);
    let first = said(store, id, None, "one", "1").await;
    let second = said(store, id, Some(first), "two", "2").await;
    let other = said(store, id, Some(first), "two, reworded", "2b").await;

    let held = ok(store.turns(id).await);
    assert_eq!(runs(&held), [first, second, other], "nothing is lost");
    assert_eq!(versions(&held, second), [second, other]);
    let way = way_to(&held, one(store, id).await.last);
    assert_eq!(way.len(), 2, "it now goes through the reworded one");

    let back = |last| ConversationChange {
        last: Some(last),
        ..ConversationChange::default()
    };
    assert!(ok(store.change(id, back(second)).await));
    assert_eq!(one(store, id).await.last, Some(second));
    let elsewhere = ok(store.open("Elsewhere").await);
    let strange = said(store, elsewhere, None, "x", "y").await;
    assert!(
        !ok(store.change(id, back(strange)).await),
        "a turn of another conversation is not a place to end at"
    );
    assert_eq!(one(store, id).await.last, Some(second));
}

async fn a_turn_that_never_started_leaves_no_trace(store: &dyn ConversationStore) {
    let id = ok(store.open("Refused").await);
    let first = said(store, id, None, "one", "1").await;
    let refused = begun(store, id, Some(first), "two").await;
    ok(store.withdraw(refused, Some(first)).await);
    assert_eq!(runs(&ok(store.turns(id).await)), [first]);
    assert_eq!(one(store, id).await.last, Some(first));

    ok(store.withdraw(first, None).await);
    assert_eq!(one(store, id).await.last, Some(first), "it was answered");
    ok(store.remove_empty(id).await);
    assert!(ok(store.get(id).await).is_some(), "it holds a turn");

    let opened = ok(store.open("Opened for it").await);
    let only = begun(store, opened, None, "one").await;
    ok(store.withdraw(only, None).await);
    ok(store.remove_empty(opened).await);
    assert_eq!(ok(store.get(opened).await), None);
}

async fn a_stop_closes_what_was_running(store: &dyn ConversationStore) {
    let id = ok(store.open("Cut off").await);
    let lost = begun(store, id, None, "one").await;
    let carried_on = begun(store, id, Some(lost), "two").await;
    assert_eq!(ok(store.stop_running(&[carried_on]).await), 1);
    let lost = turn(store, lost).await;
    assert_eq!(lost.state, TurnState::Stopped);
    assert!(lost.outside_text, "nobody knows what it read");
    assert_eq!(turn(store, carried_on).await.state, TurnState::Running);
    ok(store.end(carried_on, answered("2")).await);
}

async fn a_copy_shares_the_turns_and_outlives_the_original(store: &dyn ConversationStore) {
    let id = ok(store.open("Original").await);
    let subject = |reference: &str| Subject {
        kind: "document".to_owned(),
        reference: reference.to_owned(),
    };
    ok(store.set_subject(id, subject("ring")).await);
    ok(store.set_subject(id, subject("other")).await);
    let first = said(store, id, None, "one", "1").await;
    let second = said(store, id, Some(first), "two", "2").await;

    let Some(copy) = ok(store.copy(id, first, "Copy").await) else {
        unreachable!("it can be copied");
    };
    let copied = one(store, copy).await;
    assert_eq!(copied.title, "Copy");
    assert_eq!(copied.subject, Some(subject("ring")), "the first stays");
    assert_eq!(runs(&ok(store.turns(copy).await)), [first]);
    let own = said(store, copy, Some(first), "two of the copy", "2c").await;
    assert_eq!(runs(&ok(store.turns(copy).await)), [first, own]);
    assert_eq!(runs(&ok(store.turns(id).await)), [first, second]);
    assert_eq!(ok(store.copy(id, own, "No").await), None);

    assert!(ok(store.change(id, deleted(true)).await));
    assert_eq!(ok(store.copy(id, first, "No").await), None);
    assert_eq!(ok(store.remove_deleted(0).await), 0, "not yet");
    assert_eq!(ok(store.remove_deleted(EVER).await), 1);
    assert_eq!(ok(store.get(id).await), None);
    assert!(ok(store.by_run(&[second]).await).is_empty());
    assert_eq!(runs(&ok(store.turns(copy).await)), [first, own]);
}

async fn titles(store: &dyn ConversationStore, filter: ConversationFilter) -> Vec<String> {
    let found = ok(store.list(&filter).await);
    found
        .into_iter()
        .map(|listed| listed.conversation.title)
        .collect()
}

async fn the_list_finds_words_and_keeps_shelves_apart(store: &dyn ConversationStore) {
    let old = ok(store.open("Copper cover").await);
    let new = ok(store.open("Digest").await);
    said(store, old, None, "colours?", "Try 50% copper\n on  slate.").await;
    said(store, new, None, "when to send?", "On Monday.").await;
    let only = Some(vec![old, new]);
    let on = |shelf, text: Option<&str>| ConversationFilter {
        shelf,
        text: text.map(str::to_owned),
        only: only.clone(),
        ..ConversationFilter::default()
    };

    let current = titles(store, on(Shelf::Current, None)).await;
    assert_eq!(current, ["Digest", "Copper cover"], "the last used first");
    let found = ok(store.list(&on(Shelf::Current, Some("50% COPPER"))).await);
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].turns, 1);
    assert_eq!(found[0].newest, Some(TurnState::Finished));
    assert_eq!(found[0].preview, "Try 50% copper on slate.");
    assert_eq!(found[0].hit.as_deref(), Some("Try 50% copper on slate."));
    let by_title = ok(store.list(&on(Shelf::Current, Some("digest"))).await);
    assert_eq!(by_title.len(), 1);
    assert_eq!(by_title[0].hit, None, "only its title has the word");
    let sign = titles(store, on(Shelf::Current, Some("%"))).await;
    assert_eq!(sign, ["Copper cover"], "a sign is only itself");

    let pin = ConversationChange {
        pinned: Some(true),
        ..ConversationChange::default()
    };
    assert!(ok(store.change(old, pin).await));
    let pinned = titles(store, on(Shelf::Current, None)).await;
    assert_eq!(pinned, ["Copper cover", "Digest"]);
    let first = ConversationFilter {
        limit: Some(1),
        ..on(Shelf::Current, None)
    };
    assert_eq!(titles(store, first).await, ["Copper cover"]);

    let put_away = ConversationChange {
        archived: Some(true),
        ..ConversationChange::default()
    };
    assert!(ok(store.change(old, put_away).await));
    assert_eq!(titles(store, on(Shelf::Current, None)).await, ["Digest"]);
    let archived = titles(store, on(Shelf::Archived, None)).await;
    assert_eq!(archived, ["Copper cover"]);
    assert!(ok(store.change(old, deleted(true)).await));
    assert!(titles(store, on(Shelf::Archived, None)).await.is_empty());
    let gone = titles(store, on(Shelf::Deleted, None)).await;
    assert_eq!(gone, ["Copper cover"]);
    assert!(ok(store.change(old, deleted(false)).await));
}

async fn the_list_finds_one_turn_that_is_all_that_was_asked(store: &dyn ConversationStore) {
    let drawn = ok(store.open("Queue pictures").await);
    let plan = said(store, drawn, None, "plan", "Two pictures of a queue.").await;
    let picture = said(
        store,
        drawn,
        Some(plan),
        "draw it",
        "```mermaid\na-->b\n```",
    )
    .await;
    let apart = ok(store.open("Notes").await);
    let words = said(store, apart, None, "which queue?", "The slow queue.").await;
    said(
        store,
        apart,
        Some(words),
        "now draw",
        "```mermaid\nc-->d\n```",
    )
    .await;
    ok(store.flag(words, Some("no")).await);

    let drawing = TurnMark {
        runs: Vec::new(),
        answer: Some("```mermaid".to_owned()),
    };
    let find = |text: Option<&str>, turn: TurnFilter| ConversationFilter {
        text: text.map(str::to_owned),
        only: Some(vec![drawn, apart]),
        turn,
        ..ConversationFilter::default()
    };
    let with = |marks: Vec<TurnMark>| TurnFilter {
        marks,
        ..TurnFilter::default()
    };

    let any = titles(store, find(None, with(vec![drawing.clone()]))).await;
    assert_eq!(any, ["Notes", "Queue pictures"]);
    let found = ok(store
        .list(&find(Some("queue"), with(vec![drawing.clone()])))
        .await);
    assert_eq!(
        found.len(),
        1,
        "words and picture are in two turns of Notes"
    );
    assert_eq!(found[0].hit_run, Some(picture), "the title has the word");
    assert_eq!(found[0].hit.as_deref(), Some("```mermaid a-->b ```"));

    let known = TurnMark {
        runs: vec![plan, picture],
        answer: None,
    };
    let both = ok(store
        .list(&find(None, with(vec![known.clone(), drawing])))
        .await);
    assert_eq!(both.len(), 1);
    assert_eq!(both[0].hit_run, Some(picture));
    let either = TurnMark {
        answer: Some("slow".to_owned()),
        ..known
    };
    assert_eq!(titles(store, find(None, with(vec![either]))).await.len(), 2);
    let nothing = with(vec![TurnMark::default()]);
    assert!(titles(store, find(None, nothing)).await.is_empty());

    let wrong = TurnFilter {
        marked_wrong: true,
        ..TurnFilter::default()
    };
    assert_eq!(
        ok(store.list(&find(None, wrong)).await)[0].hit_run,
        Some(words)
    );

    let at = turn(store, picture).await.asked_at_ms;
    let day = |from, before| TurnFilter {
        asked_from_ms: from,
        asked_before_ms: before,
        ..TurnFilter::default()
    };
    let since = titles(store, find(None, day(Some(at), Some(EVER)))).await;
    assert!(since.contains(&"Queue pictures".to_owned()));
    assert!(
        titles(store, find(None, day(Some(EVER), None)))
            .await
            .is_empty()
    );
    assert!(
        titles(store, find(None, day(None, Some(1))))
            .await
            .is_empty()
    );

    said(store, drawn, Some(plan), "tell it", "A queue in words.").await;
    let shown = ok(store.list(&find(Some("queue"), day(None, None))).await);
    let back = ConversationChange {
        last: Some(picture),
        ..ConversationChange::default()
    };
    let row = shown.iter().find(|row| row.conversation.id == drawn);
    assert_eq!(
        row.and_then(|row| row.hit.as_deref()),
        Some("A queue in words.")
    );
    assert!(ok(store.change(drawn, back).await));
    let back = ok(store.list(&find(Some("queue"), day(None, None))).await);
    let row = back.iter().find(|row| row.conversation.id == drawn);
    assert_eq!(
        row.and_then(|row| row.hit_run),
        Some(plan),
        "the way shown first"
    );
}

async fn the_list_finds_what_a_conversation_is_about(store: &dyn ConversationStore) {
    let started = ok(store.open("Started over it").await);
    let file = Subject {
        kind: "document".to_owned(),
        reference: "queues".to_owned(),
    };
    ok(store.set_subject(started, file.clone()).await);
    said(store, started, None, "one", "1").await;
    let changed = ok(store.open("Changed it").await);
    let run = said(store, changed, None, "two", "2").await;
    let other = ok(store.open("Neither").await);
    said(store, other, None, "three", "3").await;

    let about = |subjects: Vec<Subject>, runs: Vec<RunId>| ConversationFilter {
        only: Some(vec![started, changed, other]),
        about: Some(About { subjects, runs }),
        ..ConversationFilter::default()
    };
    let both = ok(store.list(&about(vec![file.clone()], vec![run])).await);
    let named: Vec<&str> = both.iter().map(|row| &*row.conversation.title).collect();
    assert_eq!(named, ["Changed it", "Started over it"]);
    assert_eq!(both[0].hit, None, "no turn was looked for");
    let series = Subject {
        kind: "series".to_owned(),
        ..file
    };
    assert!(
        titles(store, about(vec![series], Vec::new()))
            .await
            .is_empty()
    );
}

async fn changes_and_marks_are_kept(store: &dyn ConversationStore) {
    let id = ok(store.open("Changed").await);
    let run = said(store, id, None, "one", "1").await;
    let change = ConversationChange {
        title: Some("Renamed".to_owned()),
        paused: Some(true),
        left_out: Some(vec!["memories".to_owned()]),
        ..ConversationChange::default()
    };
    assert!(ok(store.change(id, change).await));
    let changed = one(store, id).await;
    assert_eq!(changed.title, "Renamed");
    assert!(changed.paused && !changed.pinned);
    assert_eq!(changed.left_out, ["memories"]);
    assert_eq!(changed.last, Some(run));
    let nobody = ConversationId(Uuid::from_u128(0xDEAD));
    assert!(!ok(store.change(nobody, deleted(true)).await));

    assert!(ok(store.flag(run, Some("off by one")).await));
    assert_eq!(turn(store, run).await.flag.as_deref(), Some("off by one"));
    assert!(ok(store.flag(run, Some("")).await));
    assert_eq!(turn(store, run).await.flag.as_deref(), Some(""));
    assert!(ok(store.flag(run, None).await));
    assert_eq!(turn(store, run).await.flag, None);
    assert!(!ok(store.flag(self::run(), Some("x")).await));
}

fn up_to(through: RunId, text: &str) -> Summary {
    Summary {
        text: text.to_owned(),
        through,
    }
}

async fn one_of_two_summaries_wins(store: &dyn ConversationStore) {
    let id = ok(store.open("Summed up").await);
    let first = said(store, id, None, "one", "1").await;
    let second = said(store, id, Some(first), "two", "2").await;
    assert!(ok(store
        .summarize(id, None, up_to(first, "They said one."))
        .await));
    assert!(
        !ok(store.summarize(id, None, up_to(second, "Late.")).await),
        "written over a summary that is no longer the last"
    );
    assert_eq!(
        one(store, id).await.summary,
        Some(up_to(first, "They said one."))
    );
    let next = up_to(second, "They said one and two.");
    assert!(ok(store.summarize(id, Some(first), next.clone()).await));
    assert_eq!(one(store, id).await.summary, Some(next));
}

async fn a_clearing_can_be_taken_back_until_it_is_due(store: &dyn ConversationStore) {
    let id = ok(store.open("Cleared").await);
    let run = said(store, id, None, "one", "1").await;
    let summary = up_to(run, "They said one.");
    assert!(ok(store.summarize(id, None, summary.clone()).await));
    let note = Uuid::from_u128(0xA0);
    let everything = Clearing {
        summary: true,
        logs: true,
        conversation: true,
        elsewhere: vec![note],
    };
    assert!(ok(store.clear(id, everything.clone()).await));
    let cleared = one(store, id).await;
    assert!(cleared.deleted && cleared.summary.is_none());
    assert!(!ok(store.clear(id, everything.clone()).await), "it is gone");

    assert!(ok(store.change(id, deleted(false)).await));
    assert_eq!(ok(store.set_aside_elsewhere(id).await), [note]);
    ok(store.undo_clearings(id).await);
    assert!(ok(store.set_aside_elsewhere(id).await).is_empty());
    assert_eq!(one(store, id).await.summary, Some(summary));
    assert!(ok(store.due_clearings(EVER).await).is_empty());

    assert!(ok(store.clear(id, everything).await));
    assert!(ok(store.due_clearings(0).await).is_empty(), "not yet");
    let due = ok(store.due_clearings(EVER).await);
    assert_eq!(due.len(), 1);
    assert_eq!(due[0].runs, [run]);
    ok(store.forget_clearings(&[due[0].id]).await);
    assert!(ok(store.due_clearings(EVER).await).is_empty());
}

fn typed(words: &str) -> Wanted<'_> {
    Wanted {
        words,
        exact: false,
    }
}

/// Runs every case of searching past turns against `search`, which looks through what `store` holds. A vector has
/// `dimensions` numbers.
pub async fn turn_search_conformance(
    store: &dyn ConversationStore,
    search: &dyn TurnSearch,
    dimensions: usize,
) {
    let id = ok(store.open("Letters").await);
    let both = said(
        store,
        id,
        None,
        "When do subscribers read?",
        "Subscribers open the zephyr letter on Monday.",
    )
    .await;
    let some = said(store, id, Some(both), "And covers?", "A zephyr in copper.").await;
    let going = begun(store, id, Some(some), "zephyr subscribers again").await;

    let found = ok(search.by_words(typed("zephyr subscribers"), 5).await);
    assert_eq!(found, [both, some], "all of the words come before some");
    let exact = |words| Wanted { words, exact: true };
    let phrase = ok(search.by_words(exact("\"zephyr letter\""), 5).await);
    assert_eq!(phrase, [both]);
    let without = ok(search.by_words(exact("zephyr -monday"), 5).await);
    assert_eq!(without, [some]);
    assert!(ok(search.by_words(typed("walrus"), 5).await).is_empty());

    let shown = ok(search.found(&[some, both], typed("copper")).await);
    assert_eq!(shown.len(), 2);
    assert_eq!((shown[0].run, shown[1].run), (some, both));
    assert_eq!(shown[0].title, "Letters");
    assert!(shown[0].answer.contains("[copper]"));
    assert!(!shown[1].answer.contains('['), "it was found by meaning");

    let towards = |place: usize| -> Vec<f32> {
        (0..dimensions)
            .map(|at| if at == place { 1.0 } else { 0.0 })
            .collect()
    };
    let lacking = runs(&ok(search.without_meaning("m", 500).await));
    assert!(lacking.contains(&both) && lacking.contains(&some));
    assert!(!lacking.contains(&going), "half an answer is not searched");
    assert!(ok(search.keep_meaning(both, "m", towards(0)).await));
    assert!(ok(search.keep_meaning(some, "m", towards(1)).await));
    assert!(!ok(search.keep_meaning(run(), "m", towards(0)).await));
    let lacking = runs(&ok(search.without_meaning("m", 500).await));
    assert!(!lacking.contains(&both) && !lacking.contains(&some));
    let near = ok(search.by_meaning(towards(0), "m", 0.45, 5).await);
    assert_eq!(near, [both], "the other one is not alike");
    let other = ok(search.by_meaning(towards(0), "other", 0.45, 5).await);
    assert!(other.is_empty(), "two models' vectors are never compared");

    assert!(ok(store.change(id, deleted(true)).await));
    assert!(ok(search.by_words(typed("zephyr"), 5).await).is_empty());
    assert!(ok(search.by_meaning(towards(0), "m", 0.45, 5).await).is_empty());
}
