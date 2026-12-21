//! The contradiction finder against pairs of sentences whose answer is known (docs/AGENT-PLAN.md §34 W5 eval set). Every
//! case names two sentences and whether a careful reader would want them put side by side. The finder is generous on
//! purpose (a model or the author decides the rest), so it must flag every real disagreement and nothing the cases mark
//! as plainly unrelated.

use render::claims::compare::candidates;
use render::claims::extract;
use serde::Deserialize;

#[derive(Deserialize)]
struct Case {
    name: String,
    mine: String,
    theirs: String,
    flag: bool,
}

#[derive(Deserialize)]
struct Eval {
    cases: Vec<Case>,
}

#[test]
fn the_finder_flags_every_known_disagreement_and_no_unrelated_pair() {
    let eval: Eval = serde_json::from_str(include_str!("fixtures/contradiction_eval.json"))
        .expect("fixture parses");
    let mut wrong = Vec::new();
    for case in &eval.cases {
        let mine = extract(&case.mine);
        let theirs = extract(&case.theirs);
        if mine.is_empty() || theirs.is_empty() {
            wrong.push(format!("{}: a sentence is not a claim", case.name));
            continue;
        }
        let flagged = !candidates(&mine, &theirs, 5).is_empty();
        if flagged != case.flag {
            wrong.push(format!(
                "{}: expected flagged = {}, got {flagged}",
                case.name, case.flag
            ));
        }
    }
    assert!(
        wrong.is_empty(),
        "{} of {} cases wrong:\n{}",
        wrong.len(),
        eval.cases.len(),
        wrong.join("\n")
    );
}
