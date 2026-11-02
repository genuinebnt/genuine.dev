import { variant, type CoverVariant } from "./types";

const web = variant("sys", "Web applications");
const design = variant("sys", "Design patterns");
const idiom = variant("sys", "Idiomatic patterns and optimisations");
const tips = variant("sys", "Tips and tricks");

export const WEB_CATALOGUE: CoverVariant[] = [
  web("web-request", "Request lifecycle", "a request hopping tier by tier to the database and the response coming back", ["request lifecycle", "http request", "request response", "round trip", "reverse proxy", "middleware", "latency", "dns lookup", "tcp handshake"]),
  web("web-ssr-csr", "SSR vs CSR", "a server-rendered page arriving whole beside a client-rendered shell filling in block by block", ["ssr", "csr", "server-side rendering", "client-side rendering", "hydration", "next.js", "single page app", "spa", "first paint", "islands"]),
  web("web-websocket", "WebSocket vs polling", "one open socket streaming messages both ways beside polling that asks and mostly hears nothing", ["websocket", "websockets", "socket.io", "long polling", "server-sent events", "sse", "real-time", "realtime", "bidirectional", "push notification"]),
  web("web-oauth", "OAuth flow", "an app, an authorization server and an API passing a code, then a token, then data", ["oauth", "oauth2", "openid", "oidc", "authorization code", "access token", "refresh token", "pkce", "single sign-on", "sso", "login with google"]),
  web("web-jwt", "JWT verification", "token segments checked in turn: a valid token accepted, a tampered payload rejected", ["jwt", "json web token", "bearer token", "stateless auth", "claims", "hs256", "rs256", "jwk", "token signature"]),
  web("web-session-cookie", "Session cookie", "a request carrying its cookie so the server finds the session in its store", ["cookie", "cookies", "session id", "set-cookie", "httponly", "samesite", "server-side session", "login state", "remember me"]),
  web("web-cache-headers", "Cache headers", "a miss filling the CDN, then the next request answered from it while its TTL ages", ["cache-control", "etag", "max-age", "stale-while-revalidate", "cdn", "cache hit", "cache miss", "ttl", "304 not modified", "conditional request", "cache invalidation", "http caching"]),
  web("web-http-versions", "HTTP/1.1 vs HTTP/2", "requests queued one after another on one connection beside streams multiplexed in parallel", ["http/2", "http/3", "quic", "multiplexing", "head-of-line blocking", "keep-alive", "http/1.1", "http streams", "server push"]),
  web("web-load-balancer", "Load balancer", "requests dealt round-robin from a balancer to a pool of servers", ["load balancer", "load balancing", "round robin", "nginx", "haproxy", "health check", "sticky session", "upstream", "traffic distribution"]),
  web("web-graphql", "Ask for exactly", "a query selecting a few fields so only those come back", ["graphql", "over-fetching", "under-fetching", "resolver", "api schema", "n+1", "api design", "query language", "rest api"]),
  web("web-cors", "CORS preflight", "a cross-origin request refused at the gate until the preflight is allowed", ["cors", "preflight", "same-origin policy", "access-control-allow-origin", "cross-origin", "options request", "origin header"]),
  web("web-rate-limit", "Rate limiter", "requests spending a bucket of tokens until the limiter drops the rest", ["rate limit", "rate limiting", "token bucket", "leaky bucket", "throttling", "429", "quota", "api limits", "backpressure"]),

  design("pat-observer", "Observer", "a subject broadcasting a change to every subscriber", ["observer pattern", "publish subscribe", "pub/sub", "event emitter", "listener", "subscribe", "notify", "reactive", "signals", "event bus"]),
  design("pat-strategy", "Strategy", "a context plugging in one interchangeable algorithm after another", ["strategy pattern", "interchangeable", "swap algorithm", "polymorphism", "dependency injection", "trait object", "dyn trait", "behavioural pattern"]),
  design("pat-factory", "Factory", "one factory producing different kinds of object onto a belt", ["factory pattern", "abstract factory", "factory method", "constructor", "instantiate", "creational pattern", "object creation"]),
  design("pat-decorator", "Decorator and middleware", "a request wrapped through layers inward and back out again", ["decorator pattern", "decorator", "wrapper", "middleware", "onion", "layers", "higher-order function", "aspect-oriented", "tower layer"]),
  design("pat-adapter", "Adapter", "round plugs converted by an adapter into the shape the target accepts", ["adapter pattern", "adapter", "interface mismatch", "legacy", "anti-corruption layer", "facade", "translate between", "port and adapter", "hexagonal"]),
  design("pat-state-machine", "State machine", "a token moving between states along their transitions", ["state machine", "fsm", "finite state machine", "state pattern", "state transition", "statechart", "xstate", "typestate", "enum states"]),
  design("pat-chain", "Chain of responsibility", "a request passed handler to handler until one takes it", ["chain of responsibility", "handler chain", "middleware chain", "interceptor", "filter chain", "pipeline of handlers"]),
  design("pat-builder", "Builder", "an object assembled piece by piece through steps until complete", ["builder pattern", "builder", "fluent interface", "step by step construction", "typestate builder", "with_", "construct object", "method chaining"]),

  idiom("idi-memoize", "Memoization", "a call computed once, stored, then answered straight from the cache", ["memoization", "memoize", "cache results", "pure function", "lru cache", "idempotent", "recompute", "lookup table"]),
  idiom("idi-lazy", "Lazy evaluation", "an eager row computed all at once beside a lazy row computed only on demand", ["lazy evaluation", "lazy loading", "lazy iterator", "laziness", "deferred", "on demand", "thunk", "generator", "streaming iterator", "once_cell", "lazy_static"]),
  idiom("idi-batching", "Batching", "many small items buffered, then flushed as one", ["batching", "batch", "bulk insert", "buffer", "flush", "coalesce", "chunking", "write buffer", "group commit", "n+1 queries"]),
  idiom("idi-debounce", "Debounce", "a burst of events collapsing into one action after quiet", ["debounce", "throttle", "input events", "search as you type", "trailing edge", "coalescing events", "event storm"]),
  idiom("idi-pool", "Pooling", "borrowers taking and returning a few shared, reused resources", ["connection pool", "object pool", "thread pool", "pooling", "reuse connections", "borrow", "acquire", "release", "pgbouncer", "resource pool"]),
  idiom("idi-zero-copy", "Zero-copy", "data copied byte by byte beside a reference that points at the original", ["zero-copy", "zero copy", "memcpy", "avoid copies", "mmap", "sendfile", "borrowed slice", "bytes::bytes", "avoid allocation", "clone"]),
  idiom("idi-cow", "Copy on write", "two readers sharing one value until a write makes a private copy", ["copy on write", "cow", "structural sharing", "persistent data structure", "immutable", "cow<", "fork", "clone on write"]),
  idiom("idi-arena", "Arena allocation", "allocations bumped along a region and released all at once", ["arena", "bump allocator", "bump allocation", "region-based memory", "allocator", "bumpalo", "free all at once", "allocation pattern"]),
  idiom("idi-simd", "SIMD", "a scalar lane processing one element per step beside a vector lane processing several", ["simd", "vectorization", "vectorisation", "avx", "sse", "auto-vectorize", "data parallel", "loop unrolling", "intrinsics"]),

  tips("tip-pyramid", "Testing pyramid", "many fast unit tests at the base, fewer integration tests, a few slow end-to-end tests on top", ["testing pyramid", "test pyramid", "unit test", "integration test", "e2e", "end-to-end test", "test strategy", "flaky test", "test coverage"]),
  tips("tip-git-branch", "Branch and merge", "commits lighting along main while a feature branch forks off and merges back", ["git branch", "git merge", "feature branch", "pull request", "trunk-based development", "git flow", "branching strategy", "merge commit", "version control"]),
  tips("tip-git-internals", "Git objects", "a commit pointing at a tree that points at blobs, each named by its hash", ["git internals", "git objects", "blob", "tree object", "content addressable", "sha-1", ".git directory", "plumbing", "packfile", "reflog", "refs"]),
  tips("tip-rebase", "Rebase", "feature commits replayed onto the new tip of main", ["rebase", "git rebase", "interactive rebase", "squash", "fixup", "linear history", "replay commits", "fast-forward"]),
  tips("tip-tdd", "Red, green, refactor", "failing tests turning green one by one, then messy code lining up", ["tdd", "test driven development", "test-driven", "red green refactor", "refactoring", "refactor", "code smell", "clean code", "test first", "regression test"]),
  tips("tip-bisect", "Bisecting a regression", "a search window halving over commits until the culprit is found", ["git bisect", "bisect", "binary search", "regression", "find the commit", "culprit", "bisecting"]),
  tips("tip-feature-flag", "Feature flag rollout", "a flag sending a slice of traffic to the new path while the rest stays on the old", ["feature flag", "feature toggle", "canary release", "gradual rollout", "a/b test", "dark launch", "progressive delivery", "kill switch"]),
  tips("tip-focus", "Focus timer", "a work ring filling while interruptions drift in and fade", ["pomodoro", "time boxing", "timeboxing", "deep work", "productivity", "flow state", "interruptions", "focus", "dev productivity"]),
];
