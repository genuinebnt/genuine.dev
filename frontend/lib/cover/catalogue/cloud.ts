import { variant, type CoverVariant } from "./types";

const cloud = variant("dist", "Cloud");
const devops = variant("sys", "DevOps");
const microservices = variant("dist", "Microservices");

export const CLOUD_CATALOGUE: CoverVariant[] = [
  cloud("cloud-vpc", "VPC subnets", "a private network with public and private subnets behind a gateway", ["vpc", "subnet", "internet gateway", "nat gateway", "security group", "private network", "cidr"]),
  cloud("cloud-iam", "IAM policy", "requests crossing a policy gate; allowed ones pass, denied ones stop", ["iam", "policy", "least privilege", "role", "permission", "access control", "authorization", "service account"]),
  cloud("cloud-queue", "Message queue", "producers filling a queue that consumers drain", ["sqs", "queue", "pub/sub", "producer", "consumer", "dead letter", "visibility timeout", "message broker"]),
  cloud("cloud-serverless", "Serverless functions", "events spinning up short-lived function instances", ["serverless", "lambda", "cloud functions", "cloud run", "cold start", "faas", "scale to zero", "event-driven"]),
  cloud("cloud-object-store", "Object storage", "objects uploaded into a bucket", ["s3", "gcs", "bucket", "object storage", "blob", "presigned url", "upload"]),
  cloud("cloud-load-balancer", "Load balancer", "requests spread across backends, one marked unhealthy", ["load balancer", "alb", "elb", "round robin", "health check", "backend", "reverse proxy", "target group"]),
  cloud("cloud-autoscale", "Autoscaling", "load rising and instances being added and removed", ["autoscaling", "auto scaling", "scale out", "scale in", "instance group", "horizontal scaling", "capacity", "target tracking"]),
  cloud("cloud-cdn", "CDN edge", "users served from nearby edge caches that fetch from one origin", ["cdn", "cloudfront", "edge", "cache hit", "origin", "latency", "point of presence", "cache miss"]),
  cloud("cloud-regions", "Regions and zones", "replication across regions with one failing over", ["region", "availability zone", "multi-region", "failover", "disaster recovery", "high availability", "replication"]),
  cloud("cloud-pubsub", "Pub/Sub fan-out", "one topic fanning each message out to many subscribers", ["sns", "pubsub", "topic", "fan-out", "subscriber", "publisher", "event bus", "eventbridge"]),
  cloud("cloud-storage-tiers", "Storage tiers", "objects sinking from hot to cold storage", ["glacier", "cold storage", "lifecycle", "storage class", "tiering", "archive", "retention"]),

  devops("devops-pipeline", "CI/CD pipeline", "a commit travelling through build, test and deploy stages", ["ci/cd", "pipeline", "continuous integration", "continuous delivery", "github actions", "jenkins", "build", "deploy"]),
  devops("devops-container", "Containers", "containers sharing image layers on one host", ["container", "docker", "image layer", "dockerfile", "oci", "runtime", "namespace", "cgroup"]),
  devops("devops-scheduler", "Kubernetes scheduling", "pods queued and placed into free node slots", ["kubernetes", "k8s", "pod", "scheduler", "node", "kubelet", "bin packing", "taint", "affinity"]),
  devops("devops-blue-green", "Blue/green deploy", "traffic switching between two identical environments", ["blue/green", "blue-green", "zero downtime", "cutover", "switch traffic", "rollback"]),
  devops("devops-canary", "Canary release", "a small share of traffic sent to a new version while it ramps up", ["canary", "progressive delivery", "gradual rollout", "traffic split", "argo rollouts", "feature flag"]),
  devops("devops-observability", "Observability", "metrics, logs and trace spans side by side", ["observability", "metrics", "logs", "tracing", "opentelemetry", "prometheus", "grafana", "span", "monitoring"]),
  devops("devops-iac", "Infrastructure as code", "code being planned into resources that appear", ["infrastructure as code", "iac", "terraform", "pulumi", "cloudformation", "plan", "apply", "declarative"]),
  devops("devops-gitops", "GitOps reconcile", "a controller pulling the cluster back to the state in git", ["gitops", "argocd", "flux", "reconcile", "drift", "desired state", "controller"]),
  devops("devops-rolling", "Rolling update", "pods replaced one after another while traffic keeps flowing", ["rolling update", "rolling deploy", "max surge", "max unavailable", "readiness", "deployment"]),
  devops("devops-branches", "Git branching", "feature branches forking from and merging back into main", ["git", "branch", "merge", "pull request", "trunk-based", "rebase", "release branch"]),
  devops("devops-chaos", "Chaos engineering", "random instances killed while the fleet keeps serving", ["chaos", "chaos monkey", "fault injection", "resilience", "game day", "failure testing", "self-healing"]),

  microservices("micro-mesh", "Service mesh", "sidecar proxies carrying service traffic under a control plane", ["service mesh", "sidecar", "istio", "envoy", "linkerd", "mtls", "control plane", "data plane"]),
  microservices("micro-circuit-breaker", "Circuit breaker", "a breaker cycling closed, open and half-open", ["circuit breaker", "half-open", "fail fast", "resilience4j", "fallback", "cascading failure", "hystrix"]),
  microservices("micro-saga", "Saga", "steps completing, one failing, and compensations undoing the earlier ones", ["saga", "compensating transaction", "distributed transaction", "orchestration", "choreography", "rollback"]),
  microservices("micro-event-sourcing", "Event sourcing", "an append-only event log replayed into current state", ["event sourcing", "event store", "append-only", "replay", "projection", "snapshot", "audit log"]),
  microservices("micro-api-gateway", "API gateway", "clients entering one gateway that authenticates and routes to services", ["api gateway", "gateway", "routing", "rate limit", "authentication", "bff", "ingress"]),
  microservices("micro-backpressure", "Backpressure", "a fast producer slowed by a full buffer and demand signals", ["backpressure", "back pressure", "bounded buffer", "flow control", "reactive streams", "load shedding", "demand"]),
  microservices("micro-service-discovery", "Service discovery", "instances registering and clients looking them up", ["service discovery", "registry", "consul", "eureka", "dns", "health check", "heartbeat", "endpoint"]),
  microservices("micro-bulkhead", "Bulkhead", "separate pools so one overloaded pool cannot sink the rest", ["bulkhead", "isolation", "thread pool", "resource pool", "blast radius", "noisy neighbour"]),
  microservices("micro-retry-backoff", "Retry with backoff", "attempts spaced by exponentially growing, jittered delays", ["retry", "exponential backoff", "jitter", "idempotent", "idempotency", "timeout", "thundering herd"]),
  microservices("micro-cqrs", "CQRS", "commands writing one model and events feeding a separate read model", ["cqrs", "command query", "read model", "write model", "materialized view", "eventual consistency"]),
  microservices("micro-token-bucket", "Token bucket", "requests spending tokens that refill at a steady rate", ["token bucket", "leaky bucket", "rate limiting", "throttle", "quota", "burst"]),
  microservices("micro-strangler", "Strangler fig", "traffic and features migrating from a monolith to new services", ["strangler", "monolith", "migration", "legacy", "decompose", "modular monolith", "facade"]),
];
