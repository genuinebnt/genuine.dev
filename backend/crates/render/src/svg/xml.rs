//! A small tolerant XML reader and writer for SVG: enough for pasted editor output, with limits so a hostile paste cannot
//! make the browser or the server spend unbounded time or memory.

pub(super) const MAX_INPUT_BYTES: usize = 2 * 1024 * 1024;
const MAX_DEPTH: usize = 64;
const MAX_NODES: usize = 50_000;

#[derive(Debug, Clone, PartialEq)]
pub(crate) enum Node {
    Element(Element),
    Text(String),
}

#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Element {
    pub name: String,
    pub attributes: Vec<(String, String)>,
    pub children: Vec<Node>,
}

impl Element {
    pub fn new(name: &str) -> Self {
        Self {
            name: name.to_owned(),
            attributes: Vec::new(),
            children: Vec::new(),
        }
    }

    pub fn attribute(&self, name: &str) -> Option<&str> {
        self.attributes
            .iter()
            .find(|(key, _)| key == name)
            .map(|(_, value)| value.as_str())
    }

    pub fn set_attribute(&mut self, name: &str, value: String) {
        match self.attributes.iter_mut().find(|(key, _)| key == name) {
            Some((_, current)) => *current = value,
            None => self.attributes.push((name.to_owned(), value)),
        }
    }

    pub fn remove_attribute(&mut self, name: &str) {
        self.attributes.retain(|(key, _)| key != name);
    }

    pub fn child_elements(&self) -> impl Iterator<Item = &Element> {
        self.children.iter().filter_map(|node| match node {
            Node::Element(element) => Some(element),
            Node::Text(_) => None,
        })
    }

    /// The width and height of the `viewBox`, where it has one.
    pub fn view_box_size(&self) -> (Option<f64>, Option<f64>) {
        let numbers: Vec<f64> = self
            .attribute("viewBox")
            .map(|value| {
                value
                    .split([' ', ','])
                    .filter_map(|part| part.parse().ok())
                    .collect()
            })
            .unwrap_or_default();
        match numbers.as_slice() {
            [_, _, width, height] => (Some(*width), Some(*height)),
            _ => (None, None),
        }
    }

    /// The text under this element, whitespace collapsed to single spaces.
    pub fn text(&self) -> String {
        fn collect(element: &Element, out: &mut String) {
            for node in &element.children {
                match node {
                    Node::Text(text) => {
                        out.push_str(text);
                        out.push(' ');
                    }
                    Node::Element(child) => collect(child, out),
                }
            }
        }
        let mut raw = String::new();
        collect(self, &mut raw);
        decoded(&raw.split_whitespace().collect::<Vec<_>>().join(" "))
    }
}

/// Why a paste could not be read.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum XmlError {
    TooLarge,
    TooDeep,
    TooManyNodes,
    /// An element that is never closed, or a closing tag that matches nothing.
    Malformed(String),
    Empty,
}

impl std::fmt::Display for XmlError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::TooLarge => write!(f, "that SVG is over 2 MB; export a smaller one"),
            Self::TooDeep => write!(f, "that SVG nests elements more than {MAX_DEPTH} deep"),
            Self::TooManyNodes => write!(f, "that SVG has more than {MAX_NODES} elements"),
            Self::Malformed(why) => write!(f, "that is not well-formed SVG: {why}"),
            Self::Empty => write!(f, "there is no <svg> element in that text"),
        }
    }
}

/// The first top-level element of `source` (comments, declarations and a doctype before it are skipped).
pub(crate) fn parse(source: &str) -> Result<Element, XmlError> {
    let mut reader = Reader::new(source)?;
    reader.skip_prolog()?;
    reader.element(0)?.ok_or(XmlError::Empty)
}

/// Every top-level element of `source`, for a block that holds more than one drawing, and whether there was text beside them.
pub(super) fn parse_all(source: &str) -> Result<(Vec<Element>, bool), XmlError> {
    let mut reader = Reader::new(source)?;
    let mut roots = Vec::new();
    let mut loose_text = false;
    loop {
        reader.skip_prolog()?;
        loose_text |= !reader.rest().is_empty() && !reader.rest().starts_with('<');
        let Some(root) = reader.element(0)? else {
            break;
        };
        roots.push(root);
    }
    if reader.rest().contains('<') {
        return Err(XmlError::Malformed(
            "a closing tag matches nothing".to_owned(),
        ));
    }
    if roots.is_empty() {
        return Err(XmlError::Empty);
    }
    Ok((roots, loose_text))
}

struct Reader<'a> {
    text: &'a str,
    at: usize,
    nodes: usize,
}

impl<'a> Reader<'a> {
    fn new(text: &'a str) -> Result<Self, XmlError> {
        if text.len() > MAX_INPUT_BYTES {
            return Err(XmlError::TooLarge);
        }
        Ok(Self {
            text,
            at: 0,
            nodes: 0,
        })
    }

    fn rest(&self) -> &str {
        &self.text[self.at..]
    }

    fn skip_prolog(&mut self) -> Result<(), XmlError> {
        loop {
            self.skip_whitespace();
            let rest = self.rest();
            if rest.starts_with("<?") {
                self.skip_past("?>")?;
            } else if rest.starts_with("<!--") {
                self.skip_past("-->")?;
            } else if rest.starts_with("<!") {
                self.skip_declaration()?;
            } else {
                return Ok(());
            }
        }
    }

    fn skip_whitespace(&mut self) {
        let trimmed = self.rest().trim_start();
        self.at = self.text.len() - trimmed.len();
    }

    fn skip_past(&mut self, end: &str) -> Result<(), XmlError> {
        match self.rest().find(end) {
            Some(offset) => {
                self.at += offset + end.len();
                Ok(())
            }
            None => Err(XmlError::Malformed(format!("`{end}` never comes"))),
        }
    }

    /// A doctype, which may carry an internal subset in square brackets.
    fn skip_declaration(&mut self) -> Result<(), XmlError> {
        let mut depth = 0usize;
        for (offset, ch) in self.rest().char_indices() {
            match ch {
                '[' => depth += 1,
                ']' => depth = depth.saturating_sub(1),
                '>' if depth == 0 => {
                    self.at += offset + 1;
                    return Ok(());
                }
                _ => {}
            }
        }
        Err(XmlError::Malformed(
            "a declaration is never closed".to_owned(),
        ))
    }

    /// The next element, or `None` at the end of the text.
    fn element(&mut self, depth: usize) -> Result<Option<Element>, XmlError> {
        if depth > MAX_DEPTH {
            return Err(XmlError::TooDeep);
        }
        let Some(start) = self.rest().find('<') else {
            return Ok(None);
        };
        self.at += start;
        if self.rest().starts_with("</") {
            return Ok(None);
        }
        self.nodes += 1;
        if self.nodes > MAX_NODES {
            return Err(XmlError::TooManyNodes);
        }
        self.at += 1;
        let name = self.name();
        if name.is_empty() {
            return Err(XmlError::Malformed("a tag has no name".to_owned()));
        }
        let mut element = Element::new(&name);
        let self_closing = self.attributes(&mut element)?;
        if !self_closing {
            self.children(&mut element, depth)?;
        }
        Ok(Some(element))
    }

    fn name(&mut self) -> String {
        let rest = self.rest();
        let end = rest
            .find(|c: char| c.is_whitespace() || c == '>' || c == '/' || c == '=')
            .unwrap_or(rest.len());
        let name = rest[..end].to_owned();
        self.at += end;
        name
    }

    /// Reads attributes up to the end of the opening tag; true when the tag closes itself.
    fn attributes(&mut self, element: &mut Element) -> Result<bool, XmlError> {
        loop {
            self.skip_whitespace();
            let rest = self.rest();
            if rest.starts_with("/>") {
                self.at += 2;
                return Ok(true);
            }
            if rest.starts_with('>') {
                self.at += 1;
                return Ok(false);
            }
            if rest.is_empty() {
                return Err(XmlError::Malformed(format!(
                    "`<{}` is never closed",
                    element.name
                )));
            }
            let skip = rest.chars().next().map_or(1, char::len_utf8);
            let name = self.name();
            if name.is_empty() {
                self.at += skip;
                continue;
            }
            self.skip_whitespace();
            let value = if self.rest().starts_with('=') {
                self.at += 1;
                self.skip_whitespace();
                self.value()?
            } else {
                String::new()
            };
            if !element.attributes.iter().any(|(key, _)| *key == name) {
                element.attributes.push((name, value));
            }
        }
    }

    fn value(&mut self) -> Result<String, XmlError> {
        let rest = self.rest();
        let Some(quote) = rest.chars().next().filter(|c| *c == '"' || *c == '\'') else {
            let end = rest
                .find(|c: char| c.is_whitespace() || c == '>')
                .unwrap_or(rest.len());
            let value = rest[..end].to_owned();
            self.at += end;
            return Ok(value);
        };
        match rest[1..].find(quote) {
            Some(end) => {
                let value = rest[1..=end].to_owned();
                self.at += end + 2;
                Ok(value)
            }
            None => Err(XmlError::Malformed(
                "an attribute value is never closed".to_owned(),
            )),
        }
    }

    fn children(&mut self, parent: &mut Element, depth: usize) -> Result<(), XmlError> {
        loop {
            let rest = self.rest();
            let Some(next) = rest.find('<') else {
                return Err(XmlError::Malformed(format!(
                    "`<{}>` is never closed",
                    parent.name
                )));
            };
            if next > 0 {
                let text = &rest[..next];
                // Between the words of a label a space is drawn; anywhere else it only lays out the source.
                if !text.trim().is_empty() || holds_text(&parent.name) {
                    parent.children.push(Node::Text(text.to_owned()));
                }
                self.at += next;
            }
            let rest = self.rest();
            if let Some(after) = rest.strip_prefix("</") {
                let end = after.find('>').ok_or_else(|| {
                    XmlError::Malformed("a closing tag is never finished".to_owned())
                })?;
                let closing = after[..end].trim();
                if closing != parent.name {
                    return Err(XmlError::Malformed(format!(
                        "`</{closing}>` closes `<{}>`",
                        parent.name
                    )));
                }
                self.at += 2 + end + 1;
                return Ok(());
            }
            if rest.starts_with("<!--") {
                self.skip_past("-->")?;
            } else if rest.starts_with("<![CDATA[") {
                let end = rest.find("]]>").ok_or_else(|| {
                    XmlError::Malformed("a CDATA section is never closed".to_owned())
                })?;
                let text = &rest["<![CDATA[".len()..end];
                if !text.trim().is_empty() {
                    parent.children.push(Node::Text(escape_text(text)));
                }
                self.at += end + 3;
            } else if rest.starts_with("<?") {
                self.skip_past("?>")?;
            } else if rest.starts_with("<!") {
                self.skip_declaration()?;
            } else if let Some(child) = self.element(depth + 1)? {
                parent.children.push(Node::Element(child));
            }
        }
    }
}

/// Decodes the five predefined entities and numeric references, for reading text and labels.
pub(super) fn decoded(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(start) = rest.find('&') {
        out.push_str(&rest[..start]);
        rest = &rest[start..];
        let Some(end) = rest.find(';').filter(|end| *end <= 10) else {
            out.push('&');
            rest = &rest[1..];
            continue;
        };
        let entity = &rest[1..end];
        let decoded = match entity {
            "amp" => Some('&'),
            "lt" => Some('<'),
            "gt" => Some('>'),
            "quot" => Some('"'),
            "apos" => Some('\''),
            _ => entity
                .strip_prefix("#x")
                .and_then(|hex| u32::from_str_radix(hex, 16).ok())
                .or_else(|| entity.strip_prefix('#').and_then(|dec| dec.parse().ok()))
                .and_then(char::from_u32),
        };
        match decoded {
            Some(ch) => {
                out.push(ch);
                rest = &rest[end + 1..];
            }
            None => {
                out.push('&');
                rest = &rest[1..];
            }
        }
    }
    out.push_str(rest);
    out
}

pub(super) fn escape_text(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

/// Escapes what is not already an entity, so a value read from the source round-trips and a bare `&` or `<` cannot break out.
fn escape_attribute(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    let mut rest = value;
    while let Some(ch) = rest.chars().next() {
        match ch {
            '&' if rest
                .find(';')
                .is_some_and(|end| end <= 10 && decoded(&rest[..=end]) != rest[..=end]) =>
            {
                out.push('&')
            }
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            other => out.push(other),
        }
        rest = &rest[ch.len_utf8()..];
    }
    out
}

/// One element per line, two spaces a level, no blank lines (a blank line would end a `:::svg` block).
pub(super) fn write(root: &Element) -> String {
    let mut out = String::new();
    write_element(root, 0, &mut out);
    out.pop();
    out
}

const INLINE_TEXT: [&str; 5] = ["text", "tspan", "title", "desc", "textPath"];

pub(super) fn holds_text(name: &str) -> bool {
    INLINE_TEXT.contains(&name)
}

/// `root` as it was written, for a page: every space inside a label stays where the author put it, since columns of code
/// in a drawing are laid out with them.
pub(super) fn write_as_drawn(root: &Element) -> String {
    let mut out = String::new();
    write_verbatim(root, &mut out);
    out
}

fn write_verbatim(element: &Element, out: &mut String) {
    write_opening(element, out);
    if element.children.is_empty() {
        out.push_str("/>");
        return;
    }
    out.push('>');
    let laid_out = !holds_text(&element.name);
    for node in &element.children {
        match node {
            Node::Element(child) => {
                if laid_out {
                    out.push('\n');
                }
                write_verbatim(child, out);
            }
            Node::Text(text) => out.push_str(text),
        }
    }
    if laid_out && element.child_elements().next().is_some() {
        out.push('\n');
    }
    out.push_str("</");
    out.push_str(&element.name);
    out.push('>');
}

fn write_opening(element: &Element, out: &mut String) {
    out.push('<');
    out.push_str(&element.name);
    for (name, value) in &element.attributes {
        out.push(' ');
        out.push_str(name);
        out.push_str("=\"");
        out.push_str(&escape_attribute(value));
        out.push('"');
    }
}

fn write_element(element: &Element, depth: usize, out: &mut String) {
    let indent = "  ".repeat(depth);
    out.push_str(&indent);
    write_opening(element, out);
    if element.children.is_empty() {
        out.push_str("/>\n");
        return;
    }
    let mixed = holds_text(&element.name);
    if mixed {
        out.push('>');
        for node in &element.children {
            match node {
                Node::Text(text) => {
                    out.push_str(&text.split_whitespace().collect::<Vec<_>>().join(" "))
                }
                Node::Element(child) => {
                    let mut inner = String::new();
                    write_element(child, 0, &mut inner);
                    out.push_str(inner.trim_end());
                }
            }
        }
        out.push_str("</");
        out.push_str(&element.name);
        out.push_str(">\n");
        return;
    }
    out.push_str(">\n");
    for node in &element.children {
        match node {
            Node::Element(child) => write_element(child, depth + 1, out),
            Node::Text(text) if !text.trim().is_empty() => {
                out.push_str(&indent);
                out.push_str("  ");
                out.push_str(&text.split_whitespace().collect::<Vec<_>>().join(" "));
                out.push('\n');
            }
            Node::Text(_) => {}
        }
    }
    out.push_str(&indent);
    out.push_str("</");
    out.push_str(&element.name);
    out.push_str(">\n");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_nested_elements_attributes_cdata_and_skips_the_prolog() {
        let root = parse("<?xml version=\"1.0\"?><!DOCTYPE svg [<!ENTITY x \"y\">]><!-- c --><svg a='1' b=\"2\"><g><text>Hi &amp; <![CDATA[<bye>]]></text></g><rect/></svg>").expect("parsed");
        assert_eq!(root.name, "svg");
        assert_eq!(root.attribute("a"), Some("1"));
        let group = root.child_elements().next().expect("g");
        assert_eq!(
            group.child_elements().next().expect("text").text(),
            "Hi & <bye>"
        );
        assert_eq!(root.child_elements().count(), 2);
    }

    #[test]
    fn refuses_unclosed_and_mismatched_markup_and_runaway_nesting() {
        assert!(matches!(
            parse("<svg><g></svg>"),
            Err(XmlError::Malformed(_))
        ));
        assert!(matches!(parse("<svg"), Err(XmlError::Malformed(_))));
        assert_eq!(parse("just text"), Err(XmlError::Empty));
        let deep = format!("{}{}", "<g>".repeat(100), "</g>".repeat(100));
        assert_eq!(parse(&format!("<svg>{deep}</svg>")), Err(XmlError::TooDeep));
    }

    #[test]
    fn writes_one_line_per_element_with_no_blank_lines_and_keeps_entities() {
        let root =
            parse("<svg a=\"x &amp; y\" b='say \"hi\"'><g>\n\n<text>A &lt; B</text></g></svg>")
                .expect("parsed");
        let written = write(&root);
        assert_eq!(
            written,
            "<svg a=\"x &amp; y\" b=\"say &quot;hi&quot;\">\n  <g>\n    <text>A &lt; B</text>\n  </g>\n</svg>"
        );
        assert!(!written.contains("\n\n"));
    }
}
