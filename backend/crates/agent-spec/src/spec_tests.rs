use super::*;

const WRITER: &str = r#"
name = "writer"
version = 3
role = "writer"
route = { primary = "balanced", fallback = ["small"] }
skills = ["voice", "article-blocks"]
packs = ["editor", "corpus"]
tools_extra = ["sandbox.run_code"]
tier_ceiling = "T1"
limits = { steps = 12, tokens = 60000, cost_cents = 20, wall_seconds = 90, parallel_tools = 4 }
stop = ["budget", "stagnation", "owner_cancel"]
memory = { read = ["global"], propose = true }
must_pass = ["directive_lint"]
"#;

fn with(text: &str, from: &str, to: &str) -> String {
    assert!(text.contains(from), "test fixture lost {from}");
    text.replace(from, to)
}

#[test]
fn reads_a_complete_spec() {
    let spec = AgentSpec::from_toml(WRITER).expect("valid");
    assert_eq!(spec.name, "writer");
    assert_eq!(spec.tier_ceiling, Tier::T1);
    assert_eq!(spec.packs, ["editor", "corpus"]);
    assert_eq!(spec.tools_extra[0].as_str(), "sandbox.run_code");
    assert!(spec.memory.propose);
}

#[test]
fn limits_left_out_take_the_hosts_defaults_and_cents_become_micro_dollars() {
    let spec = AgentSpec::from_toml(WRITER).expect("valid");
    let limits = spec.limits.over(Limits::default());
    assert_eq!(limits.max_steps, 12);
    assert_eq!(limits.max_wall_ms, 90_000);
    assert_eq!(limits.max_tokens, 60_000);
    assert_eq!(limits.max_cost_micros, 200_000);
    assert_eq!(
        limits.max_consecutive_tool_errors,
        Limits::default().max_consecutive_tool_errors
    );
    let bare = SpecLimits::default().over(Limits::default());
    assert_eq!(bare, Limits::default());
}

#[test]
fn refuses_what_a_spec_may_not_say() {
    let cases = [
        (with(WRITER, "version = 3", "version = 0"), "version"),
        (
            with(WRITER, "name = \"writer\"", "name = \"Writer\""),
            "name",
        ),
        (
            with(
                WRITER,
                "[\"voice\", \"article-blocks\"]",
                "[\"voice\", \"voice\"]",
            ),
            "skills",
        ),
        (with(WRITER, "steps = 12", "steps = 0"), "steps"),
        (
            with(
                WRITER,
                "[\"budget\", \"stagnation\", \"owner_cancel\"]",
                "[\"stagnation\", \"owner_cancel\"]",
            ),
            "budget",
        ),
        (
            with(
                WRITER,
                "[\"budget\", \"stagnation\", \"owner_cancel\"]",
                "[\"budget\", \"stagnation\"]",
            ),
            "owner_cancel",
        ),
        (
            with(WRITER, "tier_ceiling = \"T1\"", "tier_ceiling = \"T9\""),
            "T9",
        ),
        (format!("{WRITER}\nsecret_power = true\n"), "secret_power"),
        (with(WRITER, "role = \"writer\"\n", ""), "role"),
    ];
    for (text, mention) in cases {
        let error = AgentSpec::from_toml(&text).expect_err(mention).to_string();
        assert!(error.contains(mention), "{mention}: {error}");
    }
}

#[test]
fn a_tool_name_in_tools_extra_must_be_a_valid_tool_name() {
    let text = with(WRITER, "sandbox.run_code", "Sandbox Run");
    assert!(AgentSpec::from_toml(&text).is_err());
}

#[test]
fn tiers_are_ordered_so_a_ceiling_can_be_compared() {
    assert!(Tier::T0 < Tier::T1 && Tier::T2 < Tier::T3);
}

#[test]
fn a_spec_written_back_as_toml_reads_as_the_same_spec() {
    let spec = AgentSpec::from_toml(WRITER).expect("valid");
    let text = spec.to_toml().expect("written");
    assert_eq!(AgentSpec::from_toml(&text).expect("read back"), spec);
}
