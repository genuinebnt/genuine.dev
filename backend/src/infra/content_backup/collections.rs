//! The small tables around documents that are part of what the owner wrote: series, topics,
//! tags, glossary, redirects, ideas, the settings that are content, and what the owner taught
//! the assistant (routines, memories, skills, specs).
//!
//! Each collection is exported as a sorted JSON array and imported with plain `insert … on
//! conflict`, so the SQL below is the whole contract. Random row ids are left out: they mean
//! nothing outside the database that minted them.

use serde_json::Value;
use sqlx::PgConnection;

use crate::error::AppError;

/// Settings keys that are content or presentation the owner chose. Anything not listed (API
/// keys, the backup's own token, caches, counters) is never exported.
pub const EXPORTED_SETTINGS: [&str; 8] = [
    "site_profile",
    "site_theme",
    "navigation",
    "home_featured",
    "writing_goal",
    "ai_workflow_switches",
    "agent_style_sheet",
    "post_recipes",
];

pub const CONVERSATIONS_FILE: &str = "content/assistant-conversations.json";
pub const MEMORIES_FILE: &str = "content/assistant-memories.json";
pub const SKILLS_FILE: &str = "content/assistant-skills.json";
pub const WORKFLOWS_FILE: &str = "content/workflows.json";
pub const SPECS_FILE: &str = "content/assistant-specs.json";

pub struct Collection {
    pub file: &'static str,
    /// Returns one `jsonb` array, sorted by the collection's natural key.
    export_sql: &'static str,
    /// `$1` is the array, `$2` whether this is a restore into a database with no writing yet.
    /// Returns the number of rows added or, on restore, replaced.
    import_sql: &'static str,
}

pub static COLLECTIONS: [Collection; 13] = [
    Collection {
        file: "content/series.json",
        export_sql: "select coalesce(jsonb_agg(to_jsonb(s) order by s.slug), '[]'::jsonb) from \
            (select slug, name, description, status, planned_parts, outcomes, completion \
             from series where origin = 'owner') s",
        import_sql: "with added as (\
            insert into series (slug, name, description, status, planned_parts, outcomes, completion) \
            select x.slug, x.name, x.description, x.status, x.planned_parts, x.outcomes, x.completion \
            from jsonb_to_recordset($1::jsonb) as x(slug text, name text, description text, status text, \
                planned_parts text[], outcomes jsonb, completion text) \
            on conflict (slug) do nothing returning 1) select count(*) from added",
    },
    Collection {
        file: "content/topics.json",
        export_sql: "select coalesce(jsonb_agg(to_jsonb(t) order by t.key), '[]'::jsonb) from \
            (select key, label, tone, color, description, cover, start_here from topics) t",
        import_sql: "with added as (\
            insert into topics (key, label, tone, color, description, cover, start_here) \
            select x.key, x.label, x.tone, x.color, x.description, x.cover, x.start_here \
            from jsonb_to_recordset($1::jsonb) as x(key text, label text, tone text, color text, \
                description text, cover text, start_here text[]) \
            on conflict (key) do update set label = excluded.label, tone = excluded.tone, \
                color = excluded.color, description = excluded.description, cover = excluded.cover, \
                start_here = excluded.start_here where $2::boolean \
            returning 1) select count(*) from added",
    },
    Collection {
        file: "content/tags.json",
        export_sql: "select coalesce(jsonb_agg(to_jsonb(t) order by t.slug), '[]'::jsonb) from \
            (select slug, name, accent from tags) t",
        import_sql: "with added as (\
            insert into tags (id, slug, name, accent) \
            select gen_random_uuid(), x.slug, x.name, x.accent \
            from jsonb_to_recordset($1::jsonb) as x(slug text, name text, accent text) \
            on conflict (slug) do nothing returning 1) select count(*) from added",
    },
    Collection {
        file: "content/tag-aliases.json",
        export_sql: "select coalesce(jsonb_agg(to_jsonb(t) order by t.alias), '[]'::jsonb) from \
            (select alias, tag, created_at from tag_aliases) t",
        import_sql: "with added as (\
            insert into tag_aliases (alias, tag, created_at) \
            select x.alias, x.tag, x.created_at \
            from jsonb_to_recordset($1::jsonb) as x(alias text, tag text, created_at timestamptz) \
            on conflict (alias) do nothing returning 1) select count(*) from added",
    },
    Collection {
        file: "content/glossary.json",
        export_sql: "select coalesce(jsonb_agg(to_jsonb(g) order by lower(g.term)), '[]'::jsonb) from \
            (select term, definition, created_at, updated_at from glossary_terms) g",
        import_sql: "with added as (\
            insert into glossary_terms (id, term, definition, created_at, updated_at) \
            select gen_random_uuid(), x.term, x.definition, x.created_at, x.updated_at \
            from jsonb_to_recordset($1::jsonb) as x(term text, definition text, \
                created_at timestamptz, updated_at timestamptz) \
            on conflict do nothing returning 1) select count(*) from added",
    },
    Collection {
        file: "content/redirects.json",
        export_sql: "select coalesce(jsonb_agg(to_jsonb(r) order by r.from_path), '[]'::jsonb) from \
            (select from_path, to_path, kind, created_at from redirects) r",
        import_sql: "with added as (\
            insert into redirects (from_path, to_path, kind, created_at) \
            select x.from_path, x.to_path, x.kind, x.created_at \
            from jsonb_to_recordset($1::jsonb) as x(from_path text, to_path text, kind text, \
                created_at timestamptz) \
            on conflict (from_path) do nothing returning 1) select count(*) from added",
    },
    Collection {
        file: "content/ideas.json",
        export_sql: "select coalesce(jsonb_agg(to_jsonb(i) order by i.created_at, i.title), '[]'::jsonb) from \
            (select title, topic, target_date, note, promoted_slug, created_at from content_ideas) i",
        import_sql: "with added as (\
            insert into content_ideas (id, title, topic, target_date, note, promoted_slug, created_at) \
            select gen_random_uuid(), x.title, x.topic, x.target_date, x.note, x.promoted_slug, x.created_at \
            from jsonb_to_recordset($1::jsonb) as x(title text, topic text, target_date date, \
                note text, promoted_slug text, created_at timestamptz) \
            where not exists (select 1 from content_ideas c where c.title = x.title and c.created_at = x.created_at) \
            returning 1) select count(*) from added",
    },
    Collection {
        file: WORKFLOWS_FILE,
        // The definitions and every saved version, nothing that ran: slots, timers, runs and inbound tokens are runtime state
        // (a token is a secret, and a restored routine must be switched on again on purpose).
        export_sql: "select coalesce(jsonb_agg(to_jsonb(w) order by w.name), '[]'::jsonb) from \
            (select w.name, w.version, w.definition, w.hash, w.created_at, \
                coalesce((select jsonb_agg(jsonb_build_object('version', v.version, 'definition', v.definition, \
                    'hash', v.hash, 'created_at', v.created_at) order by v.version) \
                    from agent_workflow_versions v where v.workflow_id = w.id), '[]'::jsonb) as versions \
             from agent_workflows w) w",
        import_sql: "with incoming as (\
                select x.name, x.version, x.definition, x.hash, x.created_at, x.versions \
                from jsonb_to_recordset($1::jsonb) as x(name text, version integer, definition jsonb, \
                    hash text, created_at timestamptz, versions jsonb)), \
            added as (\
                insert into agent_workflows (name, enabled, version, definition, hash, created_at) \
                select name, false, version, definition, hash, created_at from incoming \
                on conflict (name) do nothing returning id, name), \
            kept as (\
                insert into agent_workflow_versions (workflow_id, version, definition, hash, created_at) \
                select added.id, (v->>'version')::integer, v->'definition', v->>'hash', (v->>'created_at')::timestamptz \
                from added join incoming on incoming.name = added.name, \
                    jsonb_array_elements(incoming.versions) v \
                returning 1) \
            select count(*) from added",
    },
    Collection {
        file: CONVERSATIONS_FILE,
        // Deleted conversations stay behind, and so do turns still being answered and vectors, which the server makes again.
        // The one a conversation is open at is the last that is in the file, not one still being answered.
        // Ids are kept, unlike elsewhere: they are what stops a second import from repeating a conversation.
        export_sql: "select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at, t.id), '[]'::jsonb) from \
            (select t.id, t.title, t.pinned, t.archived_at, t.about_scope, t.about_ref, \
                (select u.run_id from agent_thread_turns u where u.run_id in (select w.run_id from agent_turns_of(t.id) w) and u.status <> 'running' \
                    order by (u.run_id = t.tip_run) desc nulls last, u.created_at desc, u.run_id desc limit 1) as tip_run, \
                t.created_at, t.updated_at, \
                coalesce((select jsonb_agg(jsonb_build_object('run_id', u.run_id, 'after_run', u.after_run, 'prompt', u.prompt, 'reply_to', u.reply_to, 'reply_quote', u.reply_quote, 'answer', u.answer, \
                    'status', u.status, 'findings', u.findings, 'outside_text', u.outside_text, 'flagged_at', u.flagged_at, 'flag_note', u.flag_note, \
                    'rated_good', r.good, 'rated_reason', r.reason, 'rated_at', r.rated_at, 'created_at', u.created_at) order by u.created_at, u.run_id) \
                    from agent_thread_turns u left join agent_answer_ratings r on r.run_id = u.run_id where u.run_id in (select w.run_id from agent_turns_of(t.id) w) and u.status <> 'running'), '[]'::jsonb) as turns \
             from agent_threads t where t.deleted_at is null) t",
        // A conversation the database has, deleted or not, is left as it is. A copy carries the turns it shares, so they come
        // back once for both. A file from before turns named the one they follow is linked in the order they were asked.
        import_sql: "with incoming as (\
                select x.* from jsonb_to_recordset($1::jsonb) as x(id uuid, title text, pinned boolean, archived_at timestamptz, \
                    about_scope text, about_ref text, tip_run uuid, created_at timestamptz, updated_at timestamptz, turns jsonb)), \
            asked as (\
                select u.*, i.id as thread_id, i.tip_run, \
                    lag(u.run_id) over (partition by i.id order by u.created_at, u.run_id) as asked_before, \
                    row_number() over (partition by i.id order by (u.run_id = i.tip_run) desc nulls last, u.created_at desc, u.run_id desc) as from_last \
                from incoming i cross join lateral jsonb_to_recordset(i.turns) as u(run_id uuid, after_run uuid, prompt text, reply_to uuid, reply_quote text, answer text, \
                    status text, findings jsonb, outside_text boolean, flagged_at timestamptz, flag_note text, rated_good boolean, rated_reason text, rated_at timestamptz, \
                    created_at timestamptz)), \
            added as (\
                insert into agent_threads (id, title, pinned, archived_at, about_scope, about_ref, tip_run, created_at, updated_at) \
                select i.id, i.title, i.pinned, i.archived_at, i.about_scope, i.about_ref, \
                    (select a.run_id from asked a where a.thread_id = i.id and a.from_last = 1), i.created_at, i.updated_at from incoming i \
                on conflict (id) do nothing returning id), \
            said as (\
                insert into agent_thread_turns (run_id, after_run, thread_id, prompt, reply_to, reply_quote, answer, status, findings, outside_text, flagged_at, flag_note, created_at) \
                select u.run_id, case when u.tip_run is null then u.asked_before \
                        else (select p.run_id from asked p where p.thread_id = u.thread_id and p.run_id = u.after_run) end, \
                    u.thread_id, u.prompt, u.reply_to, u.reply_quote, u.answer, u.status, u.findings, coalesce(u.outside_text, true), u.flagged_at, u.flag_note, u.created_at \
                from asked u join added on added.id = u.thread_id \
                on conflict (run_id) do nothing returning run_id), \
            rated as (\
                insert into agent_answer_ratings (run_id, good, reason, rated_at) \
                select u.run_id, u.rated_good, u.rated_reason, coalesce(u.rated_at, now()) from asked u join said on said.run_id = u.run_id \
                where u.rated_good is not null on conflict (run_id) do nothing) \
            select count(*) from added",
    },
    Collection {
        file: MEMORIES_FILE,
        // Trashed and refused notes stay behind. Vectors are rebuilt by the server and run ids mean nothing elsewhere.
        export_sql: "select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at, m.body), '[]'::jsonb) from \
            (select body, scope, scope_ref, state, always, origin, created_at, updated_at from agent_memories \
             where trashed_at is null and state <> 'rejected') m",
        // A note the database has in any state is left as it is, so a restore never brings back one that was trashed.
        import_sql: "with added as (\
            insert into agent_memories (id, body, scope, scope_ref, state, always, origin, created_at, updated_at) \
            select gen_random_uuid(), x.body, x.scope, x.scope_ref, x.state, x.always, x.origin, x.created_at, x.updated_at \
            from jsonb_to_recordset($1::jsonb) as x(body text, scope text, scope_ref text, state text, always boolean, \
                origin text, created_at timestamptz, updated_at timestamptz) \
            where not exists (select 1 from agent_memories m where m.body = x.body and m.scope = x.scope \
                and m.scope_ref is not distinct from x.scope_ref) \
            returning 1) select count(*) from added",
    },
    Collection {
        file: SKILLS_FILE,
        export_sql: "select coalesce(jsonb_agg(to_jsonb(s) order by s.name), '[]'::jsonb) from \
            (select name, text, version, imported_at from agent_imported_skills) s",
        // A restored skill is switched off, like a restored routine: its text is instructions the owner turns on again.
        import_sql: "with added as (\
            insert into agent_imported_skills (name, text, version, on_for_owner, imported_at) \
            select x.name, x.text, x.version, false, x.imported_at \
            from jsonb_to_recordset($1::jsonb) as x(name text, text text, version text, imported_at timestamptz) \
            on conflict (name) do nothing returning 1) select count(*) from added",
    },
    Collection {
        file: SPECS_FILE,
        export_sql: "select coalesce(jsonb_agg(to_jsonb(s) order by s.name, s.version), '[]'::jsonb) from \
            (select name, version, toml, content_hash, note, created_at from agent_specs) s",
        import_sql: "with added as (\
            insert into agent_specs (name, version, toml, content_hash, note, created_at) \
            select x.name, x.version, x.toml, x.content_hash, x.note, x.created_at \
            from jsonb_to_recordset($1::jsonb) as x(name text, version integer, toml text, content_hash text, \
                note text, created_at timestamptz) \
            on conflict (name, version) do nothing returning 1) select count(*) from added",
    },
    Collection {
        file: "content/settings.json",
        export_sql: "select coalesce(jsonb_object_agg(key, value order by key), '{}'::jsonb) \
            from site_settings where key = any($1)",
        import_sql: "with added as (\
            insert into site_settings (key, value) \
            select e.key, e.value from jsonb_each($1::jsonb) e where e.key = any($3) \
            on conflict (key) do update set value = excluded.value, updated_at = now() where $2::boolean \
            returning 1) select count(*) from added",
    },
];

/// The files of a backup that hold the assistant's data: what an export of the assistant alone is made of.
const ASSISTANT_FILES: [&str; 5] = [
    CONVERSATIONS_FILE,
    MEMORIES_FILE,
    SKILLS_FILE,
    SPECS_FILE,
    WORKFLOWS_FILE,
];

/// The collections that hold the assistant's data.
pub fn assistant_collections() -> impl Iterator<Item = &'static Collection> {
    COLLECTIONS
        .iter()
        .filter(|collection| ASSISTANT_FILES.contains(&collection.file))
}

impl Collection {
    /// The collection's current rows as JSON.
    pub async fn export(&self, conn: &mut PgConnection) -> Result<Value, AppError> {
        let query = sqlx::query_scalar::<_, Value>(self.export_sql);
        let query = if self.file.ends_with("settings.json") {
            query.bind(EXPORTED_SETTINGS.to_vec())
        } else {
            query
        };
        Ok(query.fetch_one(conn).await?)
    }

    /// Adds what the database lacks and returns how many rows changed. With `restore`, rows the
    /// database already has are replaced for collections that start with defaults (topics, settings).
    pub async fn import(
        &self,
        conn: &mut PgConnection,
        rows: &Value,
        restore: bool,
    ) -> Result<i64, AppError> {
        let query = sqlx::query_scalar::<_, i64>(self.import_sql).bind(rows);
        let query = if self.import_sql.contains("$2") {
            query.bind(restore)
        } else {
            query
        };
        let query = if self.import_sql.contains("$3") {
            query.bind(EXPORTED_SETTINGS.to_vec())
        } else {
            query
        };
        Ok(query.fetch_one(conn).await?)
    }
}
