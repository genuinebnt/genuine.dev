//! Asking other people's servers whether a link still answers, without being tricked into
//! asking our own network instead.
//!
//! The URLs come from published pages, which the owner (and imports, and reviewers' quoted
//! text) can influence, so every request is treated as hostile input: the address a host name
//! resolves to is checked *before* connecting and the connection is pinned to that exact
//! address, and redirects are followed by hand so each hop gets the same check.

use std::collections::HashMap;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tokio::sync::Semaphore;
use tokio::time::Instant;
use url::{Host, Url};

const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_REDIRECTS: usize = 5;
/// Requests in flight across the whole app, however many callers ask at once.
const MAX_PARALLEL: usize = 5;
/// Gap between two requests to the same host, so a page full of links to one site is polite.
const SAME_HOST_DELAY: Duration = Duration::from_secs(1);
const ROBOTS_TTL: Duration = Duration::from_secs(60 * 60);
const ROBOTS_MAX_BYTES: usize = 128 * 1024;
const USER_AGENT_TOKEN: &str = "genuine-dev-linkcheck";

/// The most of a page's body read for its title: the head of any real page is well inside this.
const PAGE_MAX_BYTES: usize = 256 * 1024;

/// The most of a page read as a source: long enough for an article, short enough that a huge response costs nothing.
const READ_MAX_BYTES: usize = 1024 * 1024;

/// The start of a page fetched by [`LinkChecker::fetch_page`].
#[derive(Debug, Clone)]
pub struct FetchedPage {
    pub status: u16,
    /// Where the redirects ended; the address worth keeping.
    pub final_url: Url,
    /// The first [`PAGE_MAX_BYTES`] of the body when it is the kind asked for (HTML for a page), empty otherwise.
    pub body: String,
}

/// What asking about one link came to.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LinkOutcome {
    /// The server answered, with this HTTP status.
    Reached(u16),
    /// No answer within the time limit.
    TimedOut,
    /// Not fetched: the address is not a public one, or the URL is not plain http(s).
    Refused,
    /// Not fetched: the site's robots.txt asks automated checks to stay away.
    Skipped,
    /// The connection failed (DNS, TLS, reset); the text says how.
    Unreachable(String),
}

impl LinkOutcome {
    /// The word stored in `link_checks.outcome`.
    pub fn label(&self) -> &'static str {
        match self {
            LinkOutcome::Reached(_) => "reached",
            LinkOutcome::TimedOut => "timeout",
            LinkOutcome::Refused => "refused",
            LinkOutcome::Skipped => "skipped",
            LinkOutcome::Unreachable(_) => "unreachable",
        }
    }

    pub fn status(&self) -> Option<u16> {
        match self {
            LinkOutcome::Reached(status) => Some(*status),
            _ => None,
        }
    }

    pub fn detail(&self) -> Option<&str> {
        match self {
            LinkOutcome::Unreachable(reason) => Some(reason),
            _ => None,
        }
    }
}

/// How a stored check reads to a person: the states the editor and the health card show.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum LinkState {
    Fine,
    /// A 404 or 410: the page is gone.
    Broken,
    Timeout,
    Refused,
    Skipped,
    Unreachable,
    /// Answered with something unclear (5xx, 429): often the other site's bad hour.
    Unknown,
    /// Not checked yet.
    Pending,
}

impl LinkState {
    /// Reads a stored row. Rows written before `outcome` existed have only a status.
    pub fn from_stored(status: Option<i32>, outcome: Option<&str>) -> Self {
        match outcome {
            Some("timeout") => LinkState::Timeout,
            Some("refused") => LinkState::Refused,
            Some("skipped") => LinkState::Skipped,
            Some("unreachable") => LinkState::Unreachable,
            _ => match status.and_then(|s| u16::try_from(s).ok()) {
                Some(code) => match crate::domain::LinkHealth::from_status(Some(code)) {
                    crate::domain::LinkHealth::Fine => LinkState::Fine,
                    crate::domain::LinkHealth::Broken => LinkState::Broken,
                    crate::domain::LinkHealth::Unknown => LinkState::Unknown,
                },
                None if outcome.is_some() => LinkState::Unknown,
                None => LinkState::Unreachable,
            },
        }
    }
}

/// Checks links politely and safely. One shared instance, so the per-host delay, the
/// parallelism cap and the robots.txt cache hold across the nightly run and on-demand asks.
pub struct LinkChecker {
    permits: Semaphore,
    host_clock: Mutex<HashMap<String, Instant>>,
    robots: Mutex<HashMap<String, (Instant, RobotsRules)>>,
    site_url: String,
}

impl LinkChecker {
    pub fn new(site_url: String) -> Self {
        Self {
            permits: Semaphore::new(MAX_PARALLEL),
            host_clock: Mutex::new(HashMap::new()),
            robots: Mutex::new(HashMap::new()),
            site_url,
        }
    }

    /// Asks the link's server, HEAD first and GET when HEAD is refused.
    pub async fn check(&self, raw_url: &str) -> LinkOutcome {
        let Ok(mut url) = Url::parse(raw_url) else {
            return LinkOutcome::Refused;
        };
        let Ok(_permit) = self.permits.acquire().await else {
            return LinkOutcome::Unreachable("link checker shut down".into());
        };
        for _ in 0..=MAX_REDIRECTS {
            let target = match self.admit(&url).await {
                Ok(target) => target,
                Err(outcome) => return outcome,
            };
            match self.request(&target).await {
                Ok(Response::Final(status)) => return LinkOutcome::Reached(status),
                Ok(Response::Redirect(location)) => match url.join(&location) {
                    Ok(next) => url = next,
                    Err(_) => return LinkOutcome::Reached(502),
                },
                Err(outcome) => return outcome,
            }
        }
        LinkOutcome::Unreachable("too many redirects".into())
    }

    /// Reads the start of a page (GET, redirects followed by hand) for what a person would
    /// copy from it: its title and author. Every hop is vetted like a link check, and the body
    /// is cut at [`PAGE_MAX_BYTES`], so a huge or endless response costs nothing.
    pub async fn fetch_page(&self, raw_url: &str) -> Result<FetchedPage, LinkOutcome> {
        self.fetch(raw_url, |kind| kind.contains("html"), PAGE_MAX_BYTES)
            .await
    }

    /// Like [`Self::fetch_page`] for an API that answers with JSON (the Wayback availability
    /// check): the same vetting of every hop, the same cap, but only a JSON body is read.
    pub async fn fetch_json(&self, raw_url: &str) -> Result<FetchedPage, LinkOutcome> {
        self.fetch(raw_url, |kind| kind.contains("json"), PAGE_MAX_BYTES)
            .await
    }

    /// Reads a page to be quoted from (HTML or plain text, up to [`READ_MAX_BYTES`]), with every safeguard of
    /// [`LinkChecker::fetch_page`]: public addresses only, pinned connections, robots.txt, a polite pace per host.
    pub async fn fetch_readable(&self, raw_url: &str) -> Result<FetchedPage, LinkOutcome> {
        self.fetch(
            raw_url,
            |kind| kind.contains("html") || kind.starts_with("text/plain"),
            READ_MAX_BYTES,
        )
        .await
    }

    /// Reads the body only when the response's content type satisfies `wanted_kind`.
    async fn fetch(
        &self,
        raw_url: &str,
        wanted_kind: fn(&str) -> bool,
        max_bytes: usize,
    ) -> Result<FetchedPage, LinkOutcome> {
        let mut url = Url::parse(raw_url).map_err(|_| LinkOutcome::Refused)?;
        let _permit = self
            .permits
            .acquire()
            .await
            .map_err(|_| LinkOutcome::Unreachable("link checker shut down".into()))?;
        for _ in 0..=MAX_REDIRECTS {
            let target = self.admit(&url).await?;
            let response = self
                .pinned_client(&target)?
                .get(target.url.clone())
                .send()
                .await
                .map_err(classify_failure)?;
            let status = response.status();
            let next = status
                .is_redirection()
                .then(|| {
                    response
                        .headers()
                        .get(reqwest::header::LOCATION)
                        .and_then(|value| value.to_str().ok())
                        .and_then(|location| url.join(location).ok())
                })
                .flatten();
            if let Some(next) = next {
                url = next;
                continue;
            }
            let readable = response
                .headers()
                .get(reqwest::header::CONTENT_TYPE)
                .and_then(|value| value.to_str().ok())
                .is_some_and(wanted_kind);
            let body = if readable {
                read_capped(response, max_bytes).await
            } else {
                String::new()
            };
            return Ok(FetchedPage {
                status: status.as_u16(),
                final_url: target.url,
                body,
            });
        }
        Err(LinkOutcome::Unreachable("too many redirects".into()))
    }

    /// Vets the address, then waits for robots.txt and this host's turn: the checks every
    /// request here passes before it leaves.
    async fn admit(&self, url: &Url) -> Result<Target, LinkOutcome> {
        let target = self.vet(url).await?;
        if !self.robots_allow(&target).await {
            return Err(LinkOutcome::Skipped);
        }
        self.wait_turn(&target.host).await;
        Ok(target)
    }

    /// Resolves the host and refuses anything that is not entirely public addresses.
    async fn vet(&self, url: &Url) -> Result<Target, LinkOutcome> {
        if !matches!(url.scheme(), "http" | "https") || !url.username().is_empty() {
            return Err(LinkOutcome::Refused);
        }
        let port = url.port_or_known_default().ok_or(LinkOutcome::Refused)?;
        let (host, addrs) = match url.host().ok_or(LinkOutcome::Refused)? {
            Host::Ipv4(ip) => (ip.to_string(), vec![SocketAddr::new(IpAddr::V4(ip), port)]),
            Host::Ipv6(ip) => (ip.to_string(), vec![SocketAddr::new(IpAddr::V6(ip), port)]),
            Host::Domain(name) => {
                let resolved = tokio::net::lookup_host((name, port))
                    .await
                    .map_err(|err| LinkOutcome::Unreachable(err.to_string()))?
                    .collect::<Vec<_>>();
                if resolved.is_empty() {
                    return Err(LinkOutcome::Unreachable("no address for host".into()));
                }
                (name.to_owned(), resolved)
            }
        };
        if addrs.iter().any(|addr| !is_public_address(addr.ip())) {
            return Err(LinkOutcome::Refused);
        }
        Ok(Target {
            url: url.clone(),
            host,
            addrs,
        })
    }

    /// Sleeps until this host's turn: requests to one host leave at least a second apart.
    async fn wait_turn(&self, host: &str) {
        let turn = {
            let mut clock = lock(&self.host_clock);
            let now = Instant::now();
            let turn = clock
                .get(host)
                .map_or(now, |last| (*last + SAME_HOST_DELAY).max(now));
            clock.insert(host.to_owned(), turn);
            turn
        };
        tokio::time::sleep_until(turn).await;
    }

    async fn request(&self, target: &Target) -> Result<Response, LinkOutcome> {
        let head = self.send(target, reqwest::Method::HEAD).await?;
        match head {
            Response::Final(403 | 405 | 501) => self.send(target, reqwest::Method::GET).await,
            other => Ok(other),
        }
    }

    /// One request pinned to the vetted addresses, never following redirects itself.
    async fn send(
        &self,
        target: &Target,
        method: reqwest::Method,
    ) -> Result<Response, LinkOutcome> {
        let response = self
            .pinned_client(target)?
            .request(method, target.url.clone())
            .send()
            .await
            .map_err(classify_failure)?;
        let status = response.status();
        if status.is_redirection()
            && let Some(location) = response
                .headers()
                .get(reqwest::header::LOCATION)
                .and_then(|value| value.to_str().ok())
        {
            return Ok(Response::Redirect(location.to_owned()));
        }
        Ok(Response::Final(status.as_u16()))
    }

    fn pinned_client(&self, target: &Target) -> Result<reqwest::Client, LinkOutcome> {
        reqwest::Client::builder()
            .timeout(REQUEST_TIMEOUT)
            .redirect(reqwest::redirect::Policy::none())
            .user_agent(format!(
                "{USER_AGENT_TOKEN} (+{}; owner's own link check)",
                self.site_url
            ))
            .resolve_to_addrs(&target.host, &target.addrs)
            .build()
            .map_err(|err| LinkOutcome::Unreachable(err.to_string()))
    }

    /// Whether robots.txt on the link's host lets a checker ask about this path. A missing,
    /// slow or unreadable robots.txt allows it, as the standard says.
    async fn robots_allow(&self, target: &Target) -> bool {
        let key = format!(
            "{}://{}:{}",
            target.url.scheme(),
            target.host,
            target.url.port_or_known_default().unwrap_or(0)
        );
        let cached = lock(&self.robots)
            .get(&key)
            .filter(|(fetched, _)| fetched.elapsed() < ROBOTS_TTL)
            .map(|(_, rules)| rules.clone());
        let rules = match cached {
            Some(rules) => rules,
            None => {
                let rules = self.fetch_robots(target).await;
                lock(&self.robots).insert(key, (Instant::now(), rules.clone()));
                rules
            }
        };
        rules.allows(target.url.path())
    }

    async fn fetch_robots(&self, target: &Target) -> RobotsRules {
        let Ok(mut robots_url) = target.url.join("/robots.txt") else {
            return RobotsRules::default();
        };
        robots_url.set_query(None);
        let robots_target = Target {
            url: robots_url.clone(),
            host: target.host.clone(),
            addrs: target.addrs.clone(),
        };
        self.wait_turn(&target.host).await;
        let Ok(client) = self.pinned_client(&robots_target) else {
            return RobotsRules::default();
        };
        let Ok(response) = client.get(robots_url).send().await else {
            return RobotsRules::default();
        };
        if !response.status().is_success() {
            return RobotsRules::default();
        }
        RobotsRules::parse(&read_capped(response, ROBOTS_MAX_BYTES).await)
    }
}

/// Reads a response body up to `max` bytes, then stops, so the rest is never downloaded.
pub(crate) async fn read_capped(mut response: reqwest::Response, max: usize) -> String {
    let mut bytes = Vec::new();
    while let Ok(Some(chunk)) = response.chunk().await {
        bytes.extend_from_slice(&chunk);
        if bytes.len() >= max {
            bytes.truncate(max);
            break;
        }
    }
    String::from_utf8_lossy(&bytes).into_owned()
}

struct Target {
    url: Url,
    host: String,
    addrs: Vec<SocketAddr>,
}

enum Response {
    Final(u16),
    Redirect(String),
}

fn classify_failure(err: reqwest::Error) -> LinkOutcome {
    if err.is_timeout() {
        LinkOutcome::TimedOut
    } else {
        // Without the URL: it is already stored beside the row and may carry a query string.
        LinkOutcome::Unreachable(err.without_url().to_string())
    }
}

fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Whether an address is one a stranger's web server could legitimately live on.
pub fn is_public_address(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_public_v4(v4),
        IpAddr::V6(v6) => match v6.to_ipv4_mapped() {
            Some(mapped) => is_public_v4(mapped),
            None => is_public_v6(v6),
        },
    }
}

fn is_public_v4(ip: Ipv4Addr) -> bool {
    let [a, b, c, _] = ip.octets();
    !(ip.is_private()
        || ip.is_loopback()
        || ip.is_link_local()
        || ip.is_unspecified()
        || ip.is_broadcast()
        || ip.is_multicast()
        || ip.is_documentation()
        || a == 0
        // Carrier-grade NAT, 100.64.0.0/10.
        || (a == 100 && (64..128).contains(&b))
        // IETF protocol assignments, 192.0.0.0/24, and benchmarking, 198.18.0.0/15.
        || (a == 192 && b == 0 && c == 0)
        || (a == 198 && (18..20).contains(&b))
        // Reserved for future use, 240.0.0.0/4.
        || a >= 240)
}

fn is_public_v6(ip: Ipv6Addr) -> bool {
    let [first, second, ..] = ip.segments();
    !(ip.is_loopback()
        || ip.is_unspecified()
        || ip.is_multicast()
        // Unique local fc00::/7 and link-local fe80::/10.
        || (first & 0xfe00) == 0xfc00
        || (first & 0xffc0) == 0xfe80
        // Documentation 2001:db8::/32.
        || (first == 0x2001 && second == 0x0db8)
        // Addresses that carry an IPv4 one a gateway would deliver to: NAT64 64:ff9b::/32 and 6to4 2002::/16.
        || (first == 0x0064 && second == 0xff9b)
        || first == 0x2002)
}

/// The slice of a robots.txt that applies to this checker: allow and disallow path prefixes.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct RobotsRules {
    rules: Vec<(bool, String)>,
}

impl RobotsRules {
    /// Reads the group that names this checker, or else the `*` group.
    pub fn parse(text: &str) -> Self {
        let mut specific: Vec<(bool, String)> = Vec::new();
        let mut general: Vec<(bool, String)> = Vec::new();
        let mut group_agents: Vec<String> = Vec::new();
        let mut reading_agents = false;
        for line in text.lines() {
            let line = line.split('#').next().unwrap_or("").trim();
            let Some((field, value)) = line.split_once(':') else {
                continue;
            };
            let (field, value) = (field.trim().to_ascii_lowercase(), value.trim());
            match field.as_str() {
                "user-agent" => {
                    if !reading_agents {
                        group_agents.clear();
                    }
                    group_agents.push(value.to_ascii_lowercase());
                    reading_agents = true;
                }
                "allow" | "disallow" => {
                    reading_agents = false;
                    let allow = field == "allow";
                    for agent in &group_agents {
                        if agent == "*" {
                            general.push((allow, value.to_owned()));
                        } else if USER_AGENT_TOKEN.contains(agent.as_str()) {
                            specific.push((allow, value.to_owned()));
                        }
                    }
                }
                _ => reading_agents = false,
            }
        }
        Self {
            rules: if specific.is_empty() {
                general
            } else {
                specific
            },
        }
    }

    /// The longest matching rule wins; allow wins a tie; no matching rule allows.
    pub fn allows(&self, path: &str) -> bool {
        let mut verdict: Option<(usize, bool)> = None;
        for (allow, prefix) in &self.rules {
            // An empty Disallow means "nothing is disallowed".
            if prefix.is_empty() || !path.starts_with(prefix.as_str()) {
                continue;
            }
            let candidate = (prefix.len(), *allow);
            verdict = match verdict {
                Some(best) if best.0 > candidate.0 || (best.0 == candidate.0 && best.1) => {
                    Some(best)
                }
                _ => Some(candidate),
            };
        }
        verdict.is_none_or(|(_, allow)| allow)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ip(text: &str) -> IpAddr {
        text.parse().unwrap()
    }

    #[test]
    fn refuses_loopback_private_and_link_local_addresses() {
        for text in [
            "127.0.0.1",
            "10.0.0.5",
            "172.16.3.4",
            "192.168.1.1",
            "169.254.169.254",
            "100.64.0.1",
            "0.0.0.0",
            "::1",
            "fd00::1",
            "fe80::1",
        ] {
            assert!(!is_public_address(ip(text)), "{text} should be refused");
        }
    }

    #[test]
    fn refuses_a_private_address_hidden_in_an_ipv4_mapped_ipv6() {
        assert!(!is_public_address(ip("::ffff:127.0.0.1")));
        assert!(!is_public_address(ip("::ffff:10.1.2.3")));
        assert!(!is_public_address(ip("64:ff9b::7f00:1")));
        assert!(!is_public_address(ip("2002:7f00:1::")));
    }

    #[test]
    fn allows_ordinary_public_addresses() {
        assert!(is_public_address(ip("93.184.216.34")));
        assert!(is_public_address(ip("2606:4700:4700::1111")));
    }

    #[tokio::test]
    async fn a_link_to_loopback_is_refused_without_connecting() {
        let checker = LinkChecker::new("https://example.test".into());
        assert_eq!(
            checker.check("http://127.0.0.1:9/admin").await,
            LinkOutcome::Refused
        );
        assert_eq!(checker.check("http://[::1]/").await, LinkOutcome::Refused);
    }

    #[tokio::test]
    async fn a_name_that_resolves_to_loopback_is_refused() {
        let checker = LinkChecker::new("https://example.test".into());
        assert_eq!(
            checker.check("http://localhost:9/").await,
            LinkOutcome::Refused
        );
    }

    #[tokio::test]
    async fn non_http_schemes_and_embedded_credentials_are_refused() {
        let checker = LinkChecker::new("https://example.test".into());
        assert_eq!(
            checker.check("file:///etc/passwd").await,
            LinkOutcome::Refused
        );
        assert_eq!(
            checker.check("https://user:pass@example.com/").await,
            LinkOutcome::Refused
        );
    }

    #[test]
    fn robots_disallow_blocks_a_path_prefix_but_not_others() {
        let rules = RobotsRules::parse("User-agent: *\nDisallow: /private\n");
        assert!(!rules.allows("/private/notes"));
        assert!(rules.allows("/public"));
    }

    #[test]
    fn robots_longest_rule_wins_and_allow_wins_ties() {
        let rules = RobotsRules::parse("User-agent: *\nDisallow: /a\nAllow: /a/open\n");
        assert!(rules.allows("/a/open/page"));
        assert!(!rules.allows("/a/closed"));
    }

    #[test]
    fn robots_group_naming_this_checker_overrides_the_star_group() {
        let text = "User-agent: *\nDisallow: /\n\nUser-agent: genuine-dev-linkcheck\nDisallow:\n";
        assert!(RobotsRules::parse(text).allows("/anything"));
    }

    #[test]
    fn robots_empty_disallow_and_missing_file_allow_everything() {
        assert!(RobotsRules::parse("User-agent: *\nDisallow:\n").allows("/x"));
        assert!(RobotsRules::default().allows("/x"));
    }

    #[test]
    fn stored_timeout_and_gone_page_read_as_different_states() {
        assert_eq!(
            LinkState::from_stored(None, Some("timeout")),
            LinkState::Timeout
        );
        assert_eq!(
            LinkState::from_stored(Some(404), Some("reached")),
            LinkState::Broken
        );
        assert_eq!(LinkState::from_stored(Some(503), None), LinkState::Unknown);
        assert_eq!(LinkState::from_stored(None, None), LinkState::Unreachable);
    }
}
