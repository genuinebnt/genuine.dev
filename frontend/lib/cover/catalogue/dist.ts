import { variant, type CoverVariant } from "./types";

const consensus = variant("dist", "Consensus and replication");
const data = variant("dist", "Partitioning and data");
const time = variant("dist", "Time and failure");

export const DIST_CATALOGUE: CoverVariant[] = [
  consensus("dist-raft", "Heartbeat", "a leader pulsing to followers", ["raft", "paxos", "leader", "election", "heartbeat", "term", "follower", "log replication"]),
  consensus("dist-quorum", "Quorum", "votes lighting up to a majority", ["quorum", "majority", "vote", "two-phase", "2pc", "commit", "byzantine", "bft"]),
  consensus("dist-replica", "Replication", "a primary copied to replicas", ["replica", "replication", "primary", "failover", "lag", "backup", "mirror"]),
  consensus("dist-orbit", "Ring passing", "nodes around a ring passing a message", ["token ring", "chord", "peer", "ring", "broadcast"]),
  data("dist-shard", "Sharding", "keys falling into partitions", ["shard", "partition key", "consistent hash", "hash ring", "vnode", "rebalanc", "dynamo"]),
  data("dist-gossip", "Gossip", "news spreading across a random graph", ["gossip", "epidemic", "membership", "swim", "anti-entropy", "crdt"]),
  data("dist-mesh", "Mesh", "a pulsing network of points", ["network", "topology", "mesh", "cluster", "service mesh", "peer-to-peer", "p2p"]),
  time("dist-partition", "Network split", "two clusters divided by a gap", ["partition", "split brain", "cap", "pacelc", "network failure", "availability", "jepsen"]),
  time("dist-clocks", "Event timelines", "lanes of events linked by messages", ["lamport", "vector clock", "causal", "happens-before", "ordering", "clock skew", "hlc"]),
];
