//! A skill is listed by name in the prompt and its body is loaded on request, never before.

#![allow(clippy::expect_used)]

use agent_core::{CallId, RunId, ToolErrorClass};
use agent_ports::{Tool, ToolContext};
use agent_runtime::shelf::{LoadSkill, SkillShelf};
use agent_spec::skill::Skill;
use serde_json::json;
use uuid::Uuid;

fn skill(name: &str, description: &str) -> Skill {
    Skill::parse(&format!(
        "---\nname: {name}\ndescription: {description}\ntools: []\n---\n# Title\n\n## Process\nDo the thing.\n\n## Verification\nIt is done.\n"
    ))
    .expect("a valid skill")
}

fn context() -> ToolContext {
    ToolContext::detached(
        RunId(Uuid::from_u128(1)),
        CallId::new("c1").expect("id"),
        String::new(),
    )
}

#[test]
fn an_empty_shelf_adds_nothing_to_the_prompt() {
    assert_eq!(SkillShelf::default().listing(), None);
}

#[test]
fn the_listing_names_each_skill_in_a_fixed_order_and_carries_no_body() {
    let shelf = SkillShelf::default();
    shelf.stock(vec![
        skill("voice", "How the interface talks"),
        skill("editor-review", "Reviews a post"),
    ]);

    let listing = shelf.listing().expect("two skills");

    assert!(
        listing.find("editor-review").expect("listed") < listing.find("voice").expect("listed")
    );
    assert!(!listing.contains("Do the thing"));
}

#[tokio::test]
async fn loading_a_skill_returns_its_body_and_version() {
    let shelf = SkillShelf::default();
    let voice = skill("voice", "How the interface talks");
    shelf.stock(vec![voice.clone()]);
    let loader = LoadSkill::new(shelf).expect("loader");

    let output = loader
        .call(context(), json!({ "name": "voice" }))
        .await
        .expect("loaded");

    assert_eq!(output.content["version"], json!(voice.version));
    assert!(
        output.content["body"]
            .as_str()
            .expect("body")
            .contains("Do the thing")
    );
}

#[tokio::test]
async fn an_unknown_skill_is_refused_with_the_names_that_exist() {
    let shelf = SkillShelf::default();
    shelf.stock(vec![skill("voice", "How the interface talks")]);
    let loader = LoadSkill::new(shelf).expect("loader");

    let Err(error) = loader.call(context(), json!({ "name": "poetry" })).await else {
        panic!("an unknown skill must be refused");
    };

    assert_eq!(error.class, ToolErrorClass::InvalidInput);
    assert!(error.message.contains("voice"));
}
