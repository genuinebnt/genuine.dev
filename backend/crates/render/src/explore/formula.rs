//! The arithmetic a `:::explore` block may do: numbers, its sliders' names and a fixed set of operations, parsed here
//! into a tree. The reader's browser walks that tree (`frontend/lib/explore.ts`); nothing a post says is run as code.

use serde_json::{Value, json};

/// Past this, a formula is a program.
const MAX_DEPTH: usize = 32;

#[derive(Debug, Clone, PartialEq)]
pub(super) enum Expr {
    Number(f64),
    /// A slider's value.
    Name(String),
    /// An operation by its symbol or function name, and what it takes.
    Apply(&'static str, Vec<Expr>),
}

#[derive(Debug, Clone, PartialEq)]
pub(super) enum Token {
    Number(f64),
    Name(String),
    Text(String),
    Symbol(&'static str),
}

/// Longest first, so `>=` is not read as `>` and `=`.
const SYMBOLS: [&str; 20] = [
    "..", ">=", "<=", "==", "!=", "&&", "||", "+", "-", "*", "/", "%", "(", ")", ",", "?", ":",
    "=", ">", "<",
];

pub(super) fn tokens(line: &str) -> Result<Vec<Token>, String> {
    let mut tokens = Vec::new();
    let mut rest = line.trim_start();
    while let Some(first) = rest.chars().next() {
        let taken = if first == '"' {
            let end = rest[1..].find('"').ok_or("a quote is not closed")?;
            tokens.push(Token::Text(rest[1..=end].to_owned()));
            end + 2
        } else if first.is_ascii_digit() {
            let mut end = rest
                .find(|c: char| !c.is_ascii_digit())
                .unwrap_or(rest.len());
            // A dot is part of the number only before a digit, so `1..7` is a range.
            if let Some(fraction) = rest[end..]
                .strip_prefix('.')
                .filter(|after| after.starts_with(|c: char| c.is_ascii_digit()))
            {
                end += 1 + fraction
                    .find(|c: char| !c.is_ascii_digit())
                    .unwrap_or(fraction.len());
            }
            tokens.push(Token::Number(
                rest[..end]
                    .parse()
                    .map_err(|_| format!("`{}` is not a number", &rest[..end]))?,
            ));
            end
        } else if first.is_alphabetic() || first == '_' {
            let end = rest
                .find(|c: char| !(c.is_alphanumeric() || c == '_'))
                .unwrap_or(rest.len());
            tokens.push(Token::Name(rest[..end].to_owned()));
            end
        } else {
            let symbol = SYMBOLS
                .into_iter()
                .find(|symbol| rest.starts_with(symbol))
                .ok_or_else(|| format!("`{first}` means nothing here"))?;
            tokens.push(Token::Symbol(symbol));
            symbol.len()
        };
        rest = rest[taken..].trim_start();
    }
    Ok(tokens)
}

/// Each name a formula may call, and how many values it takes.
const FUNCTIONS: [(&str, usize); 7] = [
    ("min", 2),
    ("max", 2),
    ("floor", 1),
    ("ceil", 1),
    ("round", 1),
    ("sqrt", 1),
    ("log2", 1),
];

/// Weakest first: each level's operators bind their two sides more tightly than the level before.
const LEVELS: [&[&str]; 4] = [
    &["||"],
    &["&&"],
    &[">=", "<=", "==", "!=", ">", "<"],
    &["+", "-"],
];
const TIGHTEST: &[&str] = &["*", "/", "%"];

/// A position in a line's tokens.
pub(super) struct Cursor<'a> {
    tokens: &'a [Token],
    at: usize,
    /// The names a formula may use: the sliders written before it.
    names: &'a [String],
}

impl<'a> Cursor<'a> {
    pub(super) fn new(tokens: &'a [Token], names: &'a [String]) -> Self {
        Self {
            tokens,
            at: 0,
            names,
        }
    }

    pub(super) fn done(&self) -> bool {
        self.at == self.tokens.len()
    }

    pub(super) fn take(&mut self) -> Option<&'a Token> {
        let token = self.tokens.get(self.at)?;
        self.at += 1;
        Some(token)
    }

    pub(super) fn eat(&mut self, symbol: &str) -> bool {
        let found = matches!(self.tokens.get(self.at), Some(Token::Symbol(s)) if *s == symbol);
        self.at += usize::from(found);
        found
    }

    pub(super) fn eat_word(&mut self, word: &str) -> bool {
        let found = matches!(self.tokens.get(self.at), Some(Token::Name(name)) if name == word);
        self.at += usize::from(found);
        found
    }

    pub(super) fn text(&mut self) -> Option<&'a str> {
        match self.tokens.get(self.at) {
            Some(Token::Text(text)) => {
                self.at += 1;
                Some(text)
            }
            _ => None,
        }
    }

    pub(super) fn expression(&mut self) -> Result<Expr, String> {
        self.level(0, 0)
    }

    fn level(&mut self, level: usize, depth: usize) -> Result<Expr, String> {
        if depth > MAX_DEPTH {
            return Err("a formula is nested too deeply".to_owned());
        }
        let operators = LEVELS.get(level).copied().unwrap_or(TIGHTEST);
        let next = |cursor: &mut Self| {
            if level < LEVELS.len() {
                cursor.level(level + 1, depth)
            } else {
                cursor.value(depth)
            }
        };
        let mut left = next(self)?;
        let mut chained = 0;
        while let Some(operator) = operators
            .iter()
            .copied()
            .find(|operator| self.eat(operator))
        {
            chained += 1;
            if chained > MAX_DEPTH {
                return Err("a formula is too long".to_owned());
            }
            left = Expr::Apply(operator, vec![left, next(self)?]);
        }
        Ok(left)
    }

    fn value(&mut self, depth: usize) -> Result<Expr, String> {
        if depth > MAX_DEPTH {
            return Err("a formula is nested too deeply".to_owned());
        }
        match self.take() {
            Some(Token::Number(number)) => Ok(Expr::Number(*number)),
            Some(Token::Symbol("-")) => Ok(Expr::Apply("neg", vec![self.value(depth + 1)?])),
            Some(Token::Symbol("(")) => {
                let inner = self.level(0, depth + 1)?;
                if self.eat(")") {
                    Ok(inner)
                } else {
                    Err("a `(` is not closed".to_owned())
                }
            }
            Some(Token::Name(name)) => {
                if let Some(&(function, takes)) =
                    FUNCTIONS.iter().find(|(function, _)| function == name)
                {
                    if !self.eat("(") {
                        return Err(format!("`{function}` is written `{function}(…)`"));
                    }
                    let mut given = vec![self.level(0, depth + 1)?];
                    while self.eat(",") {
                        given.push(self.level(0, depth + 1)?);
                    }
                    if !self.eat(")") || given.len() != takes {
                        return Err(format!(
                            "`{function}` takes {takes} value{}",
                            if takes == 1 { "" } else { "s" }
                        ));
                    }
                    Ok(Expr::Apply(function, given))
                } else if self.names.iter().any(|known| known == name) {
                    Ok(Expr::Name(name.clone()))
                } else {
                    Err(format!("`{name}` is not a slider written above"))
                }
            }
            _ => Err("a formula is missing a value".to_owned()),
        }
    }
}

pub(super) fn is_function(name: &str) -> bool {
    FUNCTIONS.iter().any(|(function, _)| *function == name)
}

/// The tree as the browser reads it: a number, a slider's name, or `[operation, …values]`.
pub(super) fn to_json(expr: &Expr) -> Value {
    match expr {
        Expr::Number(number) => json!(number),
        Expr::Name(name) => json!(name),
        Expr::Apply(operator, given) => Value::Array(
            std::iter::once(json!(operator))
                .chain(given.iter().map(to_json))
                .collect(),
        ),
    }
}

fn truth(holds: bool) -> f64 {
    f64::from(u8::from(holds))
}

/// Each slider's name and value.
pub(super) type Values = [(String, f64)];

/// Works a formula out. `frontend/lib/explore.ts` gives the same answers; a shared list of cases holds both to them.
pub(super) fn evaluate(expr: &Expr, values: &Values) -> f64 {
    match expr {
        Expr::Number(number) => *number,
        Expr::Name(name) => values
            .iter()
            .find(|(known, _)| known == name)
            .map_or(f64::NAN, |(_, value)| *value),
        Expr::Apply(operator, given) => {
            let a = given.first().map_or(f64::NAN, |e| evaluate(e, values));
            let b = given.get(1).map_or(f64::NAN, |e| evaluate(e, values));
            match *operator {
                "+" => a + b,
                "-" => a - b,
                "*" => a * b,
                "/" => a / b,
                "%" => a % b,
                ">" => truth(a > b),
                "<" => truth(a < b),
                ">=" => truth(a >= b),
                "<=" => truth(a <= b),
                "==" => truth(a == b),
                "!=" => truth(a != b),
                "&&" => truth(holds(a) && holds(b)),
                "||" => truth(holds(a) || holds(b)),
                "neg" => -a,
                // Not `f64::min`, which skips a NaN that the browser would keep.
                "min" if a.is_nan() || b.is_nan() => f64::NAN,
                "max" if a.is_nan() || b.is_nan() => f64::NAN,
                "min" => a.min(b),
                "max" => a.max(b),
                "floor" => a.floor(),
                "ceil" => a.ceil(),
                "round" => a.round(),
                "sqrt" => a.sqrt(),
                "log2" => a.log2(),
                _ => f64::NAN,
            }
        }
    }
}

/// Whether a condition holds: neither zero nor not-a-number.
pub(super) fn holds(value: f64) -> bool {
    value != 0.0 && !value.is_nan()
}

/// A value as a reader sees it: two decimals at most.
pub(super) fn shown(value: f64) -> String {
    if !value.is_finite() {
        return "n/a".to_owned();
    }
    // Adding zero turns a negative zero into a plain one.
    ((value * 100.0).round() / 100.0 + 0.0).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The formula, its sliders and what a reader is shown.
    type Case = (&'static str, &'static [(&'static str, f64)], &'static str);

    /// Cases the browser's evaluator is tested against too.
    const CASES: [Case; 10] = [
        ("R + W > N", &[("R", 3.0), ("W", 3.0), ("N", 5.0)], "1"),
        ("1 + 2 * 3 - 4 / 8", &[], "6.5"),
        ("(1 + 2) * 3", &[], "9"),
        ("-N % 3", &[("N", 7.0)], "-1"),
        ("round(-5 / 2)", &[], "-3"),
        ("min(N, 4) + max(N, 4)", &[("N", 7.0)], "11"),
        (
            "floor(N / 2) + ceil(N / 2) + sqrt(N * N) + log2(8)",
            &[("N", 7.0)],
            "17",
        ),
        ("N >= 2 && N != 3 || N == 9", &[("N", 3.0)], "0"),
        ("1 / (N - N)", &[("N", 2.0)], "n/a"),
        ("N / 3", &[("N", 1.0)], "0.33"),
    ];

    fn fixture_path() -> std::path::PathBuf {
        std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../../frontend/lib/explore.cases.generated.json")
    }

    #[test]
    fn formulas_give_the_answers_the_browser_is_tested_against() {
        let mut cases = Vec::new();
        for (formula, values, expected) in CASES {
            let names: Vec<String> = values.iter().map(|(name, _)| (*name).to_owned()).collect();
            let tokens = tokens(formula).expect(formula);
            let mut cursor = Cursor::new(&tokens, &names);
            let expr = cursor.expression().expect(formula);
            assert!(cursor.done(), "{formula}");
            let values: Vec<(String, f64)> = values
                .iter()
                .map(|(name, value)| ((*name).to_owned(), *value))
                .collect();

            assert_eq!(shown(evaluate(&expr, &values)), expected, "{formula}");

            let values: serde_json::Map<String, Value> = values
                .into_iter()
                .map(|(name, value)| (name, json!(value)))
                .collect();
            cases.push(json!({ "formula": formula, "tree": to_json(&expr), "values": values, "shown": expected }));
        }
        let written = serde_json::to_string_pretty(&cases).expect("cases are JSON") + "\n";
        if std::env::var_os("UPDATE_GENERATED").is_some() {
            std::fs::write(fixture_path(), &written).expect("the frontend directory is there");
        }
        let on_disk = std::fs::read_to_string(fixture_path()).unwrap_or_default();

        assert_eq!(
            on_disk, written,
            "explore.cases.generated.json is stale: run `UPDATE_GENERATED=1 cargo test -p genuine-render formulas`"
        );
    }

    #[test]
    fn what_is_not_arithmetic_is_refused() {
        for formula in [
            "alert(1)",
            "N.constructor",
            "N;",
            "min(1)",
            "2 +",
            "(1",
            "\"text\" + 1",
        ] {
            let names = vec!["N".to_owned()];
            let refused = tokens(formula).and_then(|tokens| {
                let mut cursor = Cursor::new(&tokens, &names);
                cursor.expression()?;
                cursor
                    .done()
                    .then_some(())
                    .ok_or_else(|| "words are left over".to_owned())
            });

            assert!(refused.is_err(), "{formula}");
        }
    }

    #[test]
    fn a_formula_nested_past_the_limit_is_refused_rather_than_overflowing() {
        let formula = format!("{}1{}", "(".repeat(5000), ")".repeat(5000));
        let tokens = tokens(&formula).expect("only brackets");

        assert!(Cursor::new(&tokens, &[]).expression().is_err());
    }
}
