//! A web API a contract declared.

use agent_domain::{ConnectorDecl, Request, Response, Verb};
use reqwest::Method;

use crate::{Common, body_value, describe_sent, read_capped, under};

pub(crate) struct Http {
    common: Common,
    allow_paths: Vec<String>,
}

impl Http {
    pub(crate) fn new(common: Common, decl: &ConnectorDecl) -> Self {
        Self {
            common,
            allow_paths: decl.allow_paths.clone(),
        }
    }

    pub(crate) async fn send(
        &self,
        client: &reqwest::Client,
        request: Request,
    ) -> Result<Response, String> {
        self.common.admit(&request)?;
        let name = &self.common.name;
        // The contract was checked at load; the same is checked again here, so this client is safe to use without it.
        if request
            .path
            .split('/')
            .skip(1)
            .any(|segment| segment.is_empty() || segment == "." || segment == "..")
            || !request.path.starts_with('/')
            || request.path.contains(['?', '#', '\\'])
        {
            return Err(format!(
                "`{}` is not a path connector `{name}` accepts",
                request.path
            ));
        }
        if !self
            .allow_paths
            .iter()
            .any(|prefix| under(prefix, &request.path))
        {
            return Err(format!(
                "`{}` is not under a path connector `{name}` allows",
                request.path
            ));
        }
        let mut url = reqwest::Url::parse(&format!("{}{}", self.common.base, request.path))
            .map_err(|_| format!("connector `{name}` has an address that cannot be used"))?;
        if !request.query.is_empty() {
            url.query_pairs_mut().extend_pairs(&request.query);
        }
        let _slot = self.common.gate.enter(self.common.timeout).await?;
        let method = match request.verb {
            Verb::Read => Method::GET,
            Verb::Write => Method::POST,
        };
        let mut call = client
            .request(method, url)
            .timeout(self.common.timeout)
            .header(reqwest::header::ACCEPT, "application/json");
        if let Some((header, value)) = self.common.credential(Some(&request.path))? {
            call = call.header(header, value);
        }
        if let Some(once) = &request.once {
            call = call.header("idempotency-key", once);
        }
        if let Some(body) = &request.body {
            call = call.json(body);
        }
        let response = call
            .send()
            .await
            .map_err(|e| describe_sent(&e, request.once.as_deref()))?;
        let status = response.status().as_u16();
        let bytes = read_capped(response, self.common.max_bytes).await?;
        Ok(Response {
            status,
            body: body_value(&bytes),
        })
    }
}
