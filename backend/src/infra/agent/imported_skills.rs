//! Skills the owner imported (docs/AGENT-PLAN.md §59): checked, kept switched off, and given to the owner's assistant only
//! once the owner turns them on. They are words the model reads; a skill can never add a tool or a permission.
//!
//! Held in memory for the roster builds (which are not async) and kept in `agent_imported_skills`.

use std::sync::RwLock;

use agent_spec::skill::Skill;
use sqlx::PgPool;

/// One imported skill, as kept.
#[derive(Debug, Clone)]
pub struct Imported {
    pub skill: Skill,
    pub on: bool,
}

/// The owner's imported skills.
#[derive(Default)]
pub struct ImportedSkills {
    kept: RwLock<Vec<Imported>>,
}

impl ImportedSkills {
    /// Every imported skill, by name.
    pub fn all(&self) -> Vec<Imported> {
        self.kept
            .read()
            .map(|kept| kept.clone())
            .unwrap_or_else(|poisoned| poisoned.into_inner().clone())
    }

    /// The skills the owner turned on, for a run's shelf.
    pub fn turned_on(&self) -> Vec<Skill> {
        self.all()
            .into_iter()
            .filter(|imported| imported.on)
            .map(|imported| imported.skill)
            .collect()
    }

    fn replace(&self, all: Vec<Imported>) {
        match self.kept.write() {
            Ok(mut kept) => *kept = all,
            Err(poisoned) => *poisoned.into_inner() = all,
        }
    }

    /// Reads the saved skills, at boot. One whose text no longer passes the checks is left out and logged.
    pub async fn restore(&self, pool: &PgPool) {
        let rows: Vec<(String, bool)> =
            sqlx::query_as("select text, on_for_owner from agent_imported_skills order by name")
                .fetch_all(pool)
                .await
                .unwrap_or_else(|error| {
                    tracing::warn!(%error, "the imported skills could not be read");
                    Vec::new()
                });
        self.replace(
            rows.into_iter()
                .filter_map(|(text, on)| match Skill::parse(&text) {
                    Ok(skill) => Some(Imported { skill, on }),
                    Err(issues) => {
                        tracing::warn!(
                            ?issues,
                            "a saved imported skill no longer passes its checks"
                        );
                        None
                    }
                })
                .collect(),
        );
    }

    /// Keeps `skill`, switched off, replacing an earlier import of the same name.
    pub async fn keep(&self, pool: &PgPool, text: &str, skill: Skill) -> Result<(), sqlx::Error> {
        sqlx::query(
            "insert into agent_imported_skills (name, text, version, on_for_owner) values ($1, $2, $3, false) \
             on conflict (name) do update set text = excluded.text, version = excluded.version, \
             on_for_owner = false, imported_at = now()",
        )
        .bind(&skill.name)
        .bind(text)
        .bind(&skill.version)
        .execute(pool)
        .await?;
        let mut all = self.all();
        all.retain(|imported| imported.skill.name != skill.name);
        all.push(Imported { skill, on: false });
        all.sort_by(|a, b| a.skill.name.cmp(&b.skill.name));
        self.replace(all);
        Ok(())
    }

    /// Turns an imported skill on or off. False when there is no such skill.
    pub async fn set_on(&self, pool: &PgPool, name: &str, on: bool) -> Result<bool, sqlx::Error> {
        let changed =
            sqlx::query("update agent_imported_skills set on_for_owner = $2 where name = $1")
                .bind(name)
                .bind(on)
                .execute(pool)
                .await?
                .rows_affected();
        if changed == 0 {
            return Ok(false);
        }
        let mut all = self.all();
        for imported in all
            .iter_mut()
            .filter(|imported| imported.skill.name == name)
        {
            imported.on = on;
        }
        self.replace(all);
        Ok(true)
    }

    /// Forgets an imported skill. False when there is no such skill.
    pub async fn remove(&self, pool: &PgPool, name: &str) -> Result<bool, sqlx::Error> {
        let removed = sqlx::query("delete from agent_imported_skills where name = $1")
            .bind(name)
            .execute(pool)
            .await?
            .rows_affected();
        let mut all = self.all();
        all.retain(|imported| imported.skill.name != name);
        self.replace(all);
        Ok(removed > 0)
    }
}
