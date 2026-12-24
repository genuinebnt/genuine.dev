//! Reading an npm package's type definitions for `lookup.docs` (docs/AGENT-PLAN.md §61 `docs.lookup`): how a function, a
//! type or one of its members is declared in the release a post is about, and whether its author marked it deprecated. The
//! files come from cdn.jsdelivr.net, which serves what npm holds one file at a time; a package that ships no types is read
//! through its `@types` package, and a Node module through `@types/node`. A name is followed through the files that pass it
//! on, up to a fixed number of them.

mod syntax;

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};

use agent_ports::BoxFuture;
use futures_util::future::join_all;
use serde_json::{Value, json};

use self::syntax::{Declared, Import, Member, Module};
use crate::app::ports::SourceUnavailable;
use crate::infra::reference_lookup::valid_npm_name;

const HOST: &str = "https://cdn.jsdelivr.net/npm";
/// How many files one lookup may read. `d3` passes on thirty packages, the most among those tried.
const MAX_FILES: usize = 60;
/// How many hand-ons (an import, a re-export, a base class) one name may go through.
const MAX_STEPS: usize = 14;
const MAX_PATH_CHARS: usize = 160;
const MAX_TEXT_CHARS: usize = 1_200;
const MAX_OVERLOADS: usize = 5;
const MAX_MEMBERS: usize = 60;

/// Node's own modules that are imported without `node:` as well.
const NODE_MODULES: [&str; 30] = [
    "assert",
    "async_hooks",
    "buffer",
    "child_process",
    "cluster",
    "console",
    "crypto",
    "dgram",
    "diagnostics_channel",
    "dns",
    "events",
    "fs",
    "http",
    "http2",
    "https",
    "module",
    "net",
    "os",
    "path",
    "perf_hooks",
    "process",
    "querystring",
    "readline",
    "stream",
    "timers",
    "tls",
    "url",
    "util",
    "worker_threads",
    "zlib",
];

/// Where a file's text comes from: `Ok(None)` is a clean 404.
pub trait Files: Sync {
    fn file<'a>(&'a self, url: &'a str)
    -> BoxFuture<'a, Result<Option<String>, SourceUnavailable>>;
}

/// What is asked: `package` as an import writes it (`react`, `react-dom/client`, `node:fs/promises`), and a name in it with
/// its members (`useState`, `Component.setState`).
pub struct Asked {
    package: String,
    subpath: String,
    node: bool,
    segments: Vec<String>,
    version: Option<String>,
}

impl Asked {
    pub fn read(package: &str, path: &str, version: Option<&str>) -> Result<Self, String> {
        let segments: Vec<String> = path
            .trim()
            .trim_end_matches("()")
            .split('.')
            .map(str::to_owned)
            .collect();
        let named = |part: &String| {
            (1..=64).contains(&part.len())
                && part
                    .chars()
                    .all(|c| c.is_alphanumeric() || c == '_' || c == '$')
        };
        if segments.len() > 6 || !segments.iter().all(named) {
            return Err(format!(
                "`{path}` is not a name a package exports; write it like `useState` or `Component.setState`"
            ));
        }
        let (name, subpath, node) = split_specifier(package.trim())
            .ok_or_else(|| format!("`{package}` is not an npm package or a Node module"))?;
        Ok(Self {
            package: name,
            subpath,
            node,
            segments,
            version: version.map(str::to_owned),
        })
    }
}

/// An import's package, the path inside it, and whether it is one of Node's own modules (then the path is its name).
fn split_specifier(specifier: &str) -> Option<(String, String, bool)> {
    let (node, bare) = match specifier.strip_prefix("node:") {
        Some(module) => (true, module),
        None => (false, specifier),
    };
    let mut parts = bare.splitn(if bare.starts_with('@') { 3 } else { 2 }, '/');
    let first = parts.next()?;
    if node || NODE_MODULES.contains(&first) {
        return safe_path(bare).then(|| ("@types/node".to_owned(), bare.to_owned(), true));
    }
    let name = if bare.starts_with('@') {
        format!("{first}/{}", parts.next()?)
    } else {
        first.to_owned()
    };
    let subpath = parts.next().unwrap_or_default().to_owned();
    (valid_npm_name(&name) && (subpath.is_empty() || safe_path(&subpath)))
        .then_some((name, subpath, false))
}

/// A path inside a package that cannot leave it or bend an address.
fn safe_path(path: &str) -> bool {
    (1..=MAX_PATH_CHARS).contains(&path.len())
        && path
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "._-/@+$~[]".contains(c))
        && path
            .split('/')
            .all(|part| !part.is_empty() && part != "." && part != "..")
}

/// `./x` and `../y` as seen from `file`, or `None` when it leaves the package.
fn beside(file: &str, specifier: &str) -> Option<String> {
    let mut parts: Vec<&str> = file.split('/').collect();
    parts.pop();
    for part in specifier.split('/') {
        match part {
            "" | "." => {}
            ".." => {
                parts.pop()?;
            }
            _ => parts.push(part),
        }
    }
    let path = parts.join("/");
    (path.is_empty() || safe_path(&path)).then_some(path)
}

fn is_named_after(specifier: &str, name: &str) -> bool {
    let file = specifier.rsplit('/').next().unwrap_or(specifier);
    file.split('.').next() == Some(name)
}

/// The declaration files a path written without one could mean, likeliest first.
fn declaration_files(path: &str) -> Vec<String> {
    let declared = [".d.ts", ".d.mts", ".d.cts"];
    if declared.iter().any(|end| path.ends_with(end)) {
        return vec![path.to_owned()];
    }
    for (written, declared) in [
        (".mjs", ".d.mts"),
        (".mts", ".d.mts"),
        (".cjs", ".d.cts"),
        (".cts", ".d.cts"),
        (".js", ".d.ts"),
        (".ts", ".d.ts"),
    ] {
        if let Some(stem) = path.strip_suffix(written) {
            return vec![format!("{stem}{declared}")];
        }
    }
    if path.is_empty() {
        return vec!["index.d.ts".to_owned()];
    }
    vec![format!("{path}.d.ts"), format!("{path}/index.d.ts")]
}

/// The file an `exports` entry gives for types, looking into its conditions.
fn types_in(entry: &Value) -> Option<String> {
    match entry {
        Value::String(path) => Some(path.trim_start_matches("./").to_owned()),
        Value::Array(choices) => choices.iter().find_map(types_in),
        Value::Object(conditions) => ["types", "import", "module", "require", "node", "default"]
            .iter()
            .find_map(|condition| conditions.get(*condition).and_then(types_in)),
        _ => None,
    }
}

/// The files that may hold a package's types for `subpath`, in the order to try them.
fn entry_files(manifest: &Value, subpath: &str) -> Vec<String> {
    let key = if subpath.is_empty() {
        ".".to_owned()
    } else {
        format!("./{subpath}")
    };
    let mut files = Vec::new();
    let mut add = |path: &str| files.extend(declaration_files(path.trim_start_matches("./")));
    let exports = &manifest["exports"];
    if let Some(entries) = exports.as_object() {
        let whole = entries.keys().all(|name| !name.starts_with('.'));
        if whole && subpath.is_empty() {
            types_in(exports).iter().for_each(|path| add(path));
        }
        types_in(&exports[&key]).iter().for_each(|path| add(path));
        for (pattern, entry) in entries {
            if let Some((before, after)) = pattern.split_once('*')
                && let Some(star) = key
                    .strip_prefix(before)
                    .and_then(|rest| rest.strip_suffix(after))
                && let Some(path) = types_in(entry)
            {
                add(&path.replace('*', star));
            }
        }
    }
    if subpath.is_empty() {
        for field in ["types", "typings", "main"] {
            if let Some(path) = manifest[field].as_str() {
                add(path);
            }
        }
    }
    add(subpath);
    files.retain(|file| safe_path(file));
    files.dedup();
    files
}

/// A version range an address can carry; anything else (`workspace:*`, `>=1 <3`) means the newest.
fn plain_range(range: &str) -> &str {
    let number = range.trim_start_matches(['^', '~']);
    let plain = number.starts_with(|c: char| c.is_ascii_digit())
        && number
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || ".-+".contains(c));
    if plain { range } else { "latest" }
}

fn types_package(name: &str) -> String {
    format!("@types/{}", name.trim_start_matches('@').replace('/', "__"))
}

struct Package {
    name: String,
    /// The release that answered, never a range.
    version: String,
    manifest: Value,
}

/// One file of a package, or one `declare module` block in it.
#[derive(Clone)]
struct Place {
    package: Arc<Package>,
    file: String,
    module: Arc<Module>,
}

impl Place {
    /// The `declare module` block for an import, in a file that has one (`@types/node`, `svelte`), else the file itself. Of
    /// two blocks the one that declares things is taken: `fs` only passes on `node:fs`.
    fn block_for(mut self, names: &[String]) -> Self {
        let block = names
            .iter()
            .filter_map(|name| self.module.ambient.get(name))
            .max_by_key(|module| module.declared.len());
        if let Some(block) = block.cloned() {
            self.module = block;
        }
        self
    }
}

/// Where names are looked up from: a file, and the namespaces around the declaration that asks, innermost last.
#[derive(Clone)]
struct Scope {
    place: Place,
    inside: Vec<Arc<Module>>,
}

#[derive(Clone)]
enum Found {
    Whole(Place),
    Declared(Scope, Vec<Arc<Declared>>),
    /// A member of a class, an interface or an enum, with every overload, and the opening line of what it is on.
    Member {
        place: Place,
        of: String,
        overloads: Vec<Member>,
    },
}

type Looked<T> = Result<Option<T>, SourceUnavailable>;

struct Walk<'f, F: Files> {
    files: &'f F,
    read: Mutex<HashMap<String, Option<Arc<Module>>>>,
    packages: Mutex<HashMap<String, Option<Arc<Package>>>>,
    /// Set when a trail was given up on, at a limit or at a file that is not there, so "not found" is not claimed.
    cut: AtomicBool,
}

/// What the type definitions say about `asked`.
pub async fn look_up<F: Files>(files: &F, asked: &Asked) -> Result<Value, SourceUnavailable> {
    let walk = Walk {
        files,
        read: Mutex::default(),
        packages: Mutex::default(),
        cut: AtomicBool::new(false),
    };
    let version = asked.version.as_deref().unwrap_or("latest");
    let Some(package) = walk.package(&asked.package, version).await? else {
        return Ok(json!({
            "found": false,
            "note": match &asked.version {
                Some(version) => format!("npm has no `{}` with the version {version}", asked.package),
                None => format!("npm has no package named `{}`", asked.package),
            },
        }));
    };
    let Some(place) = walk.types_of(&package, &asked.subpath, asked.node).await? else {
        return Ok(json!({
            "found": false,
            "release": package.version,
            "note": "the package exists, but neither it nor an @types package for it has type definitions for that import, \
                     so nothing here can say whether the name exists",
        }));
    };
    let from = json!({ "package": place.package.name, "release": place.package.version });
    let mut answer = match walk.path(place, &asked.segments).await? {
        Some(found) => described(&found),
        None if walk.cut.load(Ordering::Relaxed) => json!({
            "found": false,
            "note": "the types pass names on through files that could not all be read here, so it was not found; that does \
                     not mean it is missing",
        }),
        None => json!({
            "found": false,
            "note": "the type definitions of this release do not declare that name where it was asked for; it may have been \
                     renamed or removed, or be exported from another path of the package",
        }),
    };
    answer["release"] = json!(package.version);
    answer["types_from"] = from;
    Ok(answer)
}

impl<F: Files> Walk<'_, F> {
    fn gave_up<T>(&self) -> Option<T> {
        self.cut.store(true, Ordering::Relaxed);
        None
    }

    async fn package(&self, name: &str, range: &str) -> Looked<Arc<Package>> {
        let url = format!("{HOST}/{name}@{range}/package.json");
        if let Some(known) = kept(&self.packages, &url) {
            return Ok(known);
        }
        let manifest: Option<Value> = self
            .files
            .file(&url)
            .await?
            .and_then(|text| serde_json::from_str(&text).ok());
        let package = manifest.and_then(|manifest| {
            let version = manifest["version"].as_str()?.to_owned();
            Some(Arc::new(Package {
                name: name.to_owned(),
                version,
                manifest,
            }))
        });
        keep(&self.packages, url, package.clone());
        Ok(package)
    }

    /// Reads the first of `files` the package has.
    async fn open(&self, package: &Arc<Package>, files: &[String]) -> Looked<Place> {
        for file in files {
            if let Some(module) = self.module(package, file).await? {
                return Ok(Some(Place {
                    package: package.clone(),
                    file: file.clone(),
                    module,
                }));
            }
        }
        Ok(None)
    }

    /// One file, with what the files it refers to add to it.
    async fn module(&self, package: &Arc<Package>, file: &str) -> Looked<Arc<Module>> {
        let url = |file: &str| format!("{HOST}/{}@{}/{file}", package.name, package.version);
        let address = url(file);
        if let Some(known) = kept(&self.read, &address) {
            return Ok(known);
        }
        if locked(&self.read).len() >= MAX_FILES {
            return Ok(self.gave_up());
        }
        let mut module = self
            .files
            .file(&address)
            .await?
            .map(|text| syntax::read(&text));
        if let Some(module) = &mut module {
            let beside_it: Vec<String> = module
                .references
                .iter()
                .filter_map(|path| beside(file, path))
                .collect();
            let addresses: Vec<String> = beside_it.iter().map(|file| url(file)).collect();
            let texts = join_all(addresses.iter().map(|url| self.files.file(url))).await;
            for (from, text) in beside_it.iter().zip(texts) {
                let Some(text) = text? else { continue };
                for (name, added) in syntax::read(&text).ambient {
                    let target = beside(from, &name).filter(|_| name.starts_with('.'));
                    if target
                        .is_some_and(|path| declaration_files(&path).iter().any(|one| one == file))
                    {
                        module.extend_with(&added.declared);
                    }
                }
            }
        }
        let module = module.map(Arc::new);
        keep(&self.read, address, module.clone());
        Ok(module)
    }

    /// The types of a package at `subpath`: its own, else those of the `@types` package nearest to its release.
    async fn types_of(&self, package: &Arc<Package>, subpath: &str, node: bool) -> Looked<Place> {
        let own = if node {
            declaration_files(subpath)
        } else {
            entry_files(&package.manifest, subpath)
        };
        if let Some(place) = self.open(package, &own).await? {
            let names = if node {
                vec![format!("node:{subpath}"), subpath.to_owned()]
            } else {
                vec![
                    format!("{}/{subpath}", package.name)
                        .trim_end_matches('/')
                        .to_owned(),
                ]
            };
            return Ok(Some(place.block_for(&names)));
        }
        if package.name.starts_with("@types/") {
            return Ok(None);
        }
        let typed = types_package(&package.name);
        let numbers: Vec<&str> = package.version.split('.').collect();
        let near = [
            numbers.get(..2).map(|two| two.join(".")),
            numbers.first().map(|one| (*one).to_owned()),
            Some("latest".to_owned()),
        ];
        for range in near.into_iter().flatten() {
            if let Some(types) = self.package(&typed, &range).await? {
                let files = entry_files(&types.manifest, subpath);
                return self.open(&types, &files).await;
            }
        }
        Ok(None)
    }

    /// The module `specifier` names when `place` imports it.
    async fn follow(&self, place: &Place, specifier: &str) -> Looked<Place> {
        if specifier.starts_with('.') {
            let Some(path) = beside(&place.file, specifier) else {
                return Ok(None);
            };
            return self.open(&place.package, &declaration_files(&path)).await;
        }
        let Some((name, subpath, node)) = split_specifier(specifier) else {
            return Ok(None);
        };
        if name == place.package.name {
            let package = place.package.clone();
            return self.types_of(&package, &subpath, node).await;
        }
        let range = |dependency: &str| {
            ["dependencies", "peerDependencies"]
                .iter()
                .find_map(|field| place.package.manifest[*field][dependency].as_str())
                .map(|range| plain_range(range).to_owned())
        };
        let typed = types_package(&name);
        let (wanted, range) = match (range(&name), range(&typed)) {
            (Some(range), _) => (name, range),
            (None, Some(range)) => (typed, range),
            (None, None) => (name, "latest".to_owned()),
        };
        match self.package(&wanted, &range).await? {
            Some(package) => self.types_of(&package, &subpath, node).await,
            None => Ok(None),
        }
    }

    /// The name `public` as importing `place` gives it.
    fn export_of<'s>(
        &'s self,
        place: Place,
        public: String,
        steps: usize,
    ) -> BoxFuture<'s, Looked<Found>> {
        Box::pin(async move {
            if steps >= MAX_STEPS {
                return Ok(self.gave_up());
            }
            let module = place.module.clone();
            let scope = Scope {
                place: place.clone(),
                inside: Vec::new(),
            };
            if let Some(export) = module
                .exported
                .iter()
                .find(|export| export.public == public)
            {
                let Some(from) = &export.from else {
                    return self.local(scope, export.local.clone(), steps + 1).await;
                };
                let Some(target) = self.follow(&place, from).await? else {
                    return Ok(self.gave_up());
                };
                return if export.local == "*" {
                    Ok(Some(Found::Whole(target)))
                } else {
                    self.export_of(target, export.local.clone(), steps + 1)
                        .await
                };
            }
            let declared: Vec<Arc<Declared>> = module
                .declared
                .iter()
                .filter(|declared| {
                    if public == "default" {
                        declared.default
                    } else {
                        declared.name == public && (declared.exported || module.open)
                    }
                })
                .cloned()
                .collect();
            if !declared.is_empty() {
                return Ok(Some(Found::Declared(scope, declared)));
            }
            if let Some(whole) = &module.whole {
                let itself = self.local(scope, whole.clone(), steps + 1).await?;
                return match itself {
                    Some(found) if public == "default" || public == *whole => Ok(Some(found)),
                    Some(found) => self.inside(found, public, steps + 1).await,
                    None => Ok(None),
                };
            }
            let through = async |from: String| match self.follow(&place, &from).await? {
                Some(target) => self.export_of(target, public.clone(), steps + 1).await,
                None => Ok(self.gave_up()),
            };
            // A package with a file per function (`date-fns` has hundreds) passes them all on; the one named after the
            // function is asked first, and mostly alone.
            let (likely, rest): (Vec<String>, Vec<String>) = module
                .stars
                .iter()
                .cloned()
                .partition(|from| is_named_after(from, &public));
            for from in likely {
                if let Some(found) = through(from).await? {
                    return Ok(Some(found));
                }
            }
            for found in join_all(rest.into_iter().map(through)).await {
                if let Some(found) = found? {
                    return Ok(Some(found));
                }
            }
            Ok(None)
        })
    }

    /// The name `name` as code in `scope` would mean it.
    fn local<'s>(
        &'s self,
        scope: Scope,
        name: String,
        steps: usize,
    ) -> BoxFuture<'s, Looked<Found>> {
        Box::pin(async move {
            if steps >= MAX_STEPS {
                return Ok(self.gave_up());
            }
            for depth in (0..=scope.inside.len()).rev() {
                let module = match depth {
                    0 => scope.place.module.clone(),
                    _ => scope.inside[depth - 1].clone(),
                };
                let around = Scope {
                    place: scope.place.clone(),
                    inside: scope.inside[..depth].to_vec(),
                };
                let declared = module.named(&name);
                if !declared.is_empty() {
                    return Ok(Some(Found::Declared(around, declared)));
                }
                return match module.imported.get(&name) {
                    Some(Import::Alias(path)) => self.dotted(around, path.clone(), steps + 1).await,
                    Some(Import::All { from }) => {
                        Ok(self.follow(&scope.place, from).await?.map(Found::Whole))
                    }
                    Some(Import::Named { from, name }) => {
                        match self.follow(&scope.place, from).await? {
                            Some(target) => self.export_of(target, name.clone(), steps + 1).await,
                            None => Ok(None),
                        }
                    }
                    None => continue,
                };
            }
            if let Some(global) = scope.place.module.ambient.get(syntax::GLOBAL) {
                let declared = global.named(&name);
                let inside = vec![global.clone()];
                let around = Scope {
                    place: scope.place.clone(),
                    inside,
                };
                return Ok((!declared.is_empty()).then_some(Found::Declared(around, declared)));
            }
            Ok(None)
        })
    }

    /// `A.B.C` as code in `scope` would mean it.
    async fn dotted(&self, scope: Scope, path: Vec<String>, steps: usize) -> Looked<Found> {
        let mut path = path.into_iter();
        let Some(first) = path.next() else {
            return Ok(None);
        };
        let mut found = self.local(scope, first, steps).await?;
        for name in path {
            let Some(outer) = found else { return Ok(None) };
            found = self.inside(outer, name, steps + 1).await?;
        }
        Ok(found)
    }

    /// The name `name` in what `outer` is: a module's export, a namespace's content, or a member. A class that is a namespace
    /// too is asked for its members first, the ones a snippet calls on an instance.
    fn inside<'s>(
        &'s self,
        outer: Found,
        name: String,
        steps: usize,
    ) -> BoxFuture<'s, Looked<Found>> {
        Box::pin(async move {
            let (scope, declared) = match outer {
                Found::Whole(place) => return self.export_of(place, name, steps).await,
                Found::Member { .. } => return Ok(None),
                Found::Declared(scope, declared) => (scope, declared),
            };
            let is_type = |one: &Arc<Declared>| matches!(one.kind, "class" | "interface");
            if declared.iter().any(is_type)
                && let Some(member) = self
                    .member(&scope, &declared, name.clone(), steps + 1)
                    .await?
            {
                return Ok(Some(member));
            }
            for inner in declared.iter().filter_map(|one| one.inner.clone()) {
                let mut inside = scope.inside.clone();
                inside.push(inner.clone());
                let within = Scope {
                    place: scope.place.clone(),
                    inside,
                };
                let named = inner.named(&name);
                if !named.is_empty() {
                    return Ok(Some(Found::Declared(within, named)));
                }
                if let Some(export) = inner.exported.iter().find(|one| one.public == name) {
                    return self.local(within, export.local.clone(), steps + 1).await;
                }
            }
            self.member(&scope, &declared, name, steps + 1).await
        })
    }

    /// The members called `name`, the type's own or taken from what it extends or stands for.
    async fn member(
        &self,
        scope: &Scope,
        declared: &[Arc<Declared>],
        name: String,
        steps: usize,
    ) -> Looked<Found> {
        if steps >= MAX_STEPS {
            return Ok(self.gave_up());
        }
        for one in declared {
            let own = one.members.iter().filter(|member| member.name == name);
            let overloads: Vec<Member> = own.cloned().collect();
            if !overloads.is_empty() {
                return Ok(Some(Found::Member {
                    place: scope.place.clone(),
                    of: one.head.clone(),
                    overloads,
                }));
            }
        }
        let bases: Vec<Vec<String>> = declared
            .iter()
            .flat_map(|one| one.extends.iter().chain(&one.of).cloned())
            .collect();
        for path in bases {
            let base = self.dotted(scope.clone(), path, steps + 1).await?;
            if let Some(Found::Declared(scope, base)) = base
                && let Some(member) =
                    Box::pin(self.member(&scope, &base, name.clone(), steps + 1)).await?
            {
                return Ok(Some(member));
            }
        }
        Ok(None)
    }

    async fn path(&self, place: Place, segments: &[String]) -> Looked<Found> {
        let mut found = Found::Whole(place);
        for name in segments {
            match self.inside(found, name.clone(), 0).await? {
                Some(next) => found = next,
                None => return Ok(None),
            }
        }
        Ok(Some(found))
    }
}

fn locked<T>(map: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    map.lock().unwrap_or_else(PoisonError::into_inner)
}

fn kept<T: Clone>(map: &Mutex<HashMap<String, T>>, key: &str) -> Option<T> {
    locked(map).get(key).cloned()
}

fn keep<T>(map: &Mutex<HashMap<String, T>>, key: String, value: T) {
    locked(map).insert(key, value);
}

fn page(place: &Place) -> String {
    format!(
        "{HOST}/{}@{}/{}",
        place.package.name, place.package.version, place.file
    )
}

fn texts<'a>(all: impl Iterator<Item = &'a str>) -> Vec<String> {
    all.take(MAX_OVERLOADS).map(clipped).collect()
}

fn clipped(text: &str) -> String {
    if text.chars().count() <= MAX_TEXT_CHARS {
        return text.to_owned();
    }
    let mut cut: String = text.chars().take(MAX_TEXT_CHARS).collect();
    cut.push('…');
    cut
}

/// A declaration's text when it is short, and its opening line when it is not: its members are listed beside it.
fn described(found: &Found) -> Value {
    let (scope, declared) = match found {
        Found::Whole(place) => {
            return json!({
                "found": true,
                "kind": "module",
                "page": page(place),
            });
        }
        Found::Member {
            place,
            of,
            overloads,
        } => {
            return json!({
                "found": true,
                "kind": "member",
                "of": of,
                "declarations": texts(overloads.iter().map(|one| one.text.as_str())),
                "count": overloads.len(),
                "deprecated": overloads[0].notes.deprecated,
                "since": overloads[0].notes.since,
                "page": page(place),
            });
        }
        Found::Declared(scope, declared) => (scope, declared),
    };
    let first = &declared[0];
    let whole = |one: &Declared| one.text.chars().count() <= MAX_TEXT_CHARS;
    let mut members: Vec<&str> = Vec::new();
    for one in declared.iter().filter(|one| !whole(one)) {
        let inner = one.inner.iter().flat_map(|inner| &inner.declared);
        let names = one
            .members
            .iter()
            .map(|member| member.name.as_str())
            .chain(inner.map(|declared| declared.name.as_str()));
        for name in names {
            if !members.contains(&name) {
                members.push(name);
            }
        }
    }
    let total = members.len();
    members.truncate(MAX_MEMBERS);
    json!({
        "found": true,
        "kind": first.kind,
        "declarations": texts(declared.iter().map(|one| {
            if whole(one) { one.text.as_str() } else { one.head.as_str() }
        })),
        "count": declared.len(),
        "members": members,
        "members_not_listed": total.saturating_sub(MAX_MEMBERS),
        "deprecated": first.notes.deprecated,
        "since": first.notes.since,
        "page": page(&scope.place),
    })
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use super::*;

    /// Files by address without the host; records what was asked for.
    struct Shelf {
        files: Vec<(&'static str, &'static str)>,
        asked: Mutex<Vec<String>>,
    }

    impl Files for Shelf {
        fn file<'a>(
            &'a self,
            url: &'a str,
        ) -> BoxFuture<'a, Result<Option<String>, SourceUnavailable>> {
            let path = url.strip_prefix(HOST).unwrap_or(url).to_owned();
            let text = self
                .files
                .iter()
                .find(|(file, _)| *file == path)
                .map(|(_, text)| (*text).to_owned());
            self.asked.lock().expect("lock").push(path);
            Box::pin(async move { Ok(text) })
        }
    }

    async fn ask(files: &[(&'static str, &'static str)], package: &str, path: &str) -> Value {
        let shelf = Shelf {
            files: files.to_vec(),
            asked: Mutex::new(Vec::new()),
        };
        let asked = Asked::read(package, path, None).expect("asked");
        look_up(&shelf, &asked).await.expect("answer")
    }

    const LIB: [(&str, &str); 5] = [
        (
            "/lib@latest/package.json",
            r#"{"version":"2.1.0","exports":{".":{"import":{"types":"./dist/index.d.mts"}},"./extra/*":{"types":"./dist/extra/*.d.ts"}},"dependencies":{"base":"^1.0.0"}}"#,
        ),
        (
            "/lib@2.1.0/dist/index.d.mts",
            "import * as all from './all.mjs';\nexport * from './all.mjs';\nexport { all, all as default };\nexport { Base } from 'base';",
        ),
        (
            "/lib@2.1.0/dist/all.d.mts",
            "import { Base } from 'base';\n/** @deprecated use `make` */\ndeclare function makeOld(a: string): Thing;\nexport { makeOld as old };\nexport declare class Thing extends Base<string> { own(): void; own(a: 1): void; }",
        ),
        (
            "/base@^1.0.0/package.json",
            r#"{"version":"1.4.0","types":"index.d.ts"}"#,
        ),
        (
            "/base@1.4.0/index.d.ts",
            "export declare class Base<T> { /** @since 1.2 */ shared: T; }",
        ),
    ];

    #[tokio::test]
    async fn a_name_is_followed_through_the_files_that_pass_it_on_under_another_name() {
        let direct = ask(&LIB, "lib", "old").await;
        let through_namespace = ask(&LIB, "lib", "all.old").await;

        assert_eq!(
            direct["declarations"][0],
            "declare function makeOld(a: string): Thing"
        );
        assert_eq!(direct["deprecated"], "use `make`");
        assert_eq!(direct["release"], "2.1.0");
        assert_eq!(direct["page"], format!("{HOST}/lib@2.1.0/dist/all.d.mts"));
        assert_eq!(direct, through_namespace);
    }

    #[tokio::test]
    async fn a_member_is_found_on_the_class_or_on_what_it_extends_in_another_package() {
        let own = ask(&LIB, "lib", "Thing.own").await;
        let taken = ask(&LIB, "lib", "Thing.shared").await;
        let gone = ask(&LIB, "lib", "Thing.renamed").await;

        assert_eq!(own["count"], 2);
        assert_eq!(taken["declarations"][0], "shared: T");
        assert_eq!(taken["of"], "export declare class Base<T>");
        assert_eq!(taken["since"], "1.2");
        assert_eq!(gone["found"], false);
        assert_eq!(gone["release"], "2.1.0");
    }

    #[tokio::test]
    async fn a_package_without_types_is_read_from_its_types_package_and_says_so() {
        let files = [
            (
                "/plain@latest/package.json",
                r#"{"version":"4.21.2","main":"index.js"}"#,
            ),
            (
                "/@types/plain@4.21/package.json",
                r#"{"version":"4.21.9","types":"index.d.ts"}"#,
            ),
            (
                "/@types/plain@4.21.9/index.d.ts",
                "declare function e(): e.App;\ndeclare namespace e { interface App { use(path: string): this; } function json(): void; }\nexport = e;",
            ),
        ];

        let whole = ask(&files, "plain", "default").await;
        let inside = ask(&files, "plain", "json").await;
        let member = ask(&files, "plain", "App.use").await;

        assert_eq!(whole["count"], 2);
        assert_eq!(whole["types_from"]["package"], "@types/plain");
        assert_eq!(whole["types_from"]["release"], "4.21.9");
        assert_eq!(inside["declarations"][0], "function json(): void");
        assert_eq!(member["declarations"][0], "use(path: string): this");
    }

    #[tokio::test]
    async fn a_node_module_is_read_from_nodes_types_by_either_name() {
        let files = [
            (
                "/@types/node@latest/package.json",
                r#"{"version":"24.1.0"}"#,
            ),
            (
                "/@types/node@24.1.0/fs/promises.d.ts",
                "declare module \"node:fs/promises\" { function readFile(path: string): Promise<Buffer>; interface Handle extends NodeJS.Emitter {} global { namespace NodeJS { interface Emitter { on(name: string): this; } } } }\ndeclare module \"fs/promises\" { export * from \"node:fs/promises\"; }",
            ),
        ];

        for package in ["node:fs/promises", "fs/promises"] {
            let read = ask(&files, package, "readFile").await;
            assert_eq!(
                read["declarations"][0],
                "function readFile(path: string): Promise<Buffer>"
            );
            let inherited = ask(&files, package, "Handle.on").await;
            assert_eq!(inherited["declarations"][0], "on(name: string): this");
        }
    }

    #[tokio::test]
    async fn a_wrong_package_missing_types_and_a_missing_name_are_told_apart() {
        let untyped = [("/bare@latest/package.json", r#"{"version":"1.0.0"}"#)];

        let nothing = ask(&[], "no-such-package", "x").await;
        let no_types = ask(&untyped, "bare", "x").await;
        let no_name = ask(&LIB, "lib", "nope").await;

        let note = |answer: &Value| answer["note"].as_str().expect("note").to_owned();
        assert!(note(&nothing).contains("no package named"));
        assert!(note(&no_types).contains("nothing here can say"));
        assert!(note(&no_name).contains("do not declare that name"));
    }

    #[tokio::test]
    async fn what_other_files_add_to_a_module_belongs_to_it_and_can_be_imported_by_name() {
        let files = [
            (
                "/low@latest/package.json",
                r#"{"version":"4.0.0","types":"index.d.ts"}"#,
            ),
            (
                "/low@4.0.0/index.d.ts",
                "/// <reference path=\"./common/array.d.ts\" />\n\nexport = _;\ndeclare const _: _.Low;\ndeclare namespace _ { interface Low {} }",
            ),
            (
                "/low@4.0.0/common/array.d.ts",
                "import _ = require(\"../index\");\ndeclare module \"../index\" { interface Low { chunk(size: number): void; } }",
            ),
            (
                "/low@4.0.0/chunk.d.ts",
                "import { chunk } from \"./index\";\nexport = chunk;",
            ),
        ];

        for (package, path) in [
            ("low", "chunk"),
            ("low", "default.chunk"),
            ("low/chunk", "default"),
        ] {
            let found = ask(&files, package, path).await;
            assert_eq!(
                found["declarations"][0], "chunk(size: number): void",
                "{package} {path}"
            );
        }
    }

    #[tokio::test]
    async fn files_that_pass_a_name_round_in_a_circle_end_without_claiming_it_is_missing() {
        let files = [
            (
                "/loop@latest/package.json",
                r#"{"version":"1.0.0","types":"a.d.ts"}"#,
            ),
            ("/loop@1.0.0/a.d.ts", "export { x } from './b';"),
            ("/loop@1.0.0/b.d.ts", "export { x } from './a';"),
        ];

        let answer = ask(&files, "loop", "x").await;

        assert_eq!(answer["found"], false);
        assert!(
            answer["note"]
                .as_str()
                .expect("note")
                .contains("does not mean")
        );
    }

    #[test]
    fn nothing_that_could_bend_an_address_or_leave_a_package_is_asked_for() {
        for (package, path) in [
            ("../etc", "x"),
            ("react/../../x", "x"),
            ("node:../x", "x"),
            ("UPPER", "x"),
            ("react", "a b"),
            ("react", ""),
            ("react", "a..b"),
        ] {
            assert!(
                Asked::read(package, path, None).is_err(),
                "{package} {path}"
            );
        }
        assert_eq!(beside("a/b.d.ts", "../../x"), None);
        assert_eq!(beside("a/b.d.ts", "../x.js").as_deref(), Some("x.js"));
        assert_eq!(plain_range("workspace:*"), "latest");
        assert_eq!(plain_range("^1.2.3"), "^1.2.3");
    }
}
