//! The site-setting tools (docs/AGENT-PLAN.md §60 batch 2, tier T2): `settings.set_theme`, `set_fonts`, `set_layout`,
//! `set_navigation`, `set_profile`, `set_featured`, `set_topic`, `set_writing_goal`, `set_digest`,
//! `set_notice` and `set_search`. Each setting is one stored value
//! the public pages render with, so they share one recipe: read the value as the site serves it, lay the requested fields
//! over it, check the result the way the setting's own route does, and write it back whole. The owner's yes on the Allow
//! card is the press. The journal keeps the whole value before and after, so Undo puts the whole value back, and refuses
//! when the setting was changed by hand since.
//!
//! Adding a setting is a row in [`SETTINGS`], its checked type, and its words on the frontend.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::Request;
use super::undo::Reversal;
use super::writes::{asks_words, made_note, send, take_back, with_note, within_daily_limit};
use crate::domain::search_settings::SearchSettings;
use crate::domain::site_notice::SiteNotice;
use crate::domain::{
    DigestSettings, DomainError, FeaturedPosts, FontSettings, NavigationSettings, SiteLayout,
    SiteProfile, SiteTheme, Topic, WritingGoal, validate_topics,
};

/// The journal side every setting is kept under: `{"setting": <the whole value>}`.
const SIDE: &str = "setting";
const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

/// One site setting the assistant may change.
struct Setting {
    /// The tool's name, which is also what the journal row's tool column holds.
    tool: &'static str,
    /// The setting as the owner's Settings pages name it, kept as the journal row's target.
    name: &'static str,
    read_uri: &'static str,
    write_uri: &'static str,
    /// For a list whose entries are told apart by a field (the topics): the field. The tool then changes or adds one
    /// entry, and the journal keeps the whole list.
    keyed_by: Option<&'static str>,
    /// What the setting is, for the model.
    description: &'static str,
    properties: fn() -> Value,
    required: &'static [&'static str],
    /// Reads a value the way the setting's route does, and says why it would be refused. The answer is the value as it
    /// is stored, so two values that mean the same compare equal.
    check: fn(Value) -> Result<Value, String>,
}

impl Setting {
    /// A setting can hold switches that are the owner's alone (making their own saves wait for a deploy), so only the
    /// fields the tool describes can be changed.
    fn offers(&self, field: &str) -> bool {
        (self.properties)().get(field).is_some()
    }
}

fn checked<T>(value: Value, validate: fn(&T) -> Result<(), DomainError>) -> Result<Value, String>
where
    T: DeserializeOwned + Serialize,
{
    let parsed: T = serde_json::from_value(value).map_err(|error| error.to_string())?;
    validate(&parsed).map_err(|error| error.to_string())?;
    serde_json::to_value(parsed).map_err(|error| error.to_string())
}

pub const THEME: &str = "settings.set_theme";
pub const FONTS: &str = "settings.set_fonts";
pub const LAYOUT: &str = "settings.set_layout";
pub const NAVIGATION: &str = "settings.set_navigation";
pub const PROFILE: &str = "settings.set_profile";
pub const FEATURED: &str = "settings.set_featured";
pub const TOPIC: &str = "settings.set_topic";
pub const WRITING_GOAL: &str = "settings.set_writing_goal";
pub const DIGEST: &str = "settings.set_digest";
pub const NOTICE: &str = "settings.set_notice";
pub const SEARCH: &str = "settings.set_search";

static SETTINGS: [Setting; 11] = [
    Setting {
        tool: THEME,
        name: "theme",
        read_uri: "/api/theme",
        write_uri: "/api/admin/theme",
        keyed_by: None,
        description: "Proposes the site's colour themes: the mode a first-time visitor opens it in, the family and accent they see in \
                      dark and in light mode, the families the header's picker offers, and whether the multicolour accent words \
                      animate. Send only what changes; a change meant for both modes sends both.",
        properties: || {
            let accent = format!(
                "{}, a #rrggbb colour, or null for the theme's own",
                crate::domain::ACCENT_KEYS.join(", ")
            );
            json!({
                "default_mode": { "type": "string", "enum": ["system", "light", "dark"], "description": "The mode the site opens in; system follows the visitor's device" },
                "dark_theme": { "type": "string", "enum": crate::domain::FAMILY_KEYS, "description": "The family in dark mode" },
                "dark_accent": { "type": ["string", "null"], "description": accent },
                "light_theme": { "type": "string", "enum": crate::domain::FAMILY_KEYS, "description": "The family in light mode" },
                "light_accent": { "type": ["string", "null"], "description": accent },
                "reader_families": { "type": "array", "items": { "type": "string", "enum": crate::domain::FAMILY_KEYS }, "description": "The families the picker offers; the whole list, and it must include both default families" },
                "accent_words": { "type": "boolean" }
            })
        },
        required: &[],
        check: |value| checked::<SiteTheme>(value, SiteTheme::validate),
    },
    Setting {
        tool: FONTS,
        name: "fonts",
        read_uri: "/api/fonts",
        write_uri: "/api/admin/fonts",
        keyed_by: None,
        description: "Proposes the site's fonts: the body font, the code font, and whether code ligatures show. Send only what \
                      changes.",
        properties: || {
            json!({
                "ui_font": { "type": "string", "enum": crate::domain::UI_FONT_KEYS },
                "code_font": { "type": "string", "enum": crate::domain::CODE_FONT_KEYS },
                "ligatures_enabled": { "type": "boolean" }
            })
        },
        required: &[],
        check: |value| checked::<FontSettings>(value, FontSettings::validate),
    },
    Setting {
        tool: LAYOUT,
        name: "layout",
        read_uri: "/api/layout",
        write_uri: "/api/admin/layout",
        keyed_by: None,
        description: "Proposes the page widths, in pixels: the reading column (560 to 960), the index pages (960 to 1600, or \
                      null for the full window), the left rail (240 to 440), the right rail (240 to 400), and which rails a \
                      post page shows. Send only what changes.",
        properties: || {
            json!({
                "reading_column": { "type": "integer" },
                "index_pages": { "type": ["integer", "null"] },
                "left_rail": { "type": "integer" },
                "right_rail": { "type": "integer" },
                "post_rails": { "type": "string", "enum": ["both", "contents-only", "right", "none"] }
            })
        },
        required: &[],
        check: |value| checked::<SiteLayout>(value, SiteLayout::validate),
    },
    Setting {
        tool: NAVIGATION,
        name: "navigation",
        read_uri: "/api/navigation",
        write_uri: "/api/admin/navigation",
        keyed_by: None,
        description: "Proposes the header: which areas it offers, in what order, under what label, and which controls it shows. \
                      `areas` is the whole list (every area exactly once; turn one off with enabled false instead of leaving \
                      it out); `widgets` takes only the controls that change.",
        properties: || {
            json!({
                "areas": {
                    "type": "array",
                    "description": "Every area once, in the order the header shows them",
                    "items": {
                        "type": "object",
                        "properties": {
                            "area": { "type": "string", "enum": ["writing", "series", "wiki", "explore"] },
                            "enabled": { "type": "boolean" },
                            "label": { "type": "string", "description": "At most 24 characters; empty keeps the default name" }
                        },
                        "required": ["area", "enabled"]
                    }
                },
                "widgets": {
                    "type": "object",
                    "properties": {
                        "search": { "type": "boolean" },
                        "theme": { "type": "boolean" },
                        "reading": { "type": "boolean" },
                        "clock": { "type": "boolean" },
                        "pomodoro": { "type": "boolean" }
                    }
                }
            })
        },
        required: &[],
        check: |value| checked::<NavigationSettings>(value, NavigationSettings::validate),
    },
    Setting {
        tool: PROFILE,
        name: "profile",
        read_uri: "/api/profile",
        write_uri: "/api/admin/profile",
        keyed_by: None,
        description: "Proposes the site's identity: brand name, tagline, logo and favicon addresses, social links and whether \
                      each shows, whether comments are on, and the GitHub repository whose Discussions the Library lists. Send \
                      only what changes; null clears an address.",
        properties: || {
            json!({
                "brand": { "type": "string", "description": "1 to 64 characters" },
                "tagline": { "type": "string", "description": "At most 140 characters" },
                "logo_url": { "type": ["string", "null"] },
                "favicon_url": { "type": ["string", "null"] },
                "github_url": { "type": ["string", "null"] },
                "github_enabled": { "type": "boolean" },
                "linkedin_url": { "type": ["string", "null"] },
                "linkedin_enabled": { "type": "boolean" },
                "twitter_url": { "type": ["string", "null"] },
                "twitter_enabled": { "type": "boolean" },
                "comments_enabled": { "type": "boolean" },
                "discussions_repo": { "type": ["string", "null"], "description": "owner/name" }
            })
        },
        required: &[],
        check: |value| checked::<SiteProfile>(value, SiteProfile::validate),
    },
    Setting {
        tool: FEATURED,
        name: "featured",
        read_uri: "/api/featured",
        write_uri: "/api/admin/featured",
        keyed_by: None,
        description: "Proposes the articles Home features, in order: the whole list of slugs (at most 12, each once).",
        properties: || {
            json!({
                "slugs": { "type": "array", "items": { "type": "string" }, "description": "The whole ordered list" }
            })
        },
        required: &["slugs"],
        check: |value| checked::<FeaturedPosts>(value, FeaturedPosts::validate),
    },
    Setting {
        tool: TOPIC,
        name: "topics",
        read_uri: "/api/topics",
        write_uri: "/api/admin/topics",
        keyed_by: Some("key"),
        description: "Proposes changing one topic, or adding one, by its key (lowercase, hyphenated). For an existing topic send \
                      only the fields that change; a new topic needs key, label, tone and cover.",
        properties: || {
            json!({
                "key": { "type": "string", "description": "The topic's key, as posts name it" },
                "label": { "type": "string" },
                "tone": { "type": "string", "enum": ["acc", "fnc", "vio", "grn", "warn", "bad"], "description": "The theme colour slot" },
                "color": { "type": ["string", "null"], "description": "A fixed #rrggbb that replaces the tone" },
                "description": { "type": "string" },
                "cover": { "type": "string", "enum": ["rust", "dist", "sec", "db", "sys"] },
                "start_here": { "type": "array", "items": { "type": "string" }, "description": "Up to 3 post slugs, in reading order" }
            })
        },
        required: &["key"],
        check: |value| checked::<Vec<Topic>>(value, |topics| validate_topics(topics)),
    },
    Setting {
        tool: WRITING_GOAL,
        name: "writing_goal",
        read_uri: "/api/admin/writing/goal",
        write_uri: "/api/admin/writing/goal",
        keyed_by: None,
        description: "Proposes the owner's writing goal: how many posts a month (1 to 31).",
        properties: || {
            json!({
                "posts_per_month": { "type": "integer" }
            })
        },
        required: &["posts_per_month"],
        check: |value| checked::<WritingGoal>(value, WritingGoal::validate),
    },
    Setting {
        tool: DIGEST,
        name: "digest",
        read_uri: "/api/admin/newsletter/digest",
        write_uri: "/api/admin/newsletter/digest",
        keyed_by: None,
        description: "Proposes the newsletter digest: whether sign-up offers it in place of one email per post, and how often it is sent. Switching it on emails no one by itself; subscribers who choose it get the next one.",
        properties: || {
            json!({
                "enabled": { "type": "boolean" },
                "cadence": { "type": "string", "enum": ["weekly", "monthly"] }
            })
        },
        required: &[],
        check: |value| checked::<DigestSettings>(value, |_| Ok(())),
    },
    Setting {
        tool: NOTICE,
        name: "notice",
        read_uri: "/api/admin/site-notice",
        write_uri: "/api/admin/site-notice",
        keyed_by: None,
        description: "Proposes the notice bar above every public page: its words, its tone, when it goes away by itself, and \
                      whether it shows. Readers see it as soon as it is on. Send only what changes; the notice as it is: \
                      admin.read settings.notice.",
        properties: || {
            json!({
                "enabled": { "type": "boolean", "description": "Whether readers see it" },
                "message": { "type": "string", "description": "At most 200 characters, plain text" },
                "tone": { "type": "string", "enum": ["info", "warning"] },
                "ends_at": { "type": ["string", "null"], "description": "When it goes away by itself, as 2026-12-24T18:00:00Z; null for no end" }
            })
        },
        required: &[],
        check: |value| checked::<SiteNotice>(value, SiteNotice::validate),
    },
    Setting {
        tool: SEARCH,
        name: "search",
        read_uri: "/api/admin/search-settings",
        write_uri: "/api/admin/search-settings",
        keyed_by: None,
        description: "Proposes the rules of the readers' search: words that also find another word, pages that come first for a \
                      query, and which kinds of page are searched. `synonyms` and `pins` are whole lists: read the ones there \
                      are first (admin.read settings.search) and send them with yours added.",
        properties: || {
            json!({
                "synonyms": {
                    "type": "array",
                    "description": "The whole list, at most 50; each side is one word",
                    "items": {
                        "type": "object",
                        "properties": { "term": { "type": "string", "description": "What a reader types" }, "means": { "type": "string", "description": "The word it also finds" } },
                        "required": ["term", "means"]
                    }
                },
                "pins": {
                    "type": "array",
                    "description": "The whole list, at most 50",
                    "items": {
                        "type": "object",
                        "properties": { "query": { "type": "string", "description": "Exactly what a reader searches" }, "slug": { "type": "string", "description": "The page that comes first" } },
                        "required": ["query", "slug"]
                    }
                },
                "scope": {
                    "type": "object",
                    "properties": { "posts": { "type": "boolean" }, "wiki": { "type": "boolean" }, "til": { "type": "boolean" } }
                }
            })
        },
        required: &[],
        check: |value| checked::<SearchSettings>(value, SearchSettings::validate),
    },
];

/// Whether `tool` is one of the setting tools, which is how Undo finds this pack.
pub fn owns(tool: &str) -> bool {
    SETTINGS.iter().any(|setting| setting.tool == tool)
}

fn by_name(name: &str) -> Option<&'static Setting> {
    SETTINGS.iter().find(|setting| setting.name == name)
}

/// Lays `changes` over `target`. Objects merge field by field, everything else is replaced, and a field the setting does
/// not have is refused rather than dropped, so a misspelt name cannot pass as done.
fn merge(target: &mut Value, changes: &Value, at: &str) -> Result<(), String> {
    match (target, changes) {
        (Value::Object(have), Value::Object(wanted)) => {
            for (field, value) in wanted {
                let path = if at.is_empty() {
                    field.clone()
                } else {
                    format!("{at}.{field}")
                };
                let Some(slot) = have.get_mut(field) else {
                    let known: Vec<&str> = have.keys().map(String::as_str).collect();
                    return Err(format!(
                        "there is no `{path}` to set; it has {}",
                        known.join(", ")
                    ));
                };
                merge(slot, value, &path)?;
            }
            Ok(())
        }
        (slot, value) => {
            *slot = value.clone();
            Ok(())
        }
    }
}

/// The value as the site serves it now, in stored form.
async fn read(dispatch: &dyn AdminDispatch, setting: &Setting) -> Result<Value, ToolError> {
    let (status, body) = dispatch
        .get(setting.read_uri.to_owned())
        .await
        .map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the {} failed with status {status}",
            setting.name
        )));
    }
    (setting.check)(body).map_err(|error| {
        failed(format!(
            "the stored {} could not be read: {error}",
            setting.name
        ))
    })
}

/// The setting as it is and as it would be with `args` laid over it.
async fn plan(
    dispatch: &dyn AdminDispatch,
    setting: &Setting,
    args: &Value,
) -> Result<(Value, Value), ToolError> {
    let Some(wanted) = args.as_object().filter(|fields| !fields.is_empty()) else {
        return Err(invalid("say which fields of the setting to change"));
    };
    if let Some(other) = wanted.keys().find(|field| !setting.offers(field)) {
        return Err(invalid(format!("there is no `{other}` to set")));
    }
    let before = read(dispatch, setting).await?;
    let mut working = before.clone();
    let mut added = None;
    match setting.keyed_by {
        None => merge(&mut working, args, "").map_err(invalid)?,
        Some(field) => {
            let key = wanted
                .get(field)
                .and_then(Value::as_str)
                .ok_or_else(|| invalid(format!("`{field}` is needed to say which one")))?;
            let entries = working
                .as_array_mut()
                .ok_or_else(|| failed("the stored list was not a list"))?;
            match entries
                .iter_mut()
                .find(|entry| entry.get(field).and_then(Value::as_str) == Some(key))
            {
                Some(entry) => merge(entry, args, "").map_err(invalid)?,
                None => {
                    added = Some(key.to_owned());
                    entries.push(args.clone());
                }
            }
        }
    }
    let next = (setting.check)(working)
        .map_err(|error| invalid(format!("that would be refused: {error}")))?;
    if let (Some(key), Some(field)) = (added, setting.keyed_by) {
        let entry = next
            .as_array()
            .and_then(|entries| {
                entries
                    .iter()
                    .find(|entry| entry.get(field).and_then(Value::as_str) == Some(key.as_str()))
            })
            .and_then(Value::as_object);
        if let Some(entry) = entry
            && let Some(unknown) = wanted.keys().find(|name| !entry.contains_key(*name))
        {
            return Err(invalid(format!("there is no `{unknown}` to set")));
        }
    }
    if next == before {
        return Err(invalid(
            "that leaves the setting as it is; there is nothing to change",
        ));
    }
    Ok((before, next))
}

fn put_request(setting: &Setting, value: &Value) -> Request {
    Request {
        verb: WriteVerb::Put,
        uri: setting.write_uri.to_owned(),
        body: Some(value.clone()),
    }
}

/// Puts the setting back as it was, unless it was changed since.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
    key: Option<&str>,
) -> Result<Reversal, ToolError> {
    let Some(setting) = by_name(&entry.target_id) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let (Some(now), Some(then)) = (entry.after.get(SIDE), entry.before.get(SIDE)) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let found = read(dispatch, setting).await?;
    if &found == then {
        return Ok(Reversal::Reversed { target: None });
    }
    if &found != now {
        return Ok(Reversal::Refused(
            "the setting was changed since, so it was left as it is. Nothing was changed"
                .to_owned(),
        ));
    }
    take_back(
        dispatch,
        entry,
        key,
        None,
        put_request(setting, then),
        "the setting could not be put back",
    )
    .await
}

struct SetSetting {
    descriptor: ToolDescriptor,
    setting: &'static Setting,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for SetSetting {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move {
            within_daily_limit(&self.pool).await?;
            plan(&*self.dispatch, self.setting, args).await.map(|_| ())
        })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            within_daily_limit(&self.pool).await?;
            let (before, next) = plan(&*self.dispatch, self.setting, &args).await?;
            // The route writes the journal row in the same transaction as the setting.
            let entry = Uuid::now_v7();
            let note = made_note(
                entry,
                self.setting.tool,
                (SIDE, self.setting.name),
                &json!({ SIDE: before }),
                &json!({ SIDE: next }),
            );
            send(
                &*self.dispatch,
                &context,
                with_note(put_request(self.setting, &next), note),
                "saving the setting",
                "there is no such setting",
            )
            .await?;
            Ok(ToolOutput::content(
                json!({ "saved": self.setting.name, "journal": entry }),
            ))
        })
    }
}

/// The pack's tools, ready to register.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
    without_card: bool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    SETTINGS
        .iter()
        .map(|setting| {
            let tool: Arc<dyn Tool> = Arc::new(SetSetting {
                descriptor: ToolDescriptor {
                    name: ToolName::new(setting.tool)?,
                    description: format!("{} {}", setting.description, asks_words(without_card)),
                    input_schema: json!({
                        "type": "object",
                        "properties": (setting.properties)(),
                        "required": setting.required,
                    }),
                    effect: EffectClass::Propose,
                    site: Site::Server,
                    timeout_ms: TIMEOUT_MS,
                    output_cap_bytes: OUTPUT_CAP_BYTES,
                    idempotency: Idempotency::Keyed,
                    requires_owner: !without_card,
                    owner_when_tainted: without_card,
                },
                setting,
                dispatch: dispatch.clone(),
                pool: pool.clone(),
            });
            Ok(tool)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn merge_lays_fields_over_the_value_and_refuses_unknown_ones() {
        let mut value = json!({ "widgets": { "clock": true, "search": true }, "areas": [1, 2] });
        merge(
            &mut value,
            &json!({ "widgets": { "clock": false }, "areas": [3] }),
            "",
        )
        .expect("merge");
        assert_eq!(
            value,
            json!({ "widgets": { "clock": false, "search": true }, "areas": [3] })
        );
        let error = merge(&mut value, &json!({ "widgets": { "radio": true } }), "")
            .expect_err("unknown field");
        assert!(error.contains("widgets.radio"), "{error}");
    }

    #[test]
    fn every_setting_has_a_unique_tool_and_name_and_a_readable_default() {
        for (index, setting) in SETTINGS.iter().enumerate() {
            assert!(
                SETTINGS[index + 1..]
                    .iter()
                    .all(|other| other.tool != setting.tool && other.name != setting.name)
            );
            assert!(ToolName::new(setting.tool).is_ok());
        }
        for (setting, stored) in [
            (&SETTINGS[0], json!(SiteTheme::default())),
            (&SETTINGS[1], json!(FontSettings::default())),
            (&SETTINGS[2], json!(SiteLayout::default())),
            (&SETTINGS[3], json!(NavigationSettings::default())),
            (&SETTINGS[4], json!(SiteProfile::default())),
            (&SETTINGS[5], json!(FeaturedPosts::default())),
            (&SETTINGS[7], json!(WritingGoal::default())),
            (&SETTINGS[8], json!(DigestSettings::default())),
            (&SETTINGS[9], json!(SiteNotice::default())),
            (&SETTINGS[10], json!(SearchSettings::default())),
        ] {
            let canonical = (setting.check)(stored.clone()).expect(setting.name);
            assert_eq!(canonical, stored, "{} stores what it reads", setting.name);
        }
    }

    #[test]
    fn the_switch_that_holds_the_owners_saves_is_not_the_assistants_to_flip() {
        let notice = by_name("notice").expect("the notice");
        assert!(notice.offers("message"));
        assert!(!notice.offers("read_only_during_deploy"));
    }

    #[test]
    fn a_checked_value_is_refused_the_way_the_route_would() {
        let layout = (SETTINGS[2].check)(json!({
            "reading_column": 1200, "index_pages": null, "left_rail": 360,
            "right_rail": 320, "post_rails": "both"
        }));
        assert!(layout.is_err());
    }
}
