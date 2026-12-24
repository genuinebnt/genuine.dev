//! Reads a TypeScript declaration file (`.d.ts`) into what it declares, imports and exports. A declaration file has no
//! statements to run, so this is a tokenizer and a reader of the declaration forms, not a TypeScript parser: a form it does
//! not know is passed over to the end of its statement, and nothing about types is worked out.

use std::collections::HashMap;
use std::sync::Arc;

/// What `declare global { }` is kept under in `ambient`: names used without importing them.
pub const GLOBAL: &str = "global";

/// One file, one `declare module "…"` block, or the inside of a namespace.
#[derive(Debug, Default)]
pub struct Module {
    pub declared: Vec<Arc<Declared>>,
    /// Local name to where it comes from.
    pub imported: HashMap<String, Import>,
    pub exported: Vec<Export>,
    /// `export * from "…"`.
    pub stars: Vec<String>,
    /// `export = Name`.
    pub whole: Option<String>,
    /// `declare module "…" { }`, by the name it gives, and `declare global { }` as [`GLOBAL`].
    pub ambient: HashMap<String, Arc<Module>>,
    /// `/// <reference path="…" />`: files that add to this one.
    pub references: Vec<String>,
    /// Inside a namespace or an ambient module everything declared can be reached without saying `export`.
    pub open: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Import {
    /// `import { name as local } from "from"`.
    Named { from: String, name: String },
    /// `import * as local from "from"` and `import local = require("from")`.
    All { from: String },
    /// `import local = Other.Name`.
    Alias(Vec<String>),
}

/// `export { local as public }`, with `from` when it passes on another module's name. `local` is `*` for `export * as`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Export {
    pub public: String,
    pub local: String,
    pub from: Option<String>,
}

#[derive(Debug, Default)]
pub struct Declared {
    pub name: String,
    pub kind: &'static str,
    pub exported: bool,
    pub default: bool,
    /// The declaration as written, comments dropped and white space collapsed.
    pub text: String,
    /// The same up to its body, for a class, an interface, an enum or a namespace.
    pub head: String,
    pub notes: Notes,
    /// The names a class or an interface extends, each as a dotted path.
    pub extends: Vec<Vec<String>>,
    /// What a constant is typed as, or an alias stands for, when that is a plain name.
    pub of: Option<Vec<String>>,
    pub members: Vec<Member>,
    pub inner: Option<Arc<Module>>,
}

#[derive(Debug, Clone)]
pub struct Member {
    pub name: String,
    pub text: String,
    pub notes: Notes,
}

/// What a declaration's comment says that a reader has to know.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Notes {
    pub deprecated: Option<String>,
    pub since: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Kind {
    Word,
    Text,
    Mark,
}

#[derive(Debug, Clone, Copy)]
struct Token {
    kind: Kind,
    start: usize,
    end: usize,
    new_line: bool,
    /// The `/** … */` right before it.
    doc: Option<(usize, usize)>,
}

const NOT_A_WORD: &str = " \t\r\n;:,.<>(){}[]=|&?!*/+-\"'`@~%^\\";

fn tokens_of(source: &str) -> Vec<Token> {
    let bytes = source.as_bytes();
    let mut tokens = Vec::new();
    let (mut at, mut new_line, mut doc) = (0, true, None);
    while at < bytes.len() {
        let start = at;
        let rest = &source[at..];
        let kind = match bytes[at] {
            b'\n' => {
                new_line = true;
                at += 1;
                continue;
            }
            b' ' | b'\t' | b'\r' => {
                at += 1;
                continue;
            }
            b'/' if rest.starts_with("//") => {
                at += rest.find('\n').unwrap_or(rest.len());
                continue;
            }
            b'/' if rest.starts_with("/*") => {
                let length = rest.find("*/").map_or(rest.len(), |end| end + 2);
                at += length;
                new_line |= rest[..length].contains('\n');
                if rest.starts_with("/**") {
                    doc = Some((start, at));
                }
                continue;
            }
            quote @ (b'"' | b'\'' | b'`') => {
                at = end_of_quoted(bytes, at, quote);
                Kind::Text
            }
            byte if byte.is_ascii() && NOT_A_WORD.contains(byte as char) => {
                at += 1;
                Kind::Mark
            }
            _ => {
                at += rest
                    .find(|c| NOT_A_WORD.contains(c))
                    .unwrap_or(rest.len())
                    .max(1);
                Kind::Word
            }
        };
        tokens.push(Token {
            kind,
            start,
            end: at,
            new_line,
            doc: doc.take(),
        });
        new_line = false;
    }
    tokens
}

/// The end of a string or a template type that starts at `at`; a template's `${ … }` may hold quotes and templates itself.
fn end_of_quoted(bytes: &[u8], at: usize, quote: u8) -> usize {
    let mut i = at + 1;
    while i < bytes.len() {
        match bytes[i] {
            b'\\' => i += 2,
            byte if byte == quote => return i + 1,
            b'\n' if quote != b'`' => return i,
            b'$' if quote == b'`' && bytes.get(i + 1) == Some(&b'{') => {
                let mut depth = 1;
                i += 2;
                while i < bytes.len() && depth > 0 {
                    match bytes[i] {
                        b'{' => depth += 1,
                        b'}' => depth -= 1,
                        inner @ (b'"' | b'\'' | b'`') => {
                            i = end_of_quoted(bytes, i, inner);
                            continue;
                        }
                        _ => {}
                    }
                    i += 1;
                }
            }
            _ => i += 1,
        }
    }
    bytes.len()
}

/// Which token closes each opening bracket. A bracket nothing closes (a file cut at the size cap) reaches to the end.
fn pairs_of(source: &str, tokens: &[Token]) -> HashMap<usize, usize> {
    let mut open: Vec<usize> = Vec::new();
    let mut pairs = HashMap::new();
    for (i, token) in tokens.iter().enumerate() {
        if token.kind != Kind::Mark {
            continue;
        }
        match &source[token.start..token.end] {
            "(" | "[" | "{" => open.push(i),
            ")" | "]" | "}" => {
                if let Some(from) = open.pop() {
                    pairs.insert(from, i);
                }
            }
            _ => {}
        }
    }
    for from in open {
        pairs.insert(from, tokens.len());
    }
    pairs
}

/// Words that begin a statement, for a file that leaves its semicolons out.
const STATEMENT_WORDS: [&str; 15] = [
    "export",
    "declare",
    "import",
    "interface",
    "type",
    "function",
    "const",
    "let",
    "var",
    "class",
    "abstract",
    "enum",
    "namespace",
    "module",
    "async",
];

const MEMBER_MODIFIERS: [&str; 11] = [
    "public",
    "protected",
    "private",
    "static",
    "readonly",
    "abstract",
    "declare",
    "override",
    "get",
    "set",
    "accessor",
];

/// Words after which a type goes on over the end of a line.
const JOINING_WORDS: [&str; 9] = [
    "extends",
    "keyof",
    "typeof",
    "infer",
    "is",
    "in",
    "readonly",
    "unique",
    "implements",
];

pub fn read(source: &str) -> Module {
    let tokens = tokens_of(source);
    let pairs = pairs_of(source, &tokens);
    let reader = Reader {
        source,
        tokens,
        pairs,
    };
    let mut module = reader.module(0, reader.tokens.len(), false);
    module.references = references(source);
    module
}

/// The files named by `/// <reference path="…" />`, which can only stand at the top.
fn references(source: &str) -> Vec<String> {
    source
        .lines()
        .take_while(|line| line.is_empty() || line.starts_with("//"))
        .filter_map(|line| {
            let path = line.strip_prefix("/// <reference path=\"")?;
            Some(path.split_once('"')?.0.to_owned())
        })
        .collect()
}

struct Reader<'a> {
    source: &'a str,
    tokens: Vec<Token>,
    pairs: HashMap<usize, usize>,
}

impl Reader<'_> {
    fn at(&self, i: usize) -> &str {
        self.tokens
            .get(i)
            .map_or("", |token| &self.source[token.start..token.end])
    }

    fn is_word(&self, i: usize) -> bool {
        self.tokens.get(i).is_some_and(|t| t.kind == Kind::Word)
    }

    /// The content of the string at `i`.
    fn string(&self, i: usize) -> Option<String> {
        let token = self.tokens.get(i).filter(|t| t.kind == Kind::Text)?;
        let inside = self.source.get(token.start + 1..token.end - 1)?;
        Some(inside.to_owned())
    }

    fn close_of(&self, i: usize) -> usize {
        self.pairs.get(&i).copied().unwrap_or(self.tokens.len())
    }

    /// The tokens as one line of text, without comments.
    fn text(&self, from: usize, to: usize) -> String {
        let mut text = String::new();
        for i in from..to.min(self.tokens.len()) {
            if i > from && self.tokens[i].start > self.tokens[i - 1].end {
                text.push(' ');
            }
            text.push_str(self.at(i));
        }
        text
    }

    fn notes(&self, i: usize) -> Notes {
        let doc = self.tokens.get(i).and_then(|token| token.doc);
        doc.map_or_else(Notes::default, |(start, end)| {
            let comment = &self.source[start..end];
            Notes {
                deprecated: tag(comment, "@deprecated"),
                since: tag(comment, "@since"),
            }
        })
    }

    /// Whether what stands before `i` cannot be the end of a type or a declaration.
    fn joined_to_next(&self, i: usize) -> bool {
        let last = self.at(i);
        "=|&:,<([{?.".contains(last) && self.tokens[i].kind == Kind::Mark
            || (last == ">" && i > 0 && self.at(i - 1) == "=")
            || JOINING_WORDS.contains(&last)
    }

    /// Walks from `from` and stops at the first token outside every bracket for which `stop` answers true.
    fn seek(&self, from: usize, to: usize, stop: impl Fn(usize) -> bool) -> usize {
        let (mut i, mut angles) = (from, 0_usize);
        while i < to {
            if angles == 0 && stop(i) {
                return i;
            }
            match self.at(i) {
                "(" | "[" | "{" => i = self.close_of(i),
                "<" => angles += 1,
                ">" if i > 0 && self.at(i - 1) != "=" => angles = angles.saturating_sub(1),
                _ => {}
            }
            i += 1;
        }
        to
    }

    /// The end of the statement that starts at `from`: just past its semicolon, or where the next one begins.
    fn end_of_statement(&self, from: usize, to: usize) -> usize {
        let stop = self.seek(from, to, |i| {
            self.at(i) == ";"
                || (i > from
                    && self.tokens[i].new_line
                    && STATEMENT_WORDS.contains(&self.at(i))
                    && !self.joined_to_next(i - 1))
        });
        if self.at(stop) == ";" && stop < to {
            stop + 1
        } else {
            stop
        }
    }

    fn without_semicolon(&self, from: usize, end: usize) -> usize {
        if end > from && self.at(end - 1) == ";" {
            end - 1
        } else {
            end
        }
    }

    fn module(&self, from: usize, to: usize, open: bool) -> Module {
        let mut module = Module {
            open,
            ..Module::default()
        };
        let mut i = from;
        while i < to {
            let next = self.statement(i, to, &mut module);
            i = next.max(i + 1);
        }
        module
    }

    fn statement(&self, start: usize, to: usize, module: &mut Module) -> usize {
        let (mut i, mut exported, mut default) = (start, false, false);
        if self.at(i) == "import" {
            return self.import(i, to, module);
        }
        if self.at(i) == "export" {
            exported = true;
            i += 1;
            match self.at(i) {
                "{" | "*" => return self.export_list(i, to, module),
                "type" if matches!(self.at(i + 1), "{" | "*") => {
                    return self.export_list(i + 1, to, module);
                }
                "=" => {
                    module.whole = Some(self.at(i + 1).to_owned());
                    return self.end_of_statement(i, to);
                }
                "as" => return self.end_of_statement(i, to),
                "import" => {
                    let local = self.at(i + 1).to_owned();
                    module.exported.push(Export {
                        public: local.clone(),
                        local,
                        from: None,
                    });
                    return self.import(i, to, module);
                }
                "default" => {
                    default = true;
                    i += 1;
                }
                _ => {}
            }
        }
        while matches!(self.at(i), "declare" | "abstract" | "async") && self.is_word(i + 1) {
            i += 1;
        }
        let kind = match self.at(i) {
            "interface" => "interface",
            "class" => "class",
            "enum" => "enum",
            "const" if self.at(i + 1) == "enum" => {
                i += 1;
                "enum"
            }
            "namespace" => "namespace",
            "module" if self.tokens.get(i + 1).is_some_and(|t| t.kind == Kind::Text) => {
                return self.ambient(i, to, module);
            }
            "module" => "namespace",
            "global" if self.at(i + 1) == "{" => {
                return self.block(GLOBAL.to_owned(), i + 1, to, module);
            }
            "function" => "function",
            "const" | "let" | "var" => "constant",
            "type" if self.is_word(i + 1) => "type",
            word => {
                let end = self.end_of_statement(i, to);
                if default && self.is_word(i) {
                    module.exported.push(Export {
                        public: "default".to_owned(),
                        local: word.to_owned(),
                        from: None,
                    });
                }
                return end;
            }
        };
        self.declaration(
            Opening {
                start,
                word: i,
                kind,
                exported,
                default,
            },
            to,
            module,
        )
    }

    fn ambient(&self, i: usize, to: usize, module: &mut Module) -> usize {
        let Some(name) = self.string(i + 1).filter(|_| self.at(i + 2) == "{") else {
            return self.end_of_statement(i, to);
        };
        self.block(name, i + 2, to, module)
    }

    fn block(&self, name: String, open: usize, to: usize, module: &mut Module) -> usize {
        let close = self.close_of(open);
        let block = self.module(open + 1, close.min(to), true);
        let known = module.ambient.entry(name).or_default();
        if let Some(known) = Arc::get_mut(known) {
            known.absorb(block);
        }
        close + 1
    }

    fn declaration(&self, opening: Opening, to: usize, module: &mut Module) -> usize {
        let Opening {
            start, word, kind, ..
        } = opening;
        let named = self.is_word(word + 1) && !matches!(self.at(word + 1), "extends");
        let name = if named { self.at(word + 1) } else { "default" };
        let mut declared = Declared {
            name: name.to_owned(),
            kind,
            exported: opening.exported,
            default: opening.default,
            notes: self.notes(start),
            ..Declared::default()
        };
        let after_name = if named { word + 2 } else { word + 1 };
        let end = if matches!(kind, "interface" | "class" | "enum" | "namespace") {
            let body = self.seek(after_name, to, |i| self.at(i) == "{");
            let close = self.close_of(body).min(to);
            declared.head = self.text(start, body);
            declared.extends = self.extended(after_name, body);
            if kind == "namespace" {
                declared.inner = Some(Arc::new(self.module(body + 1, close, true)));
            } else {
                declared.members = self.members(body + 1, close, kind == "enum");
            }
            declared.text = self.text(start, close + 1);
            close + 1
        } else {
            let end = self.end_of_statement(word, to);
            let last = self.without_semicolon(start, end);
            declared.text = self.text(start, last);
            declared.head = declared.text.clone();
            let typed = self.seek(after_name, last, |i| matches!(self.at(i), ":" | "="));
            if kind != "function" && typed < last {
                declared.of = self.plain_name(typed + 1, last);
            }
            end
        };
        module.add(declared);
        end
    }

    /// `A.B` or `A.B<…>` and nothing after it.
    fn plain_name(&self, from: usize, to: usize) -> Option<Vec<String>> {
        let (path, next) = self.dotted(from)?;
        (next >= to || self.at(next) == "<").then_some(path)
    }

    fn dotted(&self, from: usize) -> Option<(Vec<String>, usize)> {
        let mut path = Vec::new();
        let mut i = from;
        while self.is_word(i) {
            path.push(self.at(i).to_owned());
            if self.at(i + 1) != "." {
                return Some((path, i + 1));
            }
            i += 2;
        }
        None
    }

    fn extended(&self, from: usize, to: usize) -> Vec<Vec<String>> {
        let mut i = self.seek(from, to, |i| self.at(i) == "extends");
        let mut names = Vec::new();
        while i < to {
            names.extend(self.dotted(i + 1).map(|(path, _)| path));
            i = self.seek(i + 1, to, |i| matches!(self.at(i), "," | "implements"));
            if self.at(i) == "implements" {
                break;
            }
        }
        names
    }

    fn members(&self, from: usize, to: usize, of_enum: bool) -> Vec<Member> {
        let mut members = Vec::new();
        let mut i = from;
        while i < to {
            let end = self.seek(i, to, |at| {
                matches!(self.at(at), ";" | ",")
                    || (at > i
                        && self.tokens[at].new_line
                        && (self.tokens[at].kind != Kind::Mark || matches!(self.at(at), "[" | "("))
                        && !self.joined_to_next(at - 1))
            });
            if let Some(name) = self.member_name(i, end, of_enum) {
                members.push(Member {
                    name,
                    text: self.text(i, end),
                    notes: self.notes(i),
                });
            }
            i = if matches!(self.at(end), ";" | ",") {
                end + 1
            } else {
                end.max(i + 1)
            };
        }
        members
    }

    fn member_name(&self, from: usize, to: usize, of_enum: bool) -> Option<String> {
        let ends_a_name =
            |i: usize| i >= to || matches!(self.at(i), "(" | "<" | "?" | ":" | "!" | "=");
        let mut i = from;
        while !of_enum && i < to && !ends_a_name(i + 1) && MEMBER_MODIFIERS.contains(&self.at(i)) {
            i += 1;
        }
        if i >= to || !ends_a_name(i + 1) {
            return None;
        }
        self.string(i)
            .or_else(|| self.is_word(i).then(|| self.at(i).to_owned()))
    }

    /// `{ a, b as c, type d }` from its opening brace: the outside name and the local one of each.
    fn names(&self, open: usize) -> Vec<(String, String)> {
        let close = self.close_of(open);
        let mut names = Vec::new();
        let mut i = open + 1;
        while i < close {
            let end = self.seek(i, close, |at| self.at(at) == ",");
            let first = if self.at(i) == "type" && end > i + 1 && self.at(i + 1) != "as" {
                i + 1
            } else {
                i
            };
            let word = |at: usize| self.string(at).unwrap_or_else(|| self.at(at).to_owned());
            if first < end {
                let renamed = self.at(first + 1) == "as" && first + 2 < end;
                let second = if renamed {
                    word(first + 2)
                } else {
                    word(first)
                };
                names.push((word(first), second));
            }
            i = end + 1;
        }
        names
    }

    /// The module a statement names after `from`.
    fn source_of(&self, from: usize, end: usize) -> Option<String> {
        let at = self.seek(from, end, |i| self.at(i) == "from");
        self.string(at + 1).filter(|_| at < end)
    }

    fn export_list(&self, open: usize, to: usize, module: &mut Module) -> usize {
        let after = if self.at(open) == "{" {
            self.close_of(open) + 1
        } else {
            open + 1
        };
        // `export { a }` may leave its semicolon out and be followed by anything, so `from` is looked for at once.
        let named_after = match self.at(after) {
            "from" => after,
            "as" => after + 2,
            _ => to,
        };
        let from = self.string(named_after + 1).filter(|_| named_after < to);
        let end = if from.is_some() {
            named_after + 2
        } else {
            after
        };
        if self.at(open) == "{" {
            for (local, public) in self.names(open) {
                module.exported.push(Export {
                    public,
                    local,
                    from: from.clone(),
                });
            }
        } else if let Some(from) = from {
            if self.at(after) == "as" {
                module.exported.push(Export {
                    public: self.at(after + 1).to_owned(),
                    local: "*".to_owned(),
                    from: Some(from),
                });
            } else {
                module.stars.push(from);
            }
        }
        if self.at(end) == ";" { end + 1 } else { end }
    }

    fn import(&self, start: usize, to: usize, module: &mut Module) -> usize {
        let end = self.end_of_statement(start + 1, to);
        let mut i = start + 1;
        if self.at(i) == "type" && self.at(i + 1) != "from" && self.at(i + 1) != "," {
            i += 1;
        }
        if self.is_word(i) && self.at(i + 1) == "=" {
            let local = self.at(i).to_owned();
            let import = if self.at(i + 2) == "require" {
                self.string(i + 4).map(|from| Import::All { from })
            } else {
                self.dotted(i + 2).map(|(path, _)| Import::Alias(path))
            };
            module.imported.extend(import.map(|import| (local, import)));
            return end;
        }
        let Some(from) = self.source_of(i, end) else {
            return end;
        };
        if self.is_word(i) && self.at(i) != "from" {
            module.imported.insert(
                self.at(i).to_owned(),
                Import::Named {
                    from: from.clone(),
                    name: "default".to_owned(),
                },
            );
            i += if self.at(i + 1) == "," { 2 } else { 1 };
        }
        if self.at(i) == "*" {
            module
                .imported
                .insert(self.at(i + 2).to_owned(), Import::All { from });
        } else if self.at(i) == "{" {
            for (name, local) in self.names(i) {
                let from = from.clone();
                module.imported.insert(local, Import::Named { from, name });
            }
        }
        end
    }
}

struct Opening {
    /// The first word of the statement, `export` included.
    start: usize,
    /// The word that says what it declares.
    word: usize,
    kind: &'static str,
    exported: bool,
    default: bool,
}

impl Module {
    /// Two blocks of one namespace are one namespace.
    fn add(&mut self, declared: Declared) {
        let again = declared.inner.is_some().then(|| {
            self.declared
                .iter()
                .position(|other| other.inner.is_some() && other.name == declared.name)
        });
        match again.flatten() {
            Some(at) => {
                let first = Arc::try_unwrap(self.declared.remove(at));
                if let Ok(mut first) = first
                    && let (Some(one), Some(two)) = (first.inner.take(), declared.inner)
                    && let (Ok(mut one), Ok(two)) = (Arc::try_unwrap(one), Arc::try_unwrap(two))
                {
                    one.absorb(two);
                    first.inner = Some(Arc::new(one));
                    self.declared.insert(at, Arc::new(first));
                }
            }
            None => self.declared.push(Arc::new(declared)),
        }
    }

    /// Adds a second block of the same namespace or ambient module.
    fn absorb(&mut self, other: Module) {
        self.declared.extend(other.declared);
        self.imported.extend(other.imported);
        self.exported.extend(other.exported);
        self.stars.extend(other.stars);
        self.ambient.extend(other.ambient);
        self.whole = other.whole.or(self.whole.take());
        self.open |= other.open;
    }

    /// Takes in what `declare module "…/this-file" { }` in another file adds: to the namespace this file exports as a whole,
    /// else to the file itself.
    pub fn extend_with(&mut self, added: &[Arc<Declared>]) {
        let whole = self.whole.clone();
        let inner = self
            .declared
            .iter_mut()
            .filter(|one| Some(&one.name) == whole.as_ref())
            .filter_map(Arc::get_mut)
            .find_map(|one| one.inner.as_mut())
            .and_then(Arc::get_mut);
        match inner {
            Some(inner) => inner.declared.extend(added.iter().cloned()),
            None => self.declared.extend(added.iter().cloned()),
        }
    }

    pub fn named(&self, name: &str) -> Vec<Arc<Declared>> {
        self.declared
            .iter()
            .filter(|declared| declared.name == name)
            .cloned()
            .collect()
    }
}

/// What a comment writes after `tag`, up to the next tag, on one line.
fn tag(comment: &str, tag: &str) -> Option<String> {
    let after = &comment[comment.find(tag)? + tag.len()..];
    let mut words = Vec::new();
    for (line, text) in after.trim_end_matches("*/").lines().enumerate() {
        let text = text.trim().trim_start_matches('*').trim();
        if line > 0 && text.starts_with('@') {
            break;
        }
        words.push(text);
    }
    let said = words.join(" ").trim().to_owned();
    Some(if said.is_empty() {
        "yes".to_owned()
    } else {
        said
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn one(source: &str, name: &str) -> Arc<Declared> {
        read(source)
            .named(name)
            .into_iter()
            .next()
            .unwrap_or_else(|| panic!("{name} in {source}"))
    }

    #[test]
    fn overloads_are_kept_apart_and_a_comment_says_what_is_deprecated() {
        let module = read(
            "/** Old.\n * @deprecated use `b` instead\n * @since 1.2.0\n */\nexport declare function a(x: string): void;\nexport declare function a(x: { y: number; z: `${string};`; }): void;",
        );

        let found = module.named("a");

        assert_eq!(found.len(), 2);
        assert_eq!(found[0].text, "export declare function a(x: string): void");
        assert_eq!(
            found[0].notes.deprecated.as_deref(),
            Some("use `b` instead")
        );
        assert_eq!(found[0].notes.since.as_deref(), Some("1.2.0"));
        assert_eq!(found[1].notes, Notes::default());
    }

    #[test]
    fn members_end_at_a_separator_or_a_line_and_not_inside_generics() {
        let shape = one(
            "export interface Shape<T extends { a: 1 } = {}> extends Base<T, 1>, ns.Other {\n  get(key: string): Map<string, number>\n  readonly 'quoted-name'?: T | \n    undefined\n  static?: () => void, last: 1;\n  [index: string]: unknown;\n}",
            "Shape",
        );

        let names: Vec<_> = shape.members.iter().map(|m| m.name.as_str()).collect();

        assert_eq!(names, ["get", "quoted-name", "static", "last"]);
        assert_eq!(
            shape.members[0].text,
            "get(key: string): Map<string, number>"
        );
        assert_eq!(
            shape.extends,
            [vec!["Base".to_owned()], vec!["ns".into(), "Other".into()]]
        );
    }

    #[test]
    fn statements_without_semicolons_end_where_the_next_begins() {
        let module = read(
            "export type A =\n  | 'x'\n  | 'y'\nexport const b: ns.B\nexport { b as c }\ndeclare const d: number",
        );

        assert_eq!(module.named("A")[0].text, "export type A = | 'x' | 'y'");
        assert_eq!(
            module.named("b")[0].of,
            Some(vec!["ns".to_owned(), "B".to_owned()])
        );
        assert_eq!(module.exported[0].public, "c");
        assert_eq!(module.named("d").len(), 1);
    }

    #[test]
    fn every_way_of_importing_and_exporting_is_told_apart() {
        let module = read(
            "import def, { a as b, type c } from './x';\nimport * as all from \"y\";\nimport req = require('z');\nimport al = N.M;\nexport * from './s';\nexport * as sub from './t';\nexport { q, b as default } from './u';\nexport default def;\nexport = whole;",
        );

        let named = |from: &str, name: &str| Import::Named {
            from: from.into(),
            name: name.into(),
        };
        assert_eq!(module.imported["def"], named("./x", "default"));
        assert_eq!(module.imported["b"], named("./x", "a"));
        assert_eq!(module.imported["c"], named("./x", "c"));
        assert_eq!(module.imported["all"], Import::All { from: "y".into() });
        assert_eq!(module.imported["req"], Import::All { from: "z".into() });
        assert_eq!(
            module.imported["al"],
            Import::Alias(vec!["N".into(), "M".into()])
        );
        assert_eq!(module.stars, ["./s"]);
        assert_eq!(module.exported[0].local, "*");
        assert_eq!(module.exported[1].from.as_deref(), Some("./u"));
        assert_eq!(module.exported[2].public, "default");
        assert_eq!(module.exported[3].from, None);
        assert_eq!(module.whole.as_deref(), Some("whole"));
    }

    #[test]
    fn namespaces_nest_merge_and_ambient_modules_are_found_by_name() {
        let module = read(
            "declare namespace N { interface A { x: 1 } }\ndeclare namespace N { function f(): void; }\ndeclare module \"node:fs\" { export function read(): void; }\ndeclare module \"node:fs\" { export * as promises from \"node:fs/promises\"; }",
        );

        let inner = module.named("N")[0].inner.clone().expect("inside");

        assert_eq!(module.named("N").len(), 1);
        assert_eq!(inner.named("A")[0].members[0].name, "x");
        assert_eq!(inner.named("f").len(), 1);
        assert_eq!(module.ambient["node:fs"].named("read").len(), 1);
        assert_eq!(module.ambient["node:fs"].exported[0].public, "promises");
    }

    #[test]
    fn a_file_cut_short_or_not_typescript_at_all_is_read_without_failing() {
        for source in [
            "export interface A { x: { y",
            "export declare function f(a: string",
            "}}} ) ;; export",
            "import",
            "export { a",
            "const `${ `",
            "<!DOCTYPE html><p>é ü</p>",
            "",
        ] {
            let _ = read(source);
        }
    }
}
