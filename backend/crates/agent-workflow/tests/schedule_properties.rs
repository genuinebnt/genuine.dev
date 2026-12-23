//! Properties of the schedule maths and the missed-run rules that hold for any clock reading: a fake clock is just a
//! number here, so the generator can try thousands of moments, zones and daylight-saving edges.

use agent_workflow::policy::{GRACE_SECONDS, RUN_ALL_CAP};
use agent_workflow::schedule::{Rule, zone};
use agent_workflow::{Decision, Missed, Timestamp};
use proptest::prelude::*;

/// Rules that fire at least daily, so a year of searching always finds a next time.
const RULES: &[&str] = &[
    "0 8 * * *",
    "30 2 * * *",
    "15 */6 * * *",
    "0 9 * * mon",
    "45 23 * * mon-fri",
    "*/20 * * * *",
];

/// Zones with daylight saving in different hemispheres, a half-hour offset and a half-hour shift (Lord Howe).
const ZONES: &[&str] = &[
    "UTC",
    "Asia/Kolkata",
    "America/New_York",
    "Europe/London",
    "Australia/Lord_Howe",
    "America/Sao_Paulo",
    "Pacific/Auckland",
];

// 2020-01-01 to 2035-01-01.
const FROM: i64 = 1_577_836_800;
const TO: i64 = 2_051_222_400;

fn moment(second: i64) -> Timestamp {
    Timestamp::from_second(second).unwrap_or(Timestamp::UNIX_EPOCH)
}

/// The moment a day or so before the first clock change after `after`, so the properties meet the skipped and repeated hours
/// that a random moment almost never lands near. A zone with no clock changes gives `after` back.
fn near_a_clock_change(zone: &jiff::tz::TimeZone, after: i64, hours_before: i64) -> i64 {
    zone.following(moment(after))
        .next()
        .map_or(after, |change| {
            change.timestamp().as_second() - hours_before * 3600
        })
}

proptest! {
    #[test]
    fn the_next_times_only_move_forward(rule in 0..RULES.len(), zone_at in 0..ZONES.len(), after in FROM..TO) {
        let rule = Rule::parse(RULES[rule]).expect("a rule in the list");
        let zone = zone(ZONES[zone_at]).expect("a zone in the list");

        let found = rule.next_n(&zone, moment(after), 6);

        prop_assert_eq!(found.len(), 6);
        prop_assert!(found[0].as_second() > after);
        prop_assert!(found.windows(2).all(|pair| pair[0] < pair[1]));
    }

    #[test]
    fn asking_again_from_a_firing_gives_the_following_one(rule in 0..RULES.len(), zone_at in 0..ZONES.len(), after in FROM..TO) {
        let rule = Rule::parse(RULES[rule]).expect("a rule in the list");
        let zone = zone(ZONES[zone_at]).expect("a zone in the list");

        let first = rule.next_after(&zone, moment(after));
        let second = first.and_then(|first| rule.next_after(&zone, first));
        let both = rule.next_n(&zone, moment(after), 2);

        prop_assert_eq!(both, vec![first.expect("a first"), second.expect("a second")]);
    }

    #[test]
    fn a_daily_rule_fires_about_once_a_day_whatever_the_clock_does(minute in 0u32..60, hour in 0u32..24, zone_at in 0..ZONES.len(), after in FROM..TO, before in 0i64..48) {
        let rule = Rule::parse(&format!("{minute} {hour} * * *")).expect("a daily rule");
        let zone = zone(ZONES[zone_at]).expect("a zone in the list");
        let after = near_a_clock_change(&zone, after, before);

        let found = rule.next_n(&zone, moment(after), 4);

        // Daylight saving moves a firing by at most an hour or two, never a day.
        let about_a_day = found.windows(2).all(|pair| (22 * 3600..=26 * 3600).contains(&(pair[1].as_second() - pair[0].as_second())));
        prop_assert!(about_a_day, "firings {found:?}");
    }

    #[test]
    fn a_daily_rule_keeps_its_wall_clock_time_on_days_that_have_it(minute in 0u32..60, hour in 0u32..24, zone_at in 0..ZONES.len(), after in FROM..TO, before in 0i64..48) {
        let rule = Rule::parse(&format!("{minute} {hour} * * *")).expect("a daily rule");
        let zone = zone(ZONES[zone_at]).expect("a zone in the list");
        let after = near_a_clock_change(&zone, after, before);

        for found in rule.next_n(&zone, moment(after), 3) {
            let local = found.to_zoned_datetime(zone.clone());
            let on_time = i64::from(local.hour()) == i64::from(hour) && i64::from(local.minute()) == i64::from(minute);
            // The one exception is a time the clock skipped that day, which fires when the clock gets there.
            // Compared as wall-clock times: a skipped hour's first minute fires at the very moment the clock jumps to.
            let asked = local.date().at(hour as i8, minute as i8, 0, 0);
            let skipped = asked.to_zoned_datetime(zone.clone()).map(|z| z.datetime() != asked).unwrap_or(true);
            prop_assert!(on_time || skipped, "fired at {local} for {minute} {hour}");
        }
    }

    #[test]
    fn on_time_slots_always_run_and_catch_up_is_bounded(
        policy in prop_oneof![Just(Missed::Skip), Just(Missed::RunOnce), Just(Missed::RunAll)],
        now in FROM..TO,
        ages in proptest::collection::vec(0i64..(3 * 24 * 3600), 0..12),
    ) {
        let mut due: Vec<Timestamp> = ages.iter().map(|age| moment(now - age)).collect();
        due.sort();
        let decided = agent_workflow::policy::decide_missed(policy, moment(now), &due);

        prop_assert_eq!(decided.len(), due.len());
        prop_assert!(decided.iter().map(|(at, _)| *at).eq(due.iter().copied()), "every slot is decided once, in order");
        let late_runs = decided.iter().filter(|(at, decision)| now - at.as_second() > GRACE_SECONDS && *decision == Decision::Run).count();
        prop_assert!(decided.iter().all(|(at, decision)| now - at.as_second() > GRACE_SECONDS || *decision == Decision::Run));
        let allowed = match policy { Missed::Skip => 0, Missed::RunOnce => 1, Missed::RunAll => RUN_ALL_CAP };
        prop_assert!(late_runs <= allowed);
    }
}
