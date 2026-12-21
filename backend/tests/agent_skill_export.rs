//! The skills the owner's assistant loads, exported in the agentskills.io format and read back, against the contracts that
//! ship. Every shipped skill must come back whole and name only tools the app has.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `agent_pack_switches.rs`.

mod support;

use agent_spec::skill::Skill;
use genuine_dev::infra::agent::domains::{AgentDomains, DomainSettings};
use genuine_dev::infra::agent::skill_archive::{skills_from_zip, zip_of};

use support::fresh_database;

#[tokio::test]
async fn every_shipped_skill_survives_an_export_and_names_only_tools_the_app_has() {
    let pool = fresh_database().await;
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    let skills = domains.owner_skills();
    assert!(skills.len() >= 7, "the shipped skills are listed");

    let known = domains.known_tool_names();
    for skill in &skills {
        assert_eq!(
            skill.check_tools(&known),
            [],
            "`{}` names a tool the app does not have",
            skill.name
        );
    }

    let found = skills_from_zip(&zip_of(&skills).expect("zipped")).expect("read back");
    assert_eq!(found.len(), skills.len());
    for (file, skill) in found.iter().zip(&skills) {
        assert_eq!(file.folder, skill.name);
        let back = Skill::parse(&file.text).expect("the exported text parses");
        assert_eq!(
            (&back.name, &back.body, &back.tools),
            (&skill.name, &skill.body, &skill.tools)
        );
    }
}
