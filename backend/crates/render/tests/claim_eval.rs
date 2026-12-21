//! The claim checker against pages whose answers are known (docs/AGENT-PLAN.md §34 W3 eval set). Every case names a claim,
//! the plain text of the page it cites and the verdict a careful reader would give; the checker must agree on all of them, and
//! may never say "supported" or "contradicted" without showing the page's own sentence.

use std::collections::HashMap;

use render::claims::evidence::{Verdict, judge};
use render::claims::extract;
use serde::Deserialize;

#[derive(Deserialize)]
struct Eval {
    pages: HashMap<String, String>,
    cases: Vec<Case>,
}

#[derive(Deserialize)]
struct Case {
    name: String,
    page: String,
    claim: String,
    expect: Verdict,
}

#[test]
fn the_checker_agrees_with_every_known_case() {
    let eval: Eval =
        serde_json::from_str(include_str!("fixtures/claim_eval.json")).expect("fixture parses");
    let mut wrong = Vec::new();
    for case in &eval.cases {
        let claim = extract(&case.claim)
            .into_iter()
            .next()
            .unwrap_or_else(|| panic!("{}: no claim found in {:?}", case.name, case.claim));
        let finding = judge(&claim, &eval.pages[&case.page]);
        if matches!(
            finding.verdict(),
            Verdict::Supported | Verdict::Contradicted
        ) {
            assert!(
                finding.excerpt().is_some(),
                "{}: a verdict with no evidence",
                case.name
            );
        }
        if finding.verdict() != case.expect {
            wrong.push(format!(
                "{}: expected {:?}, got {:?}",
                case.name,
                case.expect,
                finding.verdict()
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
