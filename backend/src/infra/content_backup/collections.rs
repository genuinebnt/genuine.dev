//! The small tables around documents that are part of what the owner wrote: series, topics,
//! tags, glossary, redirects, ideas and the settings that are content.
//!
//! Each collection is exported as a sorted JSON array and imported with plain `insert … on
//! conflict`, so the SQL below is the whole contract. Random row ids are left out: they mean
//! nothing outside the database that minted them.

use serde_json::Value;
use sqlx::PgConnection;

use crate::error::AppError;

/// Settings keys that are content or presentation the owner chose. Anything not listed (API
/// keys, the backup's own token, caches, counters) is never exported.
pub const EXPORTED_SETTINGS: [&str; 6] = [
    "site_profile",
    "site_theme",
    "navigation",
    "home_featured",
    "writing_goal",
    "ai_workflow_switches",
];

pub struct Collection {
    pub file: &'static str,
    /// Returns one `jsonb` array, sorted by the collection's natural key.
    export_sql: &'static str,
    /// `$1` is the array, `$2` whether this is a restore into a database with no writing yet.
    /// Returns the number of rows added or, on restore, replaced.
    import_sql: &'static str,
}

pub const COLLECTIONS: [Collection; 9] = [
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
        file: "content/workflows.json",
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
