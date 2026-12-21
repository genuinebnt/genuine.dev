//! The owner's pack switches against a real Postgres: a switched-off pack gives the owner's runs none of its tools, the
//! choice survives a restart, and a pack that holds an agent cannot be switched.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use genuine_dev::infra::agent::domains::{AgentDomains, DomainSettings, SwitchError};

use support::fresh_database;

async fn owner_tools(domains: &AgentDomains, pool: &sqlx::PgPool) -> Vec<String> {
    let roster = domains
        .owner_roster(pool, domains.owner_port("token".to_owned()), None, false)
        .expect("the owner's roster builds");
    roster
        .tools
        .iter()
        .map(|tool| tool.descriptor().name.to_string())
        .collect()
}

#[tokio::test]
async fn a_switched_off_pack_gives_the_owner_none_of_its_tools_and_the_choice_is_kept() {
    let pool = fresh_database().await;
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    assert!(
        owner_tools(&domains, &pool)
            .await
            .contains(&"glossary.add".to_owned())
    );

    domains
        .set_pack(&pool, "glossary", false)
        .await
        .expect("off");
    let without = owner_tools(&domains, &pool).await;
    assert!(!without.iter().any(|name| name.starts_with("glossary.")));
    assert!(
        without.contains(&"ideas.add".to_owned()),
        "other packs are untouched"
    );
    assert!(
        domains
            .catalogue()
            .packs
            .iter()
            .any(|pack| pack.name == "glossary" && !pack.on)
    );

    let restarted = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    restarted.restore_switches(&pool).await;
    assert!(restarted.switched_off().contains("glossary"));

    restarted
        .set_pack(&pool, "glossary", true)
        .await
        .expect("on");
    assert!(
        owner_tools(&restarted, &pool)
            .await
            .contains(&"glossary.add".to_owned())
    );
}

#[tokio::test]
async fn a_pack_that_holds_an_agent_or_does_not_exist_is_refused() {
    let pool = fresh_database().await;
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    let off_before = domains.switched_off();
    assert!(matches!(
        domains.set_pack(&pool, "assistant", false).await,
        Err(SwitchError::HoldsAnAgent(_))
    ));
    assert!(matches!(
        domains.set_pack(&pool, "nothing", false).await,
        Err(SwitchError::Unknown(_))
    ));
    assert_eq!(
        domains.switched_off(),
        off_before,
        "a refused switch changes nothing"
    );
}

#[tokio::test]
async fn the_panel_tool_is_offered_only_when_the_swarm_size_is_above_one_and_the_size_is_kept() {
    let pool = fresh_database().await;
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    assert_eq!(
        domains.swarm_size(),
        1,
        "the default is the single-model workflow"
    );
    assert!(
        !owner_tools(&domains, &pool)
            .await
            .contains(&"models.panel".to_owned())
    );

    assert_eq!(domains.set_swarm_size(&pool, 3).await.expect("set"), 3);
    assert!(
        owner_tools(&domains, &pool)
            .await
            .contains(&"models.panel".to_owned())
    );
    assert_eq!(
        domains.set_swarm_size(&pool, 99).await.expect("set"),
        6,
        "the size is held to the most a panel may have"
    );

    let restarted = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    restarted.restore_swarm(&pool).await;
    assert_eq!(restarted.swarm_size(), 6);
    domains.set_swarm_size(&pool, 0).await.expect("set");
    assert_eq!(domains.swarm_size(), 1, "zero is held at one");
}
