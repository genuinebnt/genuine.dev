//! The paper indexes: arXiv (preprints, a feed) and OpenAlex (works with a DOI, JSON).

use crate::app::ports::{ReferenceSource, SourceUnavailable};
use crate::domain::Suggested;
use crate::infra::reference_lookup::{arxiv_works, encode_query, openalex_results};

use super::RegistryClient;

const PER_INDEX: usize = 6;

pub struct Arxiv {
    client: RegistryClient,
}

impl Arxiv {
    pub fn new(client: RegistryClient) -> Self {
        Self { client }
    }
}

impl ReferenceSource for Arxiv {
    fn name(&self) -> &'static str {
        "arXiv"
    }

    async fn search(&self, phrase: &str) -> Result<Vec<Suggested>, SourceUnavailable> {
        let url = format!(
            "https://export.arxiv.org/api/query?search_query=all:{}&max_results={PER_INDEX}",
            encode_query(phrase)
        );
        match self.client.get_text(&url).await {
            Ok(feed) => Ok(feed.map(|feed| arxiv_works(&feed)).unwrap_or_default()),
            Err(()) => Err(SourceUnavailable),
        }
    }
}

pub struct OpenAlex {
    client: RegistryClient,
}

impl OpenAlex {
    pub fn new(client: RegistryClient) -> Self {
        Self { client }
    }
}

impl ReferenceSource for OpenAlex {
    fn name(&self) -> &'static str {
        "OpenAlex"
    }

    async fn search(&self, phrase: &str) -> Result<Vec<Suggested>, SourceUnavailable> {
        let url = format!(
            "https://api.openalex.org/works?search={}&per-page={PER_INDEX}&select=display_name,doi,publication_year,authorships",
            encode_query(phrase)
        );
        Ok(self
            .client
            .get_json(&url)
            .await?
            .map(|json| openalex_results(&json))
            .unwrap_or_default())
    }
}
