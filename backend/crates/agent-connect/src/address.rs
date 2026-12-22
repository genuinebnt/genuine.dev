//! Looks a server's name up and lets the client connect only to addresses the host allows. The client connects to exactly
//! what this returns, so a name cannot answer with a public address for the check and a private one for the call.

use std::net::{IpAddr, SocketAddr};

use reqwest::dns::{Addrs, Name, Resolve, Resolving};

/// The address `url` names outright, when its host is not a name.
pub(crate) fn literal(url: &str) -> Option<IpAddr> {
    let url = reqwest::Url::parse(url).ok()?;
    url.host_str()?.trim_matches(['[', ']']).parse().ok()
}

/// A resolver that refuses a name when any address behind it is one the host does not allow.
pub(crate) struct Vetted(pub(crate) fn(IpAddr) -> bool);

impl Resolve for Vetted {
    fn resolve(&self, name: Name) -> Resolving {
        let allowed = self.0;
        Box::pin(async move {
            // The port is filled in by the client.
            let found: Vec<SocketAddr> =
                tokio::net::lookup_host((name.as_str(), 0)).await?.collect();
            if found.iter().any(|address| !allowed(address.ip())) {
                return Err("the name points at a private network".into());
            }
            Ok(Box::new(found.into_iter()) as Addrs)
        })
    }
}
