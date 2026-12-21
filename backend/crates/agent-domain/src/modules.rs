//! Sandboxed WebAssembly modules (plan §58 rung 9): what a contract may declare and what a `wasm` tool may bind to. The
//! contract only describes and pins a module; running it is the host's sandbox service, behind the dispatch port.

use std::collections::{BTreeMap, BTreeSet};

use agent_core::EffectClass;

use crate::{AudienceCaps, DomainContract, HostBindings, ModuleDecl, ToolDecl, WasmCall};

fn is_identifier(text: &str) -> bool {
    !text.is_empty()
        && text.len() <= 64
        && text.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
        && text.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
}

/// Whether `text` is 64 lower-case hex digits.
pub(crate) fn is_sha256(text: &str) -> bool {
    text.len() == 64
        && text
            .chars()
            .all(|c| c.is_ascii_digit() || ('a'..='f').contains(&c))
}

/// Checks every module and returns the sound ones by name.
pub(crate) fn check_modules<'a>(
    contract: &'a DomainContract,
    host: &HostBindings,
    limits: &BTreeMap<String, AudienceCaps>,
    problems: &mut Vec<String>,
) -> BTreeMap<&'a str, &'a ModuleDecl> {
    let mut sound = BTreeMap::new();
    for module in &contract.modules {
        let before = problems.len();
        let what = format!("module {}", module.name);
        if !is_identifier(&module.name) {
            problems.push(format!(
                "{what}: the name must be letters, digits and `_`, starting with a letter"
            ));
        }
        if sound.contains_key(module.name.as_str()) {
            problems.push(format!("{what}: the name is used twice"));
        }
        if module.description.trim().is_empty() || module.description.contains('\n') {
            problems.push(format!(
                "{what}: needs a one-line description the owner reads before turning it on"
            ));
        }
        if !is_sha256(&module.sha256) {
            problems.push(format!(
                "{what}: sha256 must be 64 lower-case hex digits, the hash of the module's bytes"
            ));
        }
        if module.audiences.is_empty() {
            problems.push(format!("{what}: lists no audience"));
        }
        for audience in &module.audiences {
            if !limits.contains_key(audience) {
                problems.push(format!(
                    "{what}: audience `{audience}` is not one the host serves"
                ));
            } else if !host.wasm.audiences.contains(audience) {
                problems.push(format!(
                    "{what}: the host runs no sandboxed modules for `{audience}`"
                ));
            }
        }
        let mut capabilities = BTreeSet::new();
        for capability in &module.capabilities {
            if !capabilities.insert(capability.as_str()) {
                problems.push(format!("{what}: capability `{capability}` is listed twice"));
            }
            match host.wasm.capabilities.get(capability) {
                None => problems.push(format!(
                    "{what}: the host has no function `{capability}` to give a module"
                )),
                Some(granted) => {
                    for audience in module.audiences.iter().filter(|a| !granted.contains(*a)) {
                        problems.push(format!(
                            "{what}: `{capability}` is not one the host lets `{audience}`'s modules have"
                        ));
                    }
                }
            }
        }
        problems.extend(
            module
                .limits
                .problems(&host.wasm.ceiling)
                .into_iter()
                .map(|problem| format!("{what}: {problem}")),
        );
        for test in &module.tests {
            if test.name.trim().is_empty() {
                problems.push(format!("{what}: a test has no name"));
            }
            if test.export.as_deref().is_some_and(|e| !is_identifier(e)) {
                problems.push(format!(
                    "{what}: test `{}` names an export that is not an identifier",
                    test.name
                ));
            }
        }
        if problems.len() == before {
            sound.insert(module.name.as_str(), module);
        }
    }
    sound
}

/// What is wrong with binding `decl` to `export` of `module`, if anything.
pub(crate) fn check_wasm_tool(
    decl: &ToolDecl,
    module: Option<&ModuleDecl>,
    name: &str,
    export: &str,
    problems: &mut Vec<String>,
) {
    let tool = &decl.name;
    let Some(module) = module else {
        problems.push(format!("{tool}: there is no usable module `{name}`"));
        return;
    };
    if !is_identifier(export) {
        problems.push(format!(
            "{tool}: the export `{export}` must be letters, digits and `_`"
        ));
    }
    // A module can only answer with data: it has no way to store a proposal or reach outside, so any other effect class
    // would claim a power it cannot have.
    if decl.effect != EffectClass::Read {
        problems.push(format!(
            "{tool}: a sandboxed tool can only read; its effect must be `read`"
        ));
    }
    for audience in decl
        .audiences
        .iter()
        .filter(|a| !module.audiences.contains(*a))
    {
        problems.push(format!(
            "{tool}: open to `{audience}`, which module `{name}` does not serve"
        ));
    }
}

/// The call the sandbox receives for `export` of `module`.
pub(crate) fn call_for(module: &ModuleDecl, export: &str) -> WasmCall {
    WasmCall {
        module: module.name.clone(),
        sha256: module.sha256.clone(),
        export: export.to_owned(),
        capabilities: module.capabilities.iter().cloned().collect(),
        limits: module.limits,
    }
}
