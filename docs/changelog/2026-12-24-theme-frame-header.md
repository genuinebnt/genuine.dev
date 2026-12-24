## The theme preview's pages allow the frame in both headers

- The address had `theme-frame` without a value, which the header rule in `next.config.mjs` does not match, so `X-Frame-Options` still said DENY. Browsers go by `frame-ancestors`, which was right, so the preview worked; now the older header agrees.
