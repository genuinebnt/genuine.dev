## Agent specs editor (A11, board AgentWorkflows)
- Settings > Agent specs: a form and the TOML beside it, both editable; spec checks against the installed packs and the host's caps; save as the next version, diff against any stored version, copy and paste TOML.
- `agent_specs` table (migration), `GET/POST /admin/agent/specs`, `/check`, `/render`, `/{name}/{version}`; `AgentSpec::to_toml`; `agent_pack::spec_check`.
- Removed two stale `admin_ops` EXCLUDED rows for `/admin/agent/runs/{id}/flag`, which is a const-path route the classification test does not scan; that test was failing on master.
