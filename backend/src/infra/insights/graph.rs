//! The detectors about how pages relate (docs/AGENT-PLAN.md §38, Library and Graph rows): pages nothing links to or from,
//! a page many link to that links to nothing, two groups of pages with no link between them, two posts that say the
//! same thing, links that went dead, pinned versions that went stale, and the shape of a draft.
//!
//! Detectors that name one page carry its slug as the finding's subject, which is how the editor lists the cards about
//! its own document. Detectors that name several put every slug in a fact called `ring`, which is how the Graph
//! rings the nodes concerned.

use std::collections::{HashMap, HashSet};

use agent_insights::{Action, Ask, Detector, Fact, Finding, Severity, Subject};
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};

use super::pack::{InsightInput, open_post, posts};
use crate::cpu;
use crate::domain::{Status, is_outdated};
use crate::error::AppError;
use crate::infra::health::{
    PgContentHealth, PublishedCodeBlock, PublishedPage, own_host, page_links, versions_named,
};
use crate::infra::linkcheck::LinkState;

/// A page that can be a node on the graph.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Node {
    pub slug: String,
    pub title: String,
}

/// Two posts whose text is close enough to be one post.
#[derive(Debug, Clone, PartialEq)]
pub struct Overlap {
    pub first: Node,
    pub second: Node,
    pub similarity: f32,
}

/// A published page with links that came back gone.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DeadLinks {
    pub page: Node,
    pub urls: Vec<String>,
}

/// A published page that names a crate version a release line behind the newest.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StaleVersions {
    pub page: Node,
    /// `tokio 0.2 → 1.38`.
    pub pins: Vec<String>,
}

/// What the page detectors read.
#[derive(Debug, Clone, Default)]
pub struct LinkFacts {
    /// Published posts, wiki pages and TILs: the graph's nodes.
    pub nodes: Vec<Node>,
    /// `[[wikilink]]` pairs between nodes, by slug: from, to.
    pub edges: Vec<(String, String)>,
    pub overlaps: Vec<Overlap>,
    pub dead_links: Vec<DeadLinks>,
    pub stale_versions: Vec<StaleVersions>,
}

const GRAPH: &str = "graph";
/// A graph this small has nothing to say about its shape.
const GRAPH_MIN_NODES: usize = 6;
const RING_MAX: usize = 12;

fn on(screens: &[&str]) -> Vec<String> {
    screens.iter().map(|screen| (*screen).to_owned()).collect()
}

fn degrees(facts: &LinkFacts) -> HashMap<&str, (usize, usize)> {
    let mut counts: HashMap<&str, (usize, usize)> = facts
        .nodes
        .iter()
        .map(|node| (node.slug.as_str(), (0, 0)))
        .collect();
    for (from, to) in &facts.edges {
        if from == to {
            continue;
        }
        if let Some(entry) = counts.get_mut(from.as_str()) {
            entry.1 += 1;
        }
        if let Some(entry) = counts.get_mut(to.as_str()) {
            entry.0 += 1;
        }
    }
    counts
}

/// Pages with no link in and none out.
pub struct IsolatedPages;

impl Detector<InsightInput> for IsolatedPages {
    fn id(&self) -> &'static str {
        "isolated_pages"
    }

    fn describes(&self) -> &'static str {
        "Pages that link to nothing and that nothing links to, rung on the graph."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let facts = &input.links;
        if facts.nodes.len() < GRAPH_MIN_NODES {
            return Vec::new();
        }
        let counts = degrees(facts);
        let isolated: Vec<&Node> = facts
            .nodes
            .iter()
            .filter(|node| counts.get(node.slug.as_str()) == Some(&(0, 0)))
            .collect();
        if isolated.is_empty() {
            return Vec::new();
        }
        let ring: Vec<String> = isolated
            .iter()
            .take(RING_MAX)
            .map(|node| node.slug.clone())
            .collect();
        let count = isolated.len();
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "graph-isolated"),
            severity: Severity::Note,
            facts: vec![
                Fact::new("pages with no links", count as u64, "document_links, both directions"),
                Fact::new("pages on the graph", facts.nodes.len() as u64, "published posts, wiki pages and TILs"),
                Fact::new("ring", ring, "slugs of the pages concerned"),
            ],
            headline: format!("{count} pages are islands on the graph"),
            body: "No wikilink points to them and none leaves them; one link each puts them on a path.".to_owned(),
            action: Some(Action {
                label: "Show the graph".to_owned(),
                href: "/graph".to_owned(),
            }),
            ask: Some(Ask {
                label: "Propose links".to_owned(),
                prompt: format!(
                    "These {count} pages have no wikilinks in or out: {}. Propose a wikilink each way between each and its closest related page.",
                    isolated.iter().take(RING_MAX).map(|node| format!("“{}”", node.title)).collect::<Vec<_>>().join(", ")
                ),
            }),
            surfaces: on(&[GRAPH]),
            value: 0.35,
            confidence: 0.9,
            valid_until: None,
        }]
    }
}

/// A page many pages link to that links to none.
pub struct DeadEndHub;

const HUB_MIN_INBOUND: usize = 3;
const HUB_SHOWN: usize = 3;

impl Detector<InsightInput> for DeadEndHub {
    fn id(&self) -> &'static str {
        "dead_end_hub"
    }

    fn describes(&self) -> &'static str {
        "A page three or more pages link to that links onward to nothing."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let facts = &input.links;
        if facts.nodes.len() < GRAPH_MIN_NODES {
            return Vec::new();
        }
        let counts = degrees(facts);
        let mut hubs: Vec<(&Node, usize)> = facts
            .nodes
            .iter()
            .filter_map(|node| {
                let (inbound, outbound) = counts.get(node.slug.as_str()).copied()?;
                (inbound >= HUB_MIN_INBOUND && outbound == 0).then_some((node, inbound))
            })
            .collect();
        hubs.sort_by_key(|(_, inbound)| std::cmp::Reverse(*inbound));
        hubs.into_iter()
            .take(HUB_SHOWN)
            .map(|(node, inbound)| Finding {
                detector: self.id().to_owned(),
                subject: Subject::new("post", &node.slug),
                severity: Severity::Note,
                facts: vec![
                    Fact::new("title", node.title.clone(), "documents.title"),
                    Fact::new("pages linking to it", inbound as u64, "document_links.to_slug"),
                    Fact::new("links out of it", 0u64, "document_links.from_document_id"),
                    Fact::new("ring", vec![node.slug.clone()], "slug of the page concerned"),
                ],
                headline: format!("“{}” is a hub that links nowhere", node.title),
                body: format!("{inbound} pages link to it and it sends readers no further."),
                action: Some(open_post(&node.slug)),
                ask: Some(Ask {
                    label: "Propose links out".to_owned(),
                    prompt: format!(
                        "“{}” has {inbound} pages linking to it and no links out. Propose wikilinks from it to the pages it should lead on to.",
                        node.title
                    ),
                }),
                surfaces: on(&["articles", GRAPH, "editor"]),
                value: 0.4,
                confidence: 0.85,
                valid_until: None,
            })
            .collect()
    }
}

/// Two groups of pages with no link between them.
pub struct UnbridgedClusters;

/// A group this small is a page or two, not a cluster.
const CLUSTER_MIN_NODES: usize = 3;

/// The connected groups of nodes, links read in either direction, biggest first.
fn clusters(facts: &LinkFacts) -> Vec<Vec<&str>> {
    let mut neighbours: HashMap<&str, Vec<&str>> = HashMap::new();
    for node in &facts.nodes {
        neighbours.entry(node.slug.as_str()).or_default();
    }
    for (from, to) in &facts.edges {
        if from != to
            && neighbours.contains_key(from.as_str())
            && neighbours.contains_key(to.as_str())
        {
            neighbours
                .entry(from.as_str())
                .or_default()
                .push(to.as_str());
            neighbours
                .entry(to.as_str())
                .or_default()
                .push(from.as_str());
        }
    }
    let mut seen: HashSet<&str> = HashSet::new();
    let mut groups = Vec::new();
    for node in &facts.nodes {
        if seen.contains(node.slug.as_str()) {
            continue;
        }
        let mut group = Vec::new();
        let mut stack = vec![node.slug.as_str()];
        while let Some(current) = stack.pop() {
            if !seen.insert(current) {
                continue;
            }
            group.push(current);
            stack.extend(neighbours[current].iter().copied());
        }
        groups.push(group);
    }
    groups.sort_by_key(|group| std::cmp::Reverse(group.len()));
    groups
}

impl Detector<InsightInput> for UnbridgedClusters {
    fn id(&self) -> &'static str {
        "unbridged_clusters"
    }

    fn describes(&self) -> &'static str {
        "Two groups of three or more pages with no link between them."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let groups: Vec<Vec<&str>> = clusters(&input.links)
            .into_iter()
            .filter(|group| group.len() >= CLUSTER_MIN_NODES)
            .collect();
        let [big, small, ..] = groups.as_slice() else {
            return Vec::new();
        };
        let title_of: HashMap<&str, &str> = input
            .links
            .nodes
            .iter()
            .map(|node| (node.slug.as_str(), node.title.as_str()))
            .collect();
        let mut ring: Vec<String> = small
            .iter()
            .chain(big.iter())
            .map(|slug| (*slug).to_owned())
            .collect();
        ring.truncate(RING_MAX);
        // Anchor on the smaller group's best-known page, so the finding keeps its identity as the groups grow.
        let mut anchor = small.clone();
        anchor.sort_unstable();
        let anchor = anchor[0];
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("cluster", anchor),
            severity: Severity::Note,
            facts: vec![
                Fact::new(
                    "pages in the larger group",
                    big.len() as u64,
                    "connected pages by wikilink, either direction",
                ),
                Fact::new(
                    "pages in the smaller group",
                    small.len() as u64,
                    "connected pages by wikilink, either direction",
                ),
                Fact::new(
                    "a page of the smaller group",
                    title_of.get(anchor).copied().unwrap_or(anchor),
                    "documents.title",
                ),
                Fact::new("ring", ring, "slugs of the pages concerned"),
            ],
            headline: format!(
                "{} pages sit apart from the other {}",
                small.len(),
                big.len()
            ),
            body: format!(
                "Nothing links between them, starting with “{}”; one link each way joins the groups.",
                title_of.get(anchor).copied().unwrap_or(anchor)
            ),
            action: Some(Action {
                label: "Show the graph".to_owned(),
                href: "/graph".to_owned(),
            }),
            ask: Some(Ask {
                label: "Propose a bridge".to_owned(),
                prompt: format!(
                    "{} pages starting with “{}” have no wikilink to or from the other {} pages. Propose one wikilink each way between the closest pair.",
                    small.len(),
                    title_of.get(anchor).copied().unwrap_or(anchor),
                    big.len()
                ),
            }),
            surfaces: on(&["articles", GRAPH]),
            value: 0.4,
            confidence: 0.8,
            valid_until: None,
        }]
    }
}

/// Two posts so alike that one may be enough.
pub struct OverlappingPosts;

/// Cosine similarity of two posts' mean embeddings at which they read as one post. Set by judgment, not measurement:
/// tune it against the real corpus (docs/AGENT-PLAN.md §38).
pub const OVERLAP_SIMILARITY: f32 = 0.9;
const OVERLAP_SHOWN: usize = 3;

impl Detector<InsightInput> for OverlappingPosts {
    fn id(&self) -> &'static str {
        "overlapping_posts"
    }

    fn describes(&self) -> &'static str {
        "Two published posts whose meaning, by embedding, is nearly the same."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let mut pairs: Vec<&Overlap> = input
            .links
            .overlaps
            .iter()
            .filter(|pair| pair.similarity >= OVERLAP_SIMILARITY)
            .collect();
        pairs.sort_by(|a, b| b.similarity.total_cmp(&a.similarity));
        pairs
            .into_iter()
            .take(OVERLAP_SHOWN)
            .map(|pair| {
                let percent = (pair.similarity * 100.0).round() as u64;
                let mut slugs = [pair.first.slug.clone(), pair.second.slug.clone()];
                slugs.sort();
                Finding {
                    detector: self.id().to_owned(),
                    subject: Subject::new("pair", slugs.join("|")),
                    severity: Severity::Note,
                    facts: vec![
                        Fact::new("first post", pair.first.title.clone(), "documents.title"),
                        Fact::new("second post", pair.second.title.clone(), "documents.title"),
                        Fact::new("similarity, percent", percent, "cosine of the posts' mean embeddings"),
                        Fact::new("ring", slugs.to_vec(), "slugs of the posts concerned"),
                    ],
                    headline: format!("“{}” and “{}” overlap", pair.first.title, pair.second.title),
                    body: format!("Their text is {percent}% alike by embedding; merge them or make each its own."),
                    action: Some(open_post(&pair.first.slug)),
                    ask: Some(Ask {
                        label: "Merge or differentiate".to_owned(),
                        prompt: format!(
                            "“{}” and “{}” are {percent}% alike by embedding. Read both and propose whether to merge them or how to differentiate each, as proposals I can accept.",
                            pair.first.title, pair.second.title
                        ),
                    }),
                    surfaces: on(&["articles", "editor", GRAPH]),
                    value: 0.5,
                    confidence: 0.6,
                    valid_until: None,
                }
            })
            .collect()
    }
}

/// A published post with links the last check found gone.
pub struct DeadLink;

const DEAD_LINK_SHOWN: usize = 4;
const URLS_NAMED: usize = 3;

impl Detector<InsightInput> for DeadLink {
    fn id(&self) -> &'static str {
        "dead_link"
    }

    fn describes(&self) -> &'static str {
        "A published post with an outside link that answered 404 or 410 at the last check."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        input
            .links
            .dead_links
            .iter()
            .filter(|page| !page.urls.is_empty())
            .take(DEAD_LINK_SHOWN)
            .map(|page| {
                let count = page.urls.len();
                let shown: Vec<String> = page.urls.iter().take(URLS_NAMED).cloned().collect();
                Finding {
                    detector: self.id().to_owned(),
                    subject: Subject::new("post", &page.page.slug),
                    severity: Severity::Warn,
                    facts: vec![
                        Fact::new("title", page.page.title.clone(), "documents.title"),
                        Fact::new("dead links", count as u64, "link_checks with status 404 or 410"),
                        Fact::new("first dead links", shown.clone(), "link_checks.url"),
                    ],
                    headline: format!("“{}” has {count} dead {}", page.page.title, if count == 1 { "link" } else { "links" }),
                    body: format!("The last check found {} gone.", shown[0]),
                    action: Some(open_post(&page.page.slug)),
                    ask: Some(Ask {
                        label: "Find replacements".to_owned(),
                        prompt: format!(
                            "“{}” links to pages that are gone: {}. Propose a replacement or an archived copy for each, as reference proposals.",
                            page.page.title,
                            shown.join(", ")
                        ),
                    }),
                    surfaces: on(&["articles", "editor"]),
                    value: 0.65,
                    confidence: 0.85,
                    valid_until: None,
                }
            })
            .collect()
    }
}

/// A published post that pins or names an older release line than the newest.
pub struct OutdatedVersion;

const OUTDATED_SHOWN: usize = 3;

impl Detector<InsightInput> for OutdatedVersion {
    fn id(&self) -> &'static str {
        "outdated_version"
    }

    fn describes(&self) -> &'static str {
        "A published post whose code or text names a crate a release line behind the newest on crates.io."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        input
            .links
            .stale_versions
            .iter()
            .filter(|page| !page.pins.is_empty())
            .take(OUTDATED_SHOWN)
            .map(|page| {
                let count = page.pins.len();
                Finding {
                    detector: self.id().to_owned(),
                    subject: Subject::new("post", &page.page.slug),
                    severity: Severity::Note,
                    facts: vec![
                        Fact::new("title", page.page.title.clone(), "documents.title"),
                        Fact::new("old versions", count as u64, "manifests and sentences against crate_versions"),
                        Fact::new("pins", page.pins.clone(), "version in the post → newest release"),
                    ],
                    headline: format!("“{}” names {count} old crate {}", page.page.title, if count == 1 { "version" } else { "versions" }),
                    body: format!("For example {}.", page.pins[0]),
                    action: Some(open_post(&page.page.slug)),
                    ask: Some(Ask {
                        label: "Propose the update".to_owned(),
                        prompt: format!(
                            "“{}” names older crate versions ({}). Read it, and propose the version bumps and every sentence and code block they change, as proposals I can accept. Leave a version that is told as history.",
                            page.page.title,
                            page.pins.join(", ")
                        ),
                    }),
                    surfaces: on(&["articles", "editor"]),
                    value: 0.35,
                    confidence: 0.8,
                    valid_until: None,
                }
            })
            .collect()
    }
}

/// A paragraph so long that readers lose the thread.
pub struct LongParagraph;

const LONG_PARAGRAPH_WORDS: usize = 220;

impl Detector<InsightInput> for LongParagraph {
    fn id(&self) -> &'static str {
        "long_paragraph"
    }

    fn describes(&self) -> &'static str {
        "A paragraph of over 220 words in a post, listed in that post's editor."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        input
            .documents
            .iter()
            .filter(|doc| doc.is_post && doc.shape.longest_paragraph_words > LONG_PARAGRAPH_WORDS)
            .map(|doc| Finding {
                detector: self.id().to_owned(),
                subject: Subject::new("post", &doc.slug),
                severity: Severity::Note,
                facts: vec![
                    Fact::new("title", doc.title.clone(), "documents.title"),
                    Fact::new("words in the longest paragraph", doc.shape.longest_paragraph_words as u64, "paragraphs of documents.body_markdown"),
                    Fact::new("it begins", doc.shape.longest_paragraph_start.clone(), "documents.body_markdown"),
                ],
                headline: format!("“{}” has a {}-word paragraph", doc.title, doc.shape.longest_paragraph_words),
                body: format!("It begins “{}”; splitting it gives readers a place to rest.", doc.shape.longest_paragraph_start),
                action: Some(open_post(&doc.slug)),
                ask: Some(Ask {
                    label: "Split it".to_owned(),
                    prompt: format!(
                        "In “{}” the paragraph that begins “{}” runs {} words. Propose where to split it.",
                        doc.title, doc.shape.longest_paragraph_start, doc.shape.longest_paragraph_words
                    ),
                }),
                surfaces: on(&["editor"]),
                value: 0.25,
                confidence: 0.95,
                valid_until: None,
            })
            .collect()
    }
}

/// A heading that jumps down a level.
pub struct HeadingJump;

impl Detector<InsightInput> for HeadingJump {
    fn id(&self) -> &'static str {
        "heading_jump"
    }

    fn describes(&self) -> &'static str {
        "A heading that skips a level, such as an h2 followed by an h4, listed in that post's editor."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        input
            .documents
            .iter()
            .filter(|doc| doc.is_post)
            .filter_map(|doc| doc.shape.heading_jump.as_ref().map(|jump| (doc, jump)))
            .map(|(doc, jump)| Finding {
                detector: self.id().to_owned(),
                subject: Subject::new("post", &doc.slug),
                severity: Severity::Note,
                facts: vec![
                    Fact::new("title", doc.title.clone(), "documents.title"),
                    Fact::new("heading", jump.heading.clone(), "documents.body_markdown"),
                    Fact::new(
                        "level before",
                        u64::from(jump.from_level),
                        "heading levels in order",
                    ),
                    Fact::new(
                        "level after",
                        u64::from(jump.to_level),
                        "heading levels in order",
                    ),
                ],
                headline: format!(
                    "“{}” jumps from h{} to h{}",
                    doc.title, jump.from_level, jump.to_level
                ),
                body: format!(
                    "The heading “{}” skips a level, which breaks the outline for screen readers.",
                    jump.heading
                ),
                action: Some(open_post(&doc.slug)),
                ask: None,
                surfaces: on(&["editor"]),
                value: 0.2,
                confidence: 0.95,
                valid_until: None,
            })
            .collect()
    }
}

/// A draft with every section written but one or two.
pub struct NearlyDone;

const NEARLY_MIN_SECTIONS: usize = 4;
const NEARLY_MIN_WORDS: usize = 500;
const NEARLY_RECENT_DAYS: i64 = 30;

impl Detector<InsightInput> for NearlyDone {
    fn id(&self) -> &'static str {
        "nearly_done"
    }

    fn describes(&self) -> &'static str {
        "A recent draft whose outline is written except for a section or two."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        posts(input, Status::Draft)
            .filter(|doc| now - doc.updated_at <= Duration::days(NEARLY_RECENT_DAYS))
            .filter(|doc| doc.words >= NEARLY_MIN_WORDS && doc.shape.sections >= NEARLY_MIN_SECTIONS)
            .filter(|doc| doc.shape.thin_sections >= 1 && doc.shape.thin_sections * 4 <= doc.shape.sections)
            .map(|doc| {
                let (thin, all) = (doc.shape.thin_sections, doc.shape.sections);
                Finding {
                    detector: self.id().to_owned(),
                    subject: Subject::new("post", &doc.slug),
                    severity: Severity::Note,
                    facts: vec![
                        Fact::new("title", doc.title.clone(), "documents.title"),
                        Fact::new("sections still thin", thin as u64, "sections under 40 words in documents.body_markdown"),
                        Fact::new("sections in the outline", all as u64, "headings with text under them"),
                        Fact::new("words written", doc.words as u64, "words in documents.body_markdown"),
                    ],
                    headline: format!("“{}” is {} of {} sections from done", doc.title, thin, all),
                    body: format!("{} words are written; {} still {} a stub.", doc.words, thin, if thin == 1 { "is" } else { "are" }),
                    action: Some(open_post(&doc.slug)),
                    ask: Some(Ask {
                        label: "Outline the rest".to_owned(),
                        prompt: format!(
                            "“{}” has {thin} of {all} sections still thin. List them and outline what each should say, from the rest of the draft.",
                            doc.title
                        ),
                    }),
                    surfaces: on(&["articles", "library", "editor"]),
                    value: 0.6,
                    confidence: 0.8,
                    valid_until: None,
                }
            })
            .collect()
    }
}

/// The page detectors, in the order the settings screen lists them.
pub fn detectors() -> Vec<Box<dyn Detector<InsightInput>>> {
    vec![
        Box::new(NearlyDone),
        Box::new(LongParagraph),
        Box::new(HeadingJump),
        Box::new(DeadLink),
        Box::new(OutdatedVersion),
        Box::new(OverlappingPosts),
        Box::new(IsolatedPages),
        Box::new(DeadEndHub),
        Box::new(UnbridgedClusters),
    ]
}

/// Reads the graph, the overlap pairs, the dead links and the old crate versions.
pub async fn gather(pool: &PgPool) -> Result<LinkFacts, AppError> {
    let nodes: Vec<(String, String)> = sqlx::query_as(
        "select slug, title from documents \
         where status = 'published' and kind in ('post', 'wiki', 'til')",
    )
    .fetch_all(pool)
    .await?;
    let edges: Vec<(String, String)> = sqlx::query_as(
        "select f.slug, l.to_slug from document_links l join documents f on f.id = l.from_document_id \
         where f.status = 'published' and f.kind in ('post', 'wiki', 'til')",
    )
    .fetch_all(pool)
    .await?;
    let health = PgContentHealth::new(pool.clone());
    Ok(LinkFacts {
        nodes: nodes
            .into_iter()
            .map(|(slug, title)| Node { slug, title })
            .collect(),
        edges,
        overlaps: overlaps(pool).await?,
        dead_links: dead_links(&health).await?,
        stale_versions: stale_versions(&health).await?,
    })
}

async fn overlaps(pool: &PgPool) -> Result<Vec<Overlap>, AppError> {
    let rows: Vec<(String, String, String, String, f32)> = sqlx::query_as(
        "with mean as ( \
             select d.slug, d.title, avg(e.embedding) as vector \
             from document_embeddings e join documents d on d.id = e.document_id \
             where d.kind = 'post' and d.status = 'published' group by d.slug, d.title) \
         select a.slug, a.title, b.slug, b.title, (1 - (a.vector <=> b.vector))::float4 \
         from mean a join mean b on a.slug < b.slug \
         where 1 - (a.vector <=> b.vector) >= $1 order by 5 desc limit 10",
    )
    .bind(f64::from(OVERLAP_SIMILARITY))
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(
            |(first_slug, first_title, second_slug, second_title, similarity)| Overlap {
                first: Node {
                    slug: first_slug,
                    title: first_title,
                },
                second: Node {
                    slug: second_slug,
                    title: second_title,
                },
                similarity,
            },
        )
        .collect())
}

async fn dead_links(health: &PgContentHealth) -> Result<Vec<DeadLinks>, AppError> {
    let checks: HashMap<String, LinkState> = health
        .link_checks()
        .await?
        .into_iter()
        .map(|check| {
            (
                check.url,
                LinkState::from_stored(check.status, check.outcome.as_deref()),
            )
        })
        .collect();
    let pages = health.published_pages().await?;
    Ok(cpu::run(move || dead_links_of(pages, &checks)).await?)
}

fn dead_links_of(pages: Vec<PublishedPage>, checks: &HashMap<String, LinkState>) -> Vec<DeadLinks> {
    let host = own_host();
    let mut found = Vec::new();
    for page in pages {
        if page.kind != "post" {
            continue;
        }
        let urls: Vec<String> = page_links(&page, host.as_deref())
            .into_iter()
            .filter(|url| checks.get(url) == Some(&LinkState::Broken))
            .collect();
        if !urls.is_empty() {
            found.push(DeadLinks {
                page: Node {
                    slug: page.slug,
                    title: page.title,
                },
                urls,
            });
        }
    }
    found.sort_by_key(|page| std::cmp::Reverse(page.urls.len()));
    found
}

async fn stale_versions(health: &PgContentHealth) -> Result<Vec<StaleVersions>, AppError> {
    let latest: HashMap<String, String> = health
        .crate_versions()
        .await?
        .into_iter()
        .map(|krate| (krate.name, krate.latest))
        .collect();
    let (pages, blocks) =
        tokio::try_join!(health.published_pages(), health.published_code_blocks())?;
    Ok(cpu::run(move || stale_versions_of(&pages, &blocks, &latest)).await?)
}

fn stale_versions_of(
    pages: &[PublishedPage],
    blocks: &[PublishedCodeBlock],
    latest: &HashMap<String, String>,
) -> Vec<StaleVersions> {
    let mut by_page: HashMap<&str, StaleVersions> = HashMap::new();
    for one in versions_named(pages, blocks, latest) {
        let newest = &latest[&one.named.name];
        if !is_outdated(&one.named.version, newest) {
            continue;
        }
        let entry = by_page.entry(one.slug).or_insert_with(|| StaleVersions {
            page: Node {
                slug: one.slug.to_owned(),
                title: one.title.to_owned(),
            },
            pins: Vec::new(),
        });
        let pin = format!("{} {} → {}", one.named.name, one.named.version, newest);
        if !entry.pins.contains(&pin) {
            entry.pins.push(pin);
        }
    }
    let mut stale: Vec<StaleVersions> = by_page.into_values().collect();
    stale.sort_by(|a, b| {
        b.pins
            .len()
            .cmp(&a.pins.len())
            .then_with(|| a.page.slug.cmp(&b.page.slug))
    });
    stale
}

#[cfg(test)]
mod tests {
    use time::macros::datetime;

    use super::*;
    use crate::infra::insights::pack::DocFact;
    use crate::infra::insights::shape::{HeadingJump as Jump, Shape};

    const NOW: OffsetDateTime = datetime!(2026-12-21 10:00 UTC);

    fn node(slug: &str) -> Node {
        Node {
            slug: slug.to_owned(),
            title: format!("Title of {slug}"),
        }
    }

    fn graph(slugs: &[&str], edges: &[(&str, &str)]) -> InsightInput {
        InsightInput {
            links: LinkFacts {
                nodes: slugs.iter().map(|slug| node(slug)).collect(),
                edges: edges
                    .iter()
                    .map(|(a, b)| ((*a).to_owned(), (*b).to_owned()))
                    .collect(),
                ..LinkFacts::default()
            },
            ..InsightInput::default()
        }
    }

    #[test]
    fn pages_with_no_links_either_way_are_one_ringed_finding() {
        let data = graph(
            &["a", "b", "c", "d", "e", "lonely", "alone"],
            &[("a", "b"), ("b", "c"), ("c", "d"), ("d", "e")],
        );
        let found = IsolatedPages.detect(&data, NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].headline, "2 pages are islands on the graph");
        assert!(found[0].surfaces == vec!["graph".to_owned()]);
    }

    #[test]
    fn a_small_graph_is_not_judged_for_its_shape() {
        assert!(
            IsolatedPages
                .detect(&graph(&["a", "b", "c"], &[]), NOW)
                .is_empty()
        );
        assert!(
            UnbridgedClusters
                .detect(&graph(&["a", "b", "c"], &[]), NOW)
                .is_empty()
        );
    }

    #[test]
    fn a_page_many_link_to_that_links_nowhere_is_a_dead_end() {
        let data = graph(
            &["hub", "a", "b", "c", "d", "e"],
            &[("a", "hub"), ("b", "hub"), ("c", "hub"), ("a", "b")],
        );
        let found = DeadEndHub.detect(&data, NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].subject.id, "hub");
        let busy = graph(
            &["hub", "a", "b", "c", "d", "e"],
            &[("a", "hub"), ("b", "hub"), ("c", "hub"), ("hub", "d")],
        );
        assert!(DeadEndHub.detect(&busy, NOW).is_empty());
    }

    #[test]
    fn two_groups_with_no_link_between_them_need_a_bridge_but_one_group_does_not() {
        let apart = graph(
            &["a", "b", "c", "x", "y", "z", "solo"],
            &[("a", "b"), ("b", "c"), ("x", "y"), ("y", "z")],
        );
        let found = UnbridgedClusters.detect(&apart, NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].headline, "3 pages sit apart from the other 3");
        let joined = graph(
            &["a", "b", "c", "x", "y", "z"],
            &[("a", "b"), ("b", "c"), ("x", "y"), ("y", "z"), ("c", "x")],
        );
        assert!(UnbridgedClusters.detect(&joined, NOW).is_empty());
    }

    #[test]
    fn overlap_needs_the_threshold_and_names_both_posts_once() {
        let mut data = InsightInput::default();
        data.links.overlaps = vec![
            Overlap {
                first: node("raft-a"),
                second: node("raft-b"),
                similarity: 0.94,
            },
            Overlap {
                first: node("x"),
                second: node("y"),
                similarity: 0.7,
            },
        ];
        let found = OverlappingPosts.detect(&data, NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].subject.id, "raft-a|raft-b");
        assert!(found[0].body.contains("94% alike"));
    }

    #[test]
    fn dead_links_and_stale_pins_name_the_post_and_what_is_wrong() {
        let mut data = InsightInput::default();
        data.links.dead_links = vec![DeadLinks {
            page: node("raft"),
            urls: vec!["https://gone.dev/a".into(), "https://gone.dev/b".into()],
        }];
        data.links.stale_versions = vec![StaleVersions {
            page: node("tokio"),
            pins: vec!["tokio 0.2 → 1.38".into()],
        }];
        let dead = DeadLink.detect(&data, NOW);
        assert_eq!(dead[0].headline, "“Title of raft” has 2 dead links");
        assert_eq!(dead[0].severity, Severity::Warn);
        assert!(dead[0].surfaces.contains(&"editor".to_owned()));
        let stale = OutdatedVersion.detect(&data, NOW);
        assert_eq!(stale[0].body, "For example tokio 0.2 → 1.38.");
    }

    fn draft(shape: Shape) -> DocFact {
        DocFact {
            slug: "raft".into(),
            title: "Raft".into(),
            is_post: true,
            status: Status::Draft,
            updated_at: NOW - Duration::days(3),
            published_at: None,
            scheduled_at: None,
            notifies: true,
            words: 900,
            reading_min: 4,
            cover_lost: false,
            has_summary: false,
            images_without_alt: 0,
            shape,
        }
    }

    fn with_doc(doc: DocFact) -> InsightInput {
        InsightInput {
            documents: vec![doc],
            ..InsightInput::default()
        }
    }

    #[test]
    fn a_draft_with_one_stub_among_many_sections_is_nearly_done() {
        let shape = Shape {
            sections: 6,
            thin_sections: 1,
            ..Shape::default()
        };
        let found = NearlyDone.detect(&with_doc(draft(shape)), NOW);
        assert_eq!(found[0].headline, "“Raft” is 1 of 6 sections from done");
        let half = Shape {
            sections: 6,
            thin_sections: 3,
            ..Shape::default()
        };
        assert!(NearlyDone.detect(&with_doc(draft(half)), NOW).is_empty());
        let finished = Shape {
            sections: 6,
            thin_sections: 0,
            ..Shape::default()
        };
        assert!(
            NearlyDone
                .detect(&with_doc(draft(finished)), NOW)
                .is_empty()
        );
    }

    #[test]
    fn structure_checks_list_in_the_editor_only() {
        let shape = Shape {
            longest_paragraph_words: 310,
            longest_paragraph_start: "The leader then".into(),
            heading_jump: Some(Jump {
                heading: "Terms".into(),
                from_level: 2,
                to_level: 4,
            }),
            ..Shape::default()
        };
        let data = with_doc(draft(shape));
        let long = LongParagraph.detect(&data, NOW);
        let jump = HeadingJump.detect(&data, NOW);
        assert_eq!(long[0].surfaces, vec!["editor".to_owned()]);
        assert_eq!(jump[0].headline, "“Raft” jumps from h2 to h4");
    }

    #[test]
    fn every_sentence_uses_only_numbers_and_names_its_facts_contain() {
        let mut data = graph(
            &["hub", "a", "b", "c", "d", "e", "x"],
            &[("a", "hub"), ("b", "hub"), ("c", "hub")],
        );
        data.links.overlaps = vec![Overlap {
            first: node("p"),
            second: node("q"),
            similarity: 0.93,
        }];
        data.links.dead_links = vec![DeadLinks {
            page: node("raft"),
            urls: vec!["https://gone.dev/a".into()],
        }];
        data.links.stale_versions = vec![StaleVersions {
            page: node("t"),
            pins: vec!["tokio 0.2 → 1.38".into()],
        }];
        let shape = Shape {
            sections: 6,
            thin_sections: 1,
            longest_paragraph_words: 310,
            longest_paragraph_start: "The leader then".into(),
            heading_jump: Some(Jump {
                heading: "Terms".into(),
                from_level: 2,
                to_level: 4,
            }),
        };
        data.documents = vec![draft(shape)];
        for detector in detectors() {
            for finding in detector.detect(&data, NOW) {
                for text in [&finding.headline, &finding.body] {
                    assert!(
                        agent_insights::verify(text, &finding.facts),
                        "{}: {text}",
                        detector.id()
                    );
                }
            }
        }
    }
}
