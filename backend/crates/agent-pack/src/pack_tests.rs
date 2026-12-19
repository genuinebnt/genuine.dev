use agent_core::Site;
use agent_core::tool::testing::descriptor;

use super::*;

const EDITOR: &str = r#"
name = "editor"
version = 1
description = "Reads and proposes edits to the draft"
needs = ["draft"]
tools = [
  { name = "editor.get_draft", tier = "T0", effect = "read" },
  { name = "editor.propose_edit", tier = "T1", effect = "propose" },
]
"#;

const WEB: &str = r#"
name = "web"
version = 1
description = "Fetches pages"
needs = ["fetch"]
tools = [{ name = "web.fetch_url", tier = "T0", effect = "external" }]
"#;

const SPEC: &str = r#"
name = "writer"
version = 3
role = "writer"
route = { primary = "balanced" }
packs = ["editor"]
tier_ceiling = "T1"
limits = { steps = 8, cost_cents = 10 }
stop = ["budget", "owner_cancel"]
"#;

fn provided(items: &[&str]) -> BTreeSet<String> {
    items.iter().map(|s| (*s).to_owned()).collect()
}

fn caps() -> HostCaps {
    HostCaps {
        max_tier: Tier::T2,
        max_effect: EffectClass::External,
        limits: Limits::default(),
    }
}

fn packs() -> PackSet {
    let manifests = [EDITOR, WEB]
        .iter()
        .map(|text| PackManifest::from_toml(text).expect("valid manifest"))
        .collect();
    PackSet::compose(manifests, &provided(&["draft", "fetch"])).expect("composes")
}

fn spec(text: &str) -> AgentSpec {
    AgentSpec::from_toml(text).expect("valid spec")
}

#[test]
fn compiles_a_spec_to_an_allowlist_of_the_tools_of_its_packs() {
    let compiled = compile(&spec(SPEC), &packs(), &caps()).expect("compiles");
    let allowed: Vec<_> = compiled
        .role_policy
        .allowed_tools
        .iter()
        .map(ToolName::as_str)
        .collect();
    assert_eq!(allowed, ["editor.get_draft", "editor.propose_edit"]);
    assert!(
        compiled
            .role_policy
            .allowed_effects
            .contains(&EffectClass::Propose)
    );
    assert!(
        !compiled
            .role_policy
            .allowed_effects
            .contains(&EffectClass::External)
    );
    assert_eq!(compiled.limits.max_steps, 8);
    assert_eq!(compiled.limits.max_cost_micros, 100_000);
    assert_eq!(compiled.parallel_tools, 4);
}

#[test]
fn a_tool_above_the_specs_ceiling_is_left_out_and_listed() {
    let text = SPEC.replace("tier_ceiling = \"T1\"", "tier_ceiling = \"T0\"");
    let compiled = compile(&spec(&text), &packs(), &caps()).expect("compiles");
    assert_eq!(compiled.role_policy.allowed_tools.len(), 1);
    let left_out: Vec<_> = compiled
        .excluded_by_tier
        .iter()
        .map(ToolName::as_str)
        .collect();
    assert_eq!(left_out, ["editor.propose_edit"]);
}

#[test]
fn a_host_that_only_allows_reads_never_gets_a_proposing_or_reaching_tool_even_at_a_high_tier() {
    let read_only = HostCaps {
        max_effect: EffectClass::Read,
        ..caps()
    };
    let text = format!("{SPEC}tools_extra = [\"web.fetch_url\"]\n");

    let compiled = compile(&spec(&text), &packs(), &read_only).expect("compiles");

    let allowed: Vec<_> = compiled
        .role_policy
        .allowed_tools
        .iter()
        .map(ToolName::as_str)
        .collect();
    assert_eq!(allowed, ["editor.get_draft"]);
    assert_eq!(
        compiled.role_policy.allowed_effects,
        [EffectClass::Read].into()
    );
    let left_out: Vec<_> = compiled
        .excluded_by_effect
        .iter()
        .map(ToolName::as_str)
        .collect();
    assert_eq!(left_out, ["editor.propose_edit", "web.fetch_url"]);
}

#[test]
fn a_single_tool_from_a_pack_the_spec_does_not_list_can_be_added() {
    let text = format!("{SPEC}tools_extra = [\"web.fetch_url\"]\n");
    let compiled = compile(&spec(&text), &packs(), &caps()).expect("compiles");
    assert!(
        compiled
            .role_policy
            .allowed_effects
            .contains(&EffectClass::External)
    );
}

#[test]
fn refuses_a_spec_that_asks_for_more_than_the_host_allows() {
    let high = SPEC.replace("tier_ceiling = \"T1\"", "tier_ceiling = \"T3\"");
    assert!(matches!(
        compile(&spec(&high), &packs(), &caps()),
        Err(CompileError::TierAboveHost { .. })
    ));
    let costly = SPEC.replace("cost_cents = 10", "cost_cents = 5000");
    assert!(matches!(
        compile(&spec(&costly), &packs(), &caps()),
        Err(CompileError::LimitAboveHost { limit: "cost", .. })
    ));
}

#[test]
fn refuses_an_unknown_pack_and_an_unknown_tool() {
    let unknown_pack = SPEC.replace("[\"editor\"]", "[\"nope\"]");
    assert!(matches!(
        compile(&spec(&unknown_pack), &packs(), &caps()),
        Err(CompileError::UnknownPack { .. })
    ));
    let unknown_tool = format!("{SPEC}tools_extra = [\"web.delete_all\"]\n");
    assert!(matches!(
        compile(&spec(&unknown_tool), &packs(), &caps()),
        Err(CompileError::UnknownTool { .. })
    ));
}

#[test]
fn the_hash_changes_when_the_spec_changes() {
    let first = compile(&spec(SPEC), &packs(), &caps()).expect("compiles");
    let same = compile(&spec(SPEC), &packs(), &caps()).expect("compiles");
    let edited = SPEC.replace("version = 3", "version = 4");
    let second = compile(&spec(&edited), &packs(), &caps()).expect("compiles");
    assert_eq!(first.spec_hash, same.spec_hash);
    assert_ne!(first.spec_hash, second.spec_hash);
}

#[test]
fn composing_refuses_a_missing_capability_and_a_repeated_pack() {
    let manifests = vec![PackManifest::from_toml(WEB).expect("valid")];
    assert!(matches!(
        PackSet::compose(manifests, &provided(&[])),
        Err(PackError::MissingCapability { .. })
    ));
    let twice = vec![
        PackManifest::from_toml(EDITOR).expect("valid"),
        PackManifest::from_toml(EDITOR).expect("valid"),
    ];
    assert!(matches!(
        PackSet::compose(twice, &provided(&["draft"])),
        Err(PackError::DuplicatePack(_))
    ));
}

#[test]
fn a_tool_outside_its_packs_namespace_is_refused() {
    let text = EDITOR.replace("editor.get_draft", "web.get_draft");
    assert!(matches!(
        PackManifest::from_toml(&text),
        Err(PackError::OutsideNamespace { .. })
    ));
}

#[test]
fn a_pack_cannot_call_a_tool_harmless_when_the_host_registry_says_otherwise() {
    let registry = Registry::build(
        [
            descriptor("editor.get_draft", EffectClass::Read, Site::Client),
            descriptor("editor.propose_edit", EffectClass::External, Site::Client),
            descriptor("web.fetch_url", EffectClass::External, Site::Server),
        ],
        &[],
    )
    .expect("registry");
    assert!(matches!(
        packs().check_against(&registry),
        Err(PackError::RegistryMismatch { .. })
    ));
}

#[test]
fn a_pack_whose_tools_match_the_registry_passes_the_startup_check() {
    let registry = Registry::build(
        [
            descriptor("editor.get_draft", EffectClass::Read, Site::Client),
            descriptor("editor.propose_edit", EffectClass::Propose, Site::Client),
            descriptor("web.fetch_url", EffectClass::External, Site::Server),
        ],
        &[],
    )
    .expect("registry");
    assert_eq!(packs().check_against(&registry), Ok(()));
}
