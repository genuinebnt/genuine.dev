//! Imported skills against a real Postgres: kept switched off, given to the owner's assistant only once turned on, kept across a
//! restart, and never given to a visitor.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `agent_pack_switches.rs`.

mod support;

use agent_spec::skill::Skill;
use genuine_dev::infra::agent::domains::{AgentDomains, DomainSettings};

use support::fresh_database;

const SKILL: &str = "---\nname: release-notes\ndescription: Write release notes from a list of changes.\n---\n# Release notes\n\n## Verification\nEvery change is mentioned once.\n";

fn owner_prompt(domains: &AgentDomains, pool: &sqlx::PgPool) -> String {
    domains
        .owner_roster(pool, domains.owner_port("token".to_owned()), None, false)
        .expect("the owner's roster builds")
        .system_prompt
}

#[tokio::test]
async fn an_imported_skill_is_off_until_turned_on_and_then_on_the_owners_shelf_only() {
    let pool = fresh_database().await;
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    let imported = domains.imported_skills();

    imported
        .keep(&pool, SKILL, Skill::parse(SKILL).expect("a skill"))
        .await
        .expect("kept");
    assert!(!owner_prompt(&domains, &pool).contains("- release-notes:"));

    assert!(
        imported
            .set_on(&pool, "release-notes", true)
            .await
            .expect("on")
    );
    assert!(owner_prompt(&domains, &pool).contains("- release-notes:"));
    assert!(
        !domains
            .guest_roster()
            .system_prompt
            .contains("release-notes"),
        "a visitor's assistant never gets an imported skill"
    );

    let restarted = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    restarted.restore_switches(&pool).await;
    assert!(owner_prompt(&restarted, &pool).contains("- release-notes:"));

    assert!(
        restarted
            .imported_skills()
            .remove(&pool, "release-notes")
            .await
            .expect("removed")
    );
    assert!(!owner_prompt(&restarted, &pool).contains("release-notes"));
    assert!(
        !restarted
            .imported_skills()
            .set_on(&pool, "release-notes", true)
            .await
            .expect("no such skill")
    );
}

#[tokio::test]
async fn importing_the_same_name_again_replaces_it_and_turns_it_off() {
    let pool = fresh_database().await;
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    let imported = domains.imported_skills();
    imported
        .keep(&pool, SKILL, Skill::parse(SKILL).expect("a skill"))
        .await
        .expect("kept");
    imported
        .set_on(&pool, "release-notes", true)
        .await
        .expect("on");

    let edited = SKILL.replace("Every change is mentioned once.", "Read it twice.");
    imported
        .keep(&pool, &edited, Skill::parse(&edited).expect("a skill"))
        .await
        .expect("kept");

    let all = imported.all();
    assert_eq!(all.len(), 1);
    assert!(!all[0].on, "a changed skill has to be turned on again");
    assert!(all[0].skill.body.contains("Read it twice."));
}
