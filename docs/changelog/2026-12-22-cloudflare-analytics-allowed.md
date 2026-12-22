## Cloudflare's visitor counts keep working under the enforced policy

- Cloudflare adds its Web Analytics script to live pages on the way out. The enforced Content-Security-Policy would have blocked it, so its one folder is allowed (`lib/contentPolicy.ts`). It only shows on the live site, never in development or CI.
