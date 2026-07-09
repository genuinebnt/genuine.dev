"use client";

import { useState } from "react";
import { notFound } from "next/navigation";
import { usePhaseAccordion } from "../../../hooks/usePhaseAccordion";
import { isProjectHidden } from "../../../lib/features";
import {
  PortfolioHero,
  PortfolioPageShell,
  PortfolioRainbow,
  PortfolioSection,
} from "../../../components/portfolio/PortfolioLayout";
import {
  PortfolioCommTable,
  PortfolioConceptGrid,
  PortfolioConceptTabs,
  PortfolioCoverageGrid,
  PortfolioPhases,
  PortfolioServiceGrid,
  PortfolioSignals,
  PortfolioStackGrid,
} from "../../../components/portfolio/PortfolioBlocks";

// ── Architecture SVG ─────────────────────────────────────────────────────────
function ArchSvg() {
  return (
    <svg width="100%" viewBox="0 0 960 648" role="img" style={{ display: "block" }}>
      <title>NotiQ microservices architecture</title>
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M2 1L8 5L2 9" style={{fill:"none"}} stroke="context-stroke" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
      </defs>
      <rect x="400" y="16" width="160" height="34" rx="6" style={{fill:"var(--surface2)",stroke:"var(--border2)"}} strokeWidth="0.5" />
      <text x="480" y="33" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="12" style={{fill:"var(--blue)"}}>Client</text>
      <line x1="480" y1="50" x2="480" y2="78" style={{stroke:"var(--faint)"}} strokeWidth="1" markerEnd="url(#arr)" />
      <text x="494" y="68" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>HTTPS</text>
      <text x="480" y="92" textAnchor="middle" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}} letterSpacing="0.1em">PUBLIC</text>
      <rect x="20" y="100" width="920" height="64" rx="8" style={{fill:"none",stroke:"color-mix(in srgb, var(--blue) 32%, transparent)"}} strokeWidth="1" strokeDasharray="4 3" />
      <rect x="36" y="112" width="148" height="40" rx="6" style={{fill:"var(--surface)",stroke:"var(--border2)"}} strokeWidth="0.5" />
      <text x="110" y="123" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="11" style={{fill:"var(--muted)"}}>Route 53 · ALB</text>
      <text x="110" y="141" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>ACM TLS</text>
      <line x1="184" y1="132" x2="208" y2="132" style={{stroke:"var(--faint)"}} strokeWidth="1" markerEnd="url(#arr)" />
      <rect x="210" y="108" width="710" height="48" rx="6" style={{fill:"color-mix(in srgb, var(--blue) 7%, transparent)",stroke:"color-mix(in srgb, var(--blue) 30%, transparent)"}} strokeWidth="1" />
      <text x="565" y="123" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="13" fontWeight="500" style={{fill:"var(--blue)"}}>gateway-svc</text>
      <text x="565" y="141" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--muted)"}}>auth · rate limit · circuit breaker · tenant routing</text>
      <line x1="480" y1="164" x2="480" y2="188" style={{stroke:"var(--faint)"}} strokeWidth="1" markerEnd="url(#arr)" />
      <text x="494" y="180" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>gRPC</text>
      <text x="480" y="202" textAnchor="middle" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}} letterSpacing="0.1em">WRITE PATH</text>
      <rect x="20" y="210" width="920" height="56" rx="8" style={{fill:"none",stroke:"color-mix(in srgb, var(--green) 32%, transparent)"}} strokeWidth="1" strokeDasharray="4 3" />
      <rect x="36" y="220" width="220" height="36" rx="6" style={{fill:"color-mix(in srgb, var(--teal) 7%, transparent)",stroke:"color-mix(in srgb, var(--teal) 22%, transparent)"}} strokeWidth="1" />
      <text x="146" y="229" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="12" fontWeight="500" style={{fill:"var(--teal)"}}>enqueue-svc</text>
      <text x="146" y="247" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--muted)"}}>outbox · cuckoo filter · idempotency</text>
      <line x1="256" y1="238" x2="280" y2="238" style={{stroke:"var(--faint)"}} strokeWidth="1" markerEnd="url(#arr)" />
      <rect x="282" y="220" width="638" height="36" rx="6" style={{fill:"var(--surface)",stroke:"var(--border2)"}} strokeWidth="0.5" />
      <text x="601" y="229" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="12" style={{fill:"var(--text)"}}>Postgres</text>
      <text x="601" y="247" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--muted)"}}>jobs · outbox · job_events · delivery_log · dead_letter</text>
      <line x1="480" y1="266" x2="480" y2="292" style={{stroke:"var(--faint)"}} strokeWidth="1" markerEnd="url(#arr)" />
      <text x="494" y="283" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>LISTEN/NOTIFY · SKIP LOCKED</text>
      <text x="480" y="307" textAnchor="middle" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}} letterSpacing="0.1em">WORKER TIER</text>
      <rect x="20" y="314" width="920" height="90" rx="8" style={{fill:"none",stroke:"color-mix(in srgb, var(--green) 32%, transparent)"}} strokeWidth="1" strokeDasharray="4 3" />
      <rect x="36" y="326" width="252" height="40" rx="6" style={{fill:"color-mix(in srgb, var(--green) 7%, transparent)",stroke:"color-mix(in srgb, var(--green) 25%, transparent)"}} strokeWidth="1" />
      <text x="162" y="337" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="12" fontWeight="500" style={{fill:"var(--green)"}}>worker-svc [N]</text>
      <text x="162" y="355" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--muted)"}}>consistent hash · gossip · lock-free MPSC</text>
      <text x="162" y="382" textAnchor="middle" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>↔ UDP gossip between instances</text>
      <line x1="288" y1="346" x2="312" y2="346" style={{stroke:"var(--faint)"}} strokeWidth="1" markerEnd="url(#arr)" />
      <text x="300" y="338" textAnchor="middle" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>gRPC</text>
      <rect x="314" y="326" width="194" height="40" rx="6" style={{fill:"color-mix(in srgb, var(--purple) 7%, transparent)",stroke:"color-mix(in srgb, var(--purple) 25%, transparent)"}} strokeWidth="1" />
      <text x="411" y="337" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="11" fontWeight="500" style={{fill:"var(--purple)"}}>delivery-email</text>
      <text x="411" y="355" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--muted)"}}>SES · retry · bulkhead</text>
      <rect x="521" y="326" width="194" height="40" rx="6" style={{fill:"color-mix(in srgb, var(--purple) 7%, transparent)",stroke:"color-mix(in srgb, var(--purple) 25%, transparent)"}} strokeWidth="1" />
      <text x="618" y="337" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="11" fontWeight="500" style={{fill:"var(--purple)"}}>delivery-sms</text>
      <text x="618" y="355" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--muted)"}}>Twilio · retry · bulkhead</text>
      <rect x="728" y="326" width="192" height="40" rx="6" style={{fill:"color-mix(in srgb, var(--purple) 7%, transparent)",stroke:"color-mix(in srgb, var(--purple) 25%, transparent)"}} strokeWidth="1" />
      <text x="824" y="337" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="11" fontWeight="500" style={{fill:"var(--purple)"}}>delivery-webhook</text>
      <text x="824" y="355" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--muted)"}}>HMAC · retry · bulkhead</text>
      <line x1="480" y1="404" x2="480" y2="418" style={{stroke:"var(--faint)"}} strokeWidth="1" markerEnd="url(#arr)" />
      <text x="494" y="415" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>gRPC</text>
      <rect x="20" y="438" width="470" height="46" rx="8" style={{fill:"color-mix(in srgb, var(--warn) 7%, transparent)",stroke:"color-mix(in srgb, var(--warn) 25%, transparent)"}} strokeWidth="1" />
      <text x="255" y="452" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="12" fontWeight="500" style={{fill:"var(--warn)"}}>scheduler-svc</text>
      <text x="255" y="470" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--muted)"}}>min-heap · cron · delayed jobs · saga orchestration</text>
      <rect x="500" y="438" width="440" height="46" rx="8" style={{fill:"color-mix(in srgb, var(--pink) 7%, transparent)",stroke:"color-mix(in srgb, var(--pink) 25%, transparent)"}} strokeWidth="1" />
      <text x="720" y="452" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="12" fontWeight="500" style={{fill:"var(--pink)"}}>admin-svc</text>
      <text x="720" y="470" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--muted)"}}>CQRS read model · tenant ops · dead-letter</text>
      <text x="480" y="498" textAnchor="middle" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}} letterSpacing="0.1em">CROSS-CUTTING</text>
      <rect x="20" y="506" width="920" height="122" rx="8" style={{fill:"var(--surface)",stroke:"var(--border)"}} strokeWidth="0.5" />
      {[
        { x: 36, label: "Redis", sub1: "rate limit", sub2: "idempotency · registry" },
        { x: 214, label: "S3", sub1: "payloads · audit log", sub2: "pg_dump backups" },
        { x: 392, label: "OpenTelemetry", sub1: "traces · metrics", sub2: "→ CloudWatch" },
        { x: 570, label: "Secrets Manager", sub1: "creds · API keys", sub2: "tokens" },
        { x: 748, label: "KMS", sub1: "RDS + S3", sub2: "at-rest enc." },
      ].map((b) => (
        <g key={b.x}>
          <rect x={b.x} y="520" width="168" height="94" rx="6" style={{fill:"var(--surface2)",stroke:"var(--border2)"}} strokeWidth="0.5" />
          <text x={b.x + 84} y="549" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="11" style={{fill:"var(--text)"}}>{b.label}</text>
          <text x={b.x + 84} y="567" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--muted)"}}>{b.sub1}</text>
          <text x={b.x + 84} y="585" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--muted)"}}>{b.sub2}</text>
        </g>
      ))}
    </svg>
  );
}

// ── ERD SVG ───────────────────────────────────────────────────────────────────
function ErdSvg() {
  return (
    <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: "24px", overflowX: "auto" }}>
      <svg width="100%" viewBox="0 0 940 640" style={{ display: "block", minWidth: "700px" }}>
        {/* tenants */}
        <g>
          <rect x="20" y="20" width="200" height="178" rx="6" style={{fill:"var(--surface2)",stroke:"color-mix(in srgb, var(--teal) 35%, transparent)"}} strokeWidth="1.5" />
          <rect x="20" y="20" width="200" height="30" rx="6" style={{fill:"color-mix(in srgb, var(--teal) 12%, transparent)",stroke:"color-mix(in srgb, var(--teal) 35%, transparent)"}} strokeWidth="1.5" />
          <rect x="20" y="43" width="200" height="7" rx="0" style={{fill:"color-mix(in srgb, var(--teal) 12%, transparent)",stroke:"none"}} />
          <text x="120" y="40" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="12" fontWeight="500" style={{fill:"var(--teal)"}}>tenants</text>
          <line x1="20" y1="50" x2="220" y2="50" style={{stroke:"color-mix(in srgb, var(--teal) 20%, transparent)"}} strokeWidth="0.5" />
          {[["id","uuid PK","var(--warn)"],["name","text","var(--faint)"],["api_key_hash","text","var(--faint)"],["rate_limit_rps","int","var(--faint)"],["schema","text","var(--faint)"],["created_at","timestamptz","var(--faint)"]].map(([k,v,c],i)=>(
            <g key={k}><text x="36" y={68+i*20} fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:"var(--muted)"}}>{k}</text><text x="184" y={68+i*20} textAnchor="end" fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:c}}>{v}</text></g>
          ))}
          <line x1="20" y1="178" x2="220" y2="178" style={{stroke:"var(--border)"}} strokeWidth="0.5" />
          <text x="36" y="193" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>enqueue schema</text>
        </g>
        {/* jobs */}
        <g>
          <rect x="260" y="20" width="220" height="258" rx="6" style={{fill:"var(--surface2)",stroke:"color-mix(in srgb, var(--teal) 35%, transparent)"}} strokeWidth="1.5" />
          <rect x="260" y="20" width="220" height="30" rx="6" style={{fill:"color-mix(in srgb, var(--teal) 12%, transparent)",stroke:"color-mix(in srgb, var(--teal) 35%, transparent)"}} strokeWidth="1.5" />
          <text x="370" y="40" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="12" fontWeight="500" style={{fill:"var(--teal)"}}>jobs</text>
          <line x1="260" y1="50" x2="480" y2="50" style={{stroke:"color-mix(in srgb, var(--teal) 20%, transparent)"}} strokeWidth="0.5" />
          {[["id","uuid PK","var(--warn)"],["tenant_id","uuid FK","var(--blue)"],["status","text","var(--faint)"],["priority","smallint","var(--faint)"],["payload","jsonb","var(--faint)"],["payload_s3_key","text?","var(--faint)"],["idempotency_key","text","var(--faint)"],["attempts","int","var(--faint)"],["run_at","timestamptz","var(--faint)"],["created_at","timestamptz","var(--faint)"]].map(([k,v,c],i)=>(
            <g key={k}><text x="276" y={68+i*20} fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:"var(--muted)"}}>{k}</text><text x="464" y={68+i*20} textAnchor="end" fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:c}}>{v}</text></g>
          ))}
          <line x1="260" y1="258" x2="480" y2="258" style={{stroke:"var(--border)"}} strokeWidth="0.5" />
          <text x="276" y="272" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>enqueue schema</text>
        </g>
        {/* job_events */}
        <g>
          <rect x="540" y="20" width="200" height="198" rx="6" style={{fill:"var(--surface2)",stroke:"color-mix(in srgb, var(--blue) 35%, transparent)"}} strokeWidth="1.5" />
          <rect x="540" y="20" width="200" height="30" rx="6" style={{fill:"color-mix(in srgb, var(--blue) 10%, transparent)",stroke:"color-mix(in srgb, var(--blue) 35%, transparent)"}} strokeWidth="1.5" />
          <text x="640" y="40" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="12" fontWeight="500" style={{fill:"var(--blue)"}}>job_events</text>
          <line x1="540" y1="50" x2="740" y2="50" style={{stroke:"color-mix(in srgb, var(--blue) 20%, transparent)"}} strokeWidth="0.5" />
          {[["id","bigserial PK","var(--warn)"],["job_id","uuid FK","var(--blue)"],["event","text","var(--faint)"],["worker_id","text","var(--faint)"],["detail","jsonb","var(--faint)"],["created_at","timestamptz","var(--faint)"]].map(([k,v,c],i)=>(
            <g key={k}><text x="556" y={68+i*20} fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:"var(--muted)"}}>{k}</text><text x="724" y={68+i*20} textAnchor="end" fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:c}}>{v}</text></g>
          ))}
          <line x1="540" y1="178" x2="740" y2="178" style={{stroke:"var(--border)"}} strokeWidth="0.5" />
          <text x="556" y="193" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>enqueue schema</text>
        </g>
        {/* outbox */}
        <g>
          <rect x="760" y="20" width="160" height="158" rx="6" style={{fill:"var(--surface2)",stroke:"color-mix(in srgb, var(--blue) 35%, transparent)"}} strokeWidth="1.5" />
          <rect x="760" y="20" width="160" height="30" rx="6" style={{fill:"color-mix(in srgb, var(--blue) 10%, transparent)",stroke:"color-mix(in srgb, var(--blue) 35%, transparent)"}} strokeWidth="1.5" />
          <text x="840" y="40" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="12" fontWeight="500" style={{fill:"var(--blue)"}}>outbox</text>
          <line x1="760" y1="50" x2="920" y2="50" style={{stroke:"color-mix(in srgb, var(--blue) 20%, transparent)"}} strokeWidth="0.5" />
          {[["id","uuid PK","var(--warn)"],["job_id","uuid FK","var(--blue)"],["payload","text","var(--faint)"],["processed","bool","var(--faint)"],["created_at","timestamptz","var(--faint)"]].map(([k,v,c],i)=>(
            <g key={k}><text x="776" y={68+i*20} fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:"var(--muted)"}}>{k}</text><text x="904" y={68+i*20} textAnchor="end" fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:c}}>{v}</text></g>
          ))}
          <line x1="760" y1="158" x2="920" y2="158" style={{stroke:"var(--border)"}} strokeWidth="0.5" />
          <text x="776" y="173" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>enqueue schema</text>
        </g>
        {/* notifications */}
        <g>
          <rect x="20" y="360" width="220" height="218" rx="6" style={{fill:"var(--surface2)",stroke:"color-mix(in srgb, var(--purple) 35%, transparent)"}} strokeWidth="1.5" />
          <rect x="20" y="360" width="220" height="30" rx="6" style={{fill:"color-mix(in srgb, var(--purple) 10%, transparent)",stroke:"color-mix(in srgb, var(--purple) 35%, transparent)"}} strokeWidth="1.5" />
          <text x="130" y="380" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="12" fontWeight="500" style={{fill:"var(--purple)"}}>notifications</text>
          <line x1="20" y1="390" x2="240" y2="390" style={{stroke:"color-mix(in srgb, var(--purple) 20%, transparent)"}} strokeWidth="0.5" />
          {[["id","uuid PK","var(--warn)"],["tenant_id","uuid FK","var(--blue)"],["recipient_id","text","var(--faint)"],["seq","bigint","var(--faint)"],["channels","text[]","var(--faint)"],["template","text","var(--faint)"],["vars","jsonb","var(--faint)"],["created_at","timestamptz","var(--faint)"]].map(([k,v,c],i)=>(
            <g key={k}><text x="36" y={408+i*20} fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:"var(--muted)"}}>{k}</text><text x="224" y={408+i*20} textAnchor="end" fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:c}}>{v}</text></g>
          ))}
          <line x1="20" y1="558" x2="240" y2="558" style={{stroke:"var(--border)"}} strokeWidth="0.5" />
          <text x="36" y="573" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>worker schema</text>
        </g>
        {/* delivery_log */}
        <g>
          <rect x="300" y="360" width="220" height="218" rx="6" style={{fill:"var(--surface2)",stroke:"color-mix(in srgb, var(--purple) 35%, transparent)"}} strokeWidth="1.5" />
          <rect x="300" y="360" width="220" height="30" rx="6" style={{fill:"color-mix(in srgb, var(--purple) 10%, transparent)",stroke:"color-mix(in srgb, var(--purple) 35%, transparent)"}} strokeWidth="1.5" />
          <text x="410" y="380" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="12" fontWeight="500" style={{fill:"var(--purple)"}}>delivery_log</text>
          <line x1="300" y1="390" x2="520" y2="390" style={{stroke:"color-mix(in srgb, var(--purple) 20%, transparent)"}} strokeWidth="0.5" />
          {[["id","bigserial PK","var(--warn)"],["notification_id","uuid FK","var(--blue)"],["channel","text","var(--faint)"],["status","text","var(--faint)"],["attempt","int","var(--faint)"],["latency_ms","int","var(--faint)"],["error","text?","var(--faint)"],["created_at","timestamptz","var(--faint)"]].map(([k,v,c],i)=>(
            <g key={k}><text x="316" y={408+i*20} fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:"var(--muted)"}}>{k}</text><text x="504" y={408+i*20} textAnchor="end" fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:c}}>{v}</text></g>
          ))}
          <line x1="300" y1="558" x2="520" y2="558" style={{stroke:"var(--border)"}} strokeWidth="0.5" />
          <text x="316" y="573" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>admin schema</text>
        </g>
        {/* dead_letter */}
        <g>
          <rect x="580" y="360" width="200" height="198" rx="6" style={{fill:"var(--surface2)",stroke:"color-mix(in srgb, var(--faint) 80%, transparent)"}} strokeWidth="1.5" />
          <rect x="580" y="360" width="200" height="30" rx="6" style={{fill:"color-mix(in srgb, var(--faint) 30%, transparent)",stroke:"color-mix(in srgb, var(--faint) 80%, transparent)"}} strokeWidth="1.5" />
          <text x="680" y="380" textAnchor="middle" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="12" fontWeight="500" style={{fill:"var(--muted)"}}>dead_letter</text>
          <line x1="580" y1="390" x2="780" y2="390" style={{stroke:"color-mix(in srgb, var(--faint) 50%, transparent)"}} strokeWidth="0.5" />
          {[["id","uuid PK","var(--warn)"],["original_job_id","uuid","var(--faint)"],["tenant_id","uuid FK","var(--blue)"],["last_error","text","var(--faint)"],["payload","jsonb","var(--faint)"],["failed_at","timestamptz","var(--faint)"]].map(([k,v,c],i)=>(
            <g key={k}><text x="596" y={408+i*20} fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:"var(--muted)"}}>{k}</text><text x="764" y={408+i*20} textAnchor="end" fontFamily="IBM Plex Mono,monospace" fontSize="10" style={{fill:c}}>{v}</text></g>
          ))}
          <line x1="580" y1="518" x2="780" y2="518" style={{stroke:"var(--border)"}} strokeWidth="0.5" />
          <text x="596" y="533" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>admin schema</text>
        </g>
        {/* relationships */}
        <line x1="220" y1="88" x2="260" y2="88" style={{stroke:"var(--faint)"}} strokeWidth="1" strokeDasharray="4 3" />
        <line x1="120" y1="198" x2="120" y2="340" style={{stroke:"var(--faint)"}} strokeWidth="1" strokeDasharray="4 3" />
        <line x1="120" y1="340" x2="130" y2="340" style={{stroke:"var(--faint)"}} strokeWidth="1" strokeDasharray="4 3" />
        <line x1="130" y1="340" x2="130" y2="360" style={{stroke:"var(--faint)"}} strokeWidth="1" strokeDasharray="4 3" />
        <line x1="480" y1="88" x2="540" y2="88" style={{stroke:"var(--faint)"}} strokeWidth="1" strokeDasharray="4 3" />
        <line x1="480" y1="128" x2="520" y2="128" style={{stroke:"var(--faint)"}} strokeWidth="1" strokeDasharray="4 3" />
        <line x1="520" y1="128" x2="520" y2="70" style={{stroke:"var(--faint)"}} strokeWidth="1" strokeDasharray="4 3" />
        <line x1="520" y1="70" x2="760" y2="70" style={{stroke:"var(--faint)"}} strokeWidth="1" strokeDasharray="4 3" />
        <line x1="240" y1="428" x2="300" y2="428" style={{stroke:"var(--faint)"}} strokeWidth="1" strokeDasharray="4 3" />
        <text x="240" y="84" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>1:N</text>
        <text x="490" y="84" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>1:N</text>
        <text x="244" y="428" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>1:N</text>
        {/* legend */}
        <rect x="20" y="608" width="8" height="8" rx="2" style={{fill:"color-mix(in srgb, var(--teal) 50%, transparent)"}} />
        <text x="32" y="616" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>enqueue schema</text>
        <rect x="150" y="608" width="8" height="8" rx="2" style={{fill:"color-mix(in srgb, var(--blue) 50%, transparent)"}} />
        <text x="162" y="616" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>worker / event schema</text>
        <rect x="320" y="608" width="8" height="8" rx="2" style={{fill:"color-mix(in srgb, var(--purple) 50%, transparent)"}} />
        <text x="332" y="616" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>admin schema</text>
        <text x="600" y="616" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--warn)"}}>PK</text>
        <text x="624" y="616" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>·</text>
        <text x="632" y="616" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--blue)"}}>FK</text>
        <text x="652" y="616" dominantBaseline="central" fontFamily="IBM Plex Mono,monospace" fontSize="9" style={{fill:"var(--faint)"}}>· --- relation</text>
      </svg>
    </div>
  );
}

// ── Data ─────────────────────────────────────────────────────────────────────
const SERVICES = [
  { cls: "gateway", name: "gateway-svc", owns: "owns: auth, routing, tenant resolution", tags: ["API Gateway pattern", "circuit breaker", "token bucket", "mTLS"], desc: "Single public entry point. JWT validation, per-tenant rate limiting via atomic Lua scripts in Redis, and downstream routing via gRPC. Circuit breaker implemented as a custom Tower::Layer — trips on error rate threshold, half-opens to probe recovery." },
  { cls: "queue", name: "enqueue-svc", owns: "owns: job ingestion, outbox, idempotency", tags: ["outbox pattern", "cuckoo filter", "SKIP LOCKED", "event sourcing"], desc: "Writes job + outbox row in a single transaction — no dual-write risk. A cuckoo filter pre-screens idempotency keys before the Redis round-trip, cutting ~80% of duplicate checks. Job state is an append-only event log, never an overwritten status column." },
  { cls: "worker", name: "worker-svc", owns: "owns: dequeue, shard routing, fan-out", tags: ["consistent hashing", "SWIM gossip", "lock-free MPSC", "backpressure"], desc: "N instances, each a gossip node. A BTreeMap vnode ring routes notifications to shards — join/leave migrates only adjacent keys (~1/N). Lock-free MPSC channels connect the gossip, dequeue, and fan-out tasks inside each instance. No mutex on the hot path." },
  { cls: "delivery", name: "delivery-email", owns: "owns: SES delivery, email retry state", tags: ["bulkhead", "SES rate awareness", "decorrelated jitter"], desc: "Calls SES v2 with send-rate awareness — tracks quota consumption and signals backpressure upstream before hitting the SES throttle. A SES outage cannot starve SMS or webhook workers." },
  { cls: "delivery", name: "delivery-sms", owns: "owns: Twilio delivery, SMS retry state", tags: ["bulkhead", "per-tenant rate limit", "decorrelated jitter"], desc: "Twilio HTTP client with per-tenant send-rate limiting enforced via Redis token bucket. Retry uses decorrelated jitter across both transient network errors and Twilio 429s." },
  { cls: "delivery", name: "delivery-webhook", owns: "owns: HTTP delivery, HMAC signing", tags: ["bulkhead", "HMAC-SHA256", "strict timeout"], desc: "Outbound POST with HMAC-SHA256 payload signing. Retries on 5xx and network errors; 4xx goes straight to dead-letter." },
  { cls: "scheduler", name: "scheduler-svc", owns: "owns: cron, delayed jobs, saga orchestration", tags: ["min-heap", "saga", "distributed lock"], desc: "BinaryHeap over next_run_at — O(1) peek, O(log N) insert. Postgres advisory lock ensures only one replica fires a given job across a scaled deployment." },
  { cls: "admin-s", name: "admin-svc", owns: "owns: tenant ops, read model, dead-letter", tags: ["CQRS", "RDS read replica", "event replay"], desc: "Separate read path — queries delivery_log and job_events projections from the RDS read replica. Write commands go through enqueue-svc; reads never touch the primary." },
];

const PHASES = [
  { num: "01", cls: "", title: "Postgres as the queue broker", sub: "SKIP LOCKED · LISTEN/NOTIFY · outbox · event sourcing", decisions: [
    { t: "Why Postgres, and where it breaks", p: "A Postgres-native queue keeps job state transactional with the rest of the application. No external broker, no dual-write race, no new failure domain to operate. The honest tradeoffs: Postgres becomes the throughput ceiling at very high write rates, WAL amplification increases under heavy job churn." },
    { t: "SKIP LOCKED for concurrent dequeue", p: "Multiple workers claim different jobs from the same table with zero serialization conflicts — no advisory locks, no SELECT FOR UPDATE blocking. Rows locked by another transaction are skipped entirely." },
    { t: "LISTEN/NOTIFY for low-latency wake", p: "Workers sleep on a Postgres channel and wake on INSERT rather than polling on a fixed interval. The outbox CDC task guarantees at-least-once delivery regardless of whether the notification was received." },
    { t: "Event log, not status column", p: "Job state is an append-only sequence: Enqueued → Claimed → Failed → Retried → Delivered. Current state is a projection over that log. Audit trail is free. Replay is exact." },
  ]},
  { num: "02", cls: "blue", title: "Distributed worker fleet", sub: "Consistent hashing · SWIM gossip · lock-free concurrency", decisions: [
    { t: "Consistent hashing for shard routing", p: "BTreeMap vnode ring over a 2³² token space. 150 virtual nodes per worker smooth load distribution. A node leaving migrates only the adjacent token range — ~1/N of total keys." },
    { t: "SWIM-lite for membership", p: "Direct ping → suspect on timeout → indirect ping via K random peers → dead on no ack. Epidemic broadcast piggybacks membership deltas on outgoing pings — O(log N) convergence without a central coordinator." },
    { t: "Lock-free MPSC between tasks", p: "crossbeam-channel connects the gossip task, dequeue task, and fan-out task inside each worker instance. No mutex on the hot path. AtomicU8 for node liveness state with Acquire/Release ordering." },
    { t: "Zero-copy payload fan-out", p: "Notification payloads are wrapped in bytes::Bytes. Fan-out to N delivery channels clones the Arc pointer, not the heap allocation. A criterion benchmark confirms zero extra heap allocations per channel." },
  ]},
  { num: "03", cls: "purple", title: "Reliability under failure", sub: "Bulkhead · circuit breaker · backpressure · chaos testing", decisions: [
    { t: "Three delivery services, not one", p: "Email, SMS, and webhook are separate ECS services with separate deployment pipelines and failure domains. A SES outage has zero effect on Twilio throughput." },
    { t: "End-to-end backpressure", p: "Each delivery service signals its capacity upstream when near saturation. worker-svc aggregates these signals and propagates upstream to enqueue-svc. Unbounded queues cause silent data loss." },
    { t: "Decorrelated jitter, not exponential", p: "Naive exponential backoff synchronizes retries across instances and causes thundering herd after mass failure. Decorrelated jitter keeps retry waves spread over time." },
    { t: "Chaos test suite", p: "A --chaos flag randomly kills workers mid-flight, delays acks, and injects network partitions. A test run audits the delivery_log and proves zero message loss." },
  ]},
  { num: "04", cls: "green", title: "Cloud infrastructure", sub: "ECS · RDS · Terraform · IAM · observability", decisions: [
    { t: "Everything in Terraform", p: "VPC with public/private subnet split, SGs as code, one ECS task definition per service, RDS multi-AZ + read replica, ElastiCache, Secrets Manager, KMS, Route 53, ACM. Nothing clicked in the console." },
    { t: "IRSA over static credentials", p: "Each ECS task assumes its own least-privilege IAM role. enqueue-svc can write to S3. delivery-email can call SES. No shared credentials, no static access keys." },
    { t: "Custom scaling metric", p: "ECS auto-scaling for worker-svc is driven by Postgres job queue depth — not CPU. CPU is the wrong signal; queue depth is what actually needs to scale against." },
    { t: "OpenTelemetry throughout", p: "Every service emits traces via tracing-opentelemetry. One trace ID spans gateway → enqueue → worker → delivery across gRPC boundaries via propagated context metadata." },
  ]},
  { num: "05", cls: "warn", title: "Service communication choices", sub: "gRPC · protobuf · per-service schema · UUID v7", decisions: [
    { t: "gRPC over REST for inter-service", p: "gRPC gives strongly-typed contracts via protobuf, generated client stubs, binary encoding (~3-10× smaller than JSON), and built-in streaming. Breaking changes caught at compile time." },
    { t: "Per-service Postgres schema", p: "Each service owns its tables under a named schema. No service queries another's tables directly — all cross-service reads go through gRPC." },
    { t: "UUID v7 for sortable IDs", p: "UUID v4 is random — index locality is poor. UUID v7 is time-ordered: new rows land at the end of the index, giving sequential write patterns and better insert throughput." },
    { t: "Tokio over async-std", p: "Tokio has the strongest ecosystem alignment: axum, tonic, sqlx, fred, and crossbeam all integrate directly. Ecosystem coherence matters more than runtime benchmarks at this scale." },
  ]},
];

type TabId = "micro" | "dist" | "sysdes" | "rust" | "perf" | "dsa";
const TABS: { id: TabId; label: string }[] = [
  { id: "micro", label: "Microservices" },
  { id: "dist", label: "Distributed systems" },
  { id: "sysdes", label: "System design" },
  { id: "rust", label: "Rust" },
  { id: "perf", label: "Performance" },
  { id: "dsa", label: "Algorithms" },
];

const CONCEPTS: Record<TabId, { domain: string; name: string; desc: string }[]> = {
  micro: [
    { domain: "micro", name: "Outbox pattern", desc: "enqueue-svc writes job + outbox row in one transaction. A CDC task reads the outbox and publishes to worker-svc. This decouples reliable message publishing from the write path without a distributed transaction." },
    { domain: "micro", name: "Saga — choreography vs orchestration", desc: "Delivery fan-out uses choreography: each step emits an event, compensation triggers on downstream failure. Multi-step flows use orchestration: an explicit state machine drives steps and runs compensation in reverse." },
    { domain: "micro", name: "Custom circuit breaker as Tower::Layer", desc: "Gateway-svc wraps downstream gRPC calls in a circuit breaker implemented as a Tower::Layer + Tower::Service. Closed → Open on error rate threshold, Open → Half-open after timeout, Half-open → Closed on probe success." },
    { domain: "micro", name: "CQRS — separate read and write models", desc: "Write commands flow through enqueue-svc to the Postgres primary. Read queries flow through admin-svc against the RDS read replica. Each model is optimized for its access pattern." },
    { domain: "micro", name: "Bulkhead isolation", desc: "Three delivery services — email, SMS, webhook — each with its own ECS task, deployment pipeline, connection pool, and retry budget. A SES quota breach is confined to its service." },
    { domain: "micro", name: "mTLS inter-service auth", desc: "All gRPC calls between services use mutual TLS. Certificates provisioned via ACM Private CA in Terraform. A compromised delivery service cannot impersonate gateway-svc or enqueue-svc." },
  ],
  dist: [
    { domain: "dist", name: "SWIM failure detection", desc: "Direct ping → timeout → indirect ping via K random peers → suspect → dead. Epidemic dissemination of membership deltas piggybacks on outgoing pings. Full cluster converges in O(log N) rounds." },
    { domain: "dist", name: "Consistent hashing with virtual nodes", desc: "BTreeMap over a 2³² token space. 150 virtual nodes per physical worker ensures even distribution. A node leaving migrates only adjacent keys — ~1/N of total keys." },
    { domain: "dist", name: "Partition-ordered delivery", desc: "Notifications carry a monotonically increasing sequence number scoped to (tenant_id, recipient_id). SKIP LOCKED on the sequence column ensures a recipient's notifications are always claimed in order." },
    { domain: "dist", name: "End-to-end backpressure", desc: "Delivery services signal saturation upstream via a backpressure flag in gRPC responses. worker-svc tracks this with an atomic queue depth counter and signals enqueue-svc to reject new jobs." },
    { domain: "dist", name: "Distributed lock via Postgres advisory", desc: "scheduler-svc acquires a Postgres advisory lock before firing a cron job. Only one instance fires regardless of replica count. Cheaper and more correct than Redlock for single-database deployments." },
    { domain: "dist", name: "Raft leader election", desc: "Scheduler leadership runs on real Raft election (openraft), kept side by side with the Postgres-advisory-lock version to contrast — closing the biggest consensus gap in a naive design." },
    { domain: "dist", name: "Fencing tokens", desc: "The elected leader carries a monotonically increasing token; downstream rejects stale tokens — preventing Kleppmann's paused-leader corruption where a stalled leader wakes after a new one is elected." },
    { domain: "dist", name: "CRDTs — OR-Set / PN-Counter", desc: "Coordination-free convergence carried over gossip: an OR-Set for membership and a PN-Counter for the per-tenant quota — closing the 'no coordination-free data types' gap." },
    { domain: "dist", name: "Hybrid Logical Clocks", desc: "job_events carry an HLC for causal ordering across services under bounded clock skew (CockroachDB's approach) — UUIDv7 time-ordering deepened into real causality." },
    { domain: "dist", name: "Hinted handoff + read repair", desc: "Replication-factor-2 that means something: a live node holds writes for a down replica and hands off on recovery; read repair fixes divergence — the Dynamo resilience patterns." },
    { domain: "dist", name: "Quorum reads/writes (R+W>N)", desc: "Tunable consistency on the replicated shards, with R+W>N chosen where read-your-writes matters." },
    { domain: "dist", name: "Jepsen-style linearizability check", desc: "A consistency checker over the chaos suite records the operation history and verifies it is linearizable — 'no loss' turned into a near-formal correctness proof." },
  ],
  sysdes: [
    { domain: "sysdes", name: "Push + pull hybrid delivery", desc: "LISTEN/NOTIFY wakes workers with microsecond latency when a job is inserted. SKIP LOCKED handles the actual claim. Push gives low latency; pull gives correctness under failure." },
    { domain: "sysdes", name: "Atomic rate limiting in Redis", desc: "Token bucket and sliding window rate limiters are implemented as Lua scripts executed atomically in Redis. Two separate INCR + EXPIRE commands would introduce a race." },
    { domain: "sysdes", name: "Write fan-out with independent retry", desc: "One notification produces N channel jobs — one per delivery service. Each channel has its own retry budget and backpressure signal. A webhook timing out doesn't affect email delivery state." },
    { domain: "sysdes", name: "Adaptive concurrency limits", desc: "Delivery concurrency is bounded by an AIMD limiter derived from measured latency (Little's Law / Netflix concurrency-limits) rather than a static pool size — the ceiling tracks a slow downstream automatically instead of being tuned by hand." },
    { domain: "sysdes", name: "Graceful degradation by design", desc: "Redis unavailability → rate limiter falls back to allow-all. SES outage → circuit trips, jobs accumulate in Postgres, delivery resumes on recovery. No single component failure causes data loss." },
    { domain: "sysdes", name: "Payload tiering to object storage", desc: "Notification payloads above a size threshold are written to S3 and referenced by key. Postgres stays fast for metadata queries; S3 handles bulk storage." },
  ],
  rust: [
    { domain: "rust", name: "Custom Tower middleware", desc: "Circuit breaker implemented as Tower::Layer + Tower::Service. Each state transition is modeled explicitly. Composable with other layers — auth, tracing, and circuit breaking chain without coupling." },
    { domain: "rust", name: "Compile-time SQL validation", desc: "sqlx::query! macros check every SQL query against the live database schema at compile time. Schema drift that would cause a runtime panic instead causes a compile error." },
    { domain: "rust", name: "Async stream composition with pin-project", desc: "The CDC outbox reader is implemented as a self-referential async stream using pin-project. tokio::select! multiplexes the gossip probe loop and the dequeue poll loop inside each worker task." },
    { domain: "rust", name: "Atomic memory ordering", desc: "AtomicU8 encodes node liveness. The gossip task writes with Release; the routing task reads with Acquire. SeqCst would be correct but imposes a global memory fence — unnecessary here." },
    { domain: "rust", name: "loom model checking", desc: "The Acquire/Release orderings on the AtomicU8 liveness state are proven correct by exhaustively model-checking thread interleavings with loom — verified, not assumed." },
    { domain: "rust", name: "Typestate job state machine", desc: "Enqueued → Claimed → Delivered is encoded in the type system with PhantomData markers, so an invalid transition won't compile — event sourcing enforced by the borrow checker." },
    { domain: "rust", name: "Sans-IO SWIM", desc: "Gossip is a pure state machine (input events → output actions) decoupled from UDP — the quinn/quiche pattern — making it deterministically testable with no network." },
    { domain: "rust", name: "unsafe SPSC ring buffer", desc: "The metrics hot path uses a hand-written lock-free queue (UnsafeCell + atomics) rather than crossbeam, verified with loom + miri — the real unsafe." },
    { domain: "rust", name: "zerocopy packet parsing", desc: "UDP gossip packets parse directly into #[repr(C)] structs with no allocation or copy — the right tool for a binary wire protocol." },
    { domain: "rust", name: "#[derive(Job)] proc-macro", desc: "A derive/attribute macro (syn + quote) generates the boilerplate for job and event types across the workspace." },
    { domain: "rust", name: "proptest invariants", desc: "'Only ~1/N keys move on join' is asserted as a property over thousands of generated cluster shapes, not a single hand-picked example." },
  ],
  perf: [
    { domain: "perf", name: "Lock-free MPSC on the hot path", desc: "crossbeam-channel replaces a Mutex<VecDeque> between the gossip, dequeue, and fan-out tasks. Benchmarked under 10k rps: the lock-free path shows lower p99 latency and no contention spikes." },
    { domain: "perf", name: "Zero-copy payload fan-out", desc: "Notification payloads are held as bytes::Bytes — a reference-counted heap slice. Fanning out to 3 delivery channels clones the Arc pointer three times. No heap allocation per channel." },
    { domain: "perf", name: "Power-of-two-choices load balancing", desc: "The worker→delivery gRPC client balances across a delivery service's replicas by choosing the less-loaded of two randomly sampled endpoints (P2C) — near-optimal balance with O(1) state and no herding, the algorithm behind Finagle and modern L7 balancers." },
    { domain: "perf", name: "tokio-console for async profiling", desc: "tokio-console surfaces task wakeup latency, poll duration, and starvation. Used to find a slow webhook delivery task starving the dequeue loop." },
  ],
  dsa: [
    { domain: "dsa", name: "BTreeMap as consistent hash ring", desc: "BTreeMap<u32, WorkerId> maps token positions to worker instances. A clockwise successor lookup is a range() call — O(log N). 150 virtual nodes per worker inserted at startup by hashing the worker ID with different seeds." },
    { domain: "dsa", name: "Consistent hashing with bounded loads", desc: "Google's bounded-load variant caps any worker at (1+ε)× the mean by walking to the next slot when a shard is full — preserving the ring's minimal-migration property while eliminating the hot-shard tail that plain consistent hashing allows." },
    { domain: "dsa", name: "Decorrelated jitter backoff", desc: "sleep = min(cap, random_between(base, previous_sleep × 3)). Unlike full jitter, this breaks temporal correlation between retrying instances — consecutive sleeps are randomized relative to each other." },
    { domain: "dsa", name: "Michael-Scott lock-free queue", desc: "crossbeam-channel's internal queue is a Michael-Scott queue — a CAS-based MPSC structure with O(1) enqueue and dequeue. Understanding the ABA problem is the depth behind using the library." },
    { domain: "dsa", name: "Cuckoo filter for deletable dedup", desc: "The idempotency pre-screen is a cuckoo filter: constant-time membership with deletion support (a Bloom filter can't delete, but idempotency keys expire) and better cache locality from its two-bucket layout." },
    { domain: "dsa", name: "Phi-accrual failure detector", desc: "SWIM runs a continuous suspicion level (φ) that adapts to observed network conditions instead of a binary alive/dead flag — the Cassandra/Akka detector." },
    { domain: "dsa", name: "Merkle-tree anti-entropy", desc: "Nodes reconcile membership/state in O(log N) instead of shipping the full set — the Cassandra/DynamoDB convergence mechanism, layered on gossip." },
    { domain: "dsa", name: "Rendezvous (HRW) hashing", desc: "Implemented alongside consistent hashing to compare key distribution and migration cost head to head — building both means the tradeoff is defended, not just named." },
    { domain: "dsa", name: "Count-min sketch + HyperLogLog", desc: "Streaming algorithms in sub-linear memory: CMS flags heavy-hitter / noisy tenants; HLL estimates unique-recipient cardinality — without storing every ID." },
    { domain: "dsa", name: "W-TinyLFU cache", desc: "Tenant config and templates cache in-process with O(1) eviction (hashmap + intrusive linked list). W-TinyLFU — moka/Caffeine's admission policy — beats plain LRU on hit rate." },
    { domain: "dsa", name: "t-digest quantiles", desc: "p99/p999 latency is computed from the delivery_log without storing every sample — how real observability systems estimate quantiles at scale." },
  ],
};

const INFRA = [
  { svc: "ECS Fargate", impl: "One task definition per service. Independent deploy pipelines. Auto-scales on queue depth, not CPU." },
  { svc: "ALB · Route 53", impl: "ALB in public subnet, all services in private. Per-tenant subdomain routing via listener rules. ACM TLS." },
  { svc: "RDS Postgres · Multi-AZ", impl: "Multi-AZ primary for HA failover. Read replica for admin-svc CQRS read model. RTO tested and measured." },
  { svc: "ElastiCache Redis", impl: "Cluster mode. Rate limiting, idempotency keys, worker registry, channel backpressure signals." },
  { svc: "S3 · SSE-KMS", impl: "Large payload spill, audit log export, pg_dump backup. Server-side encryption via KMS." },
  { svc: "IAM · IRSA", impl: "Each ECS task assumes its own least-privilege role. No static keys anywhere." },
  { svc: "Secrets Manager", impl: "DB credentials, API keys, and Twilio tokens fetched at startup per service. Automatic rotation without redeploy." },
  { svc: "KMS", impl: "RDS encryption at rest. S3 SSE-KMS per bucket. ACM Private CA for inter-service mTLS certificates." },
  { svc: "CloudWatch · X-Ray", impl: "OTel OTLP export per service. Custom queue depth metric drives auto-scaling. Distributed traces via X-Ray." },
  { svc: "VPC Endpoints", impl: "Interface endpoints for S3, Secrets Manager, and ECR — traffic stays within the VPC. Reduces NAT cost." },
  { svc: "WAF · Shield", impl: "WAF on ALB with rate-based rules as first line of defence. Shield Standard covers volumetric DDoS." },
  { svc: "SES v2", impl: "Email delivery channel. Domain verification + DKIM in Terraform. Send-rate quota tracking drives backpressure." },
  { svc: "VPC · subnets · SGs", impl: "Public/private subnet split. Security group rules as Terraform code. Nothing configured via the console." },
  { svc: "ECR · GitHub Actions", impl: "One ECR repo per service. Image scanning on push. CI builds, tests, and pushes on merge. ECS rolling deploy." },
];

const STACK = [
  { crate: "axum", role: "HTTP API + Tower middleware chain" },
  { crate: "tonic + prost", role: "gRPC server, client, codegen from .proto" },
  { crate: "tokio", role: "async runtime throughout all services" },
  { crate: "tower", role: "circuit breaker + middleware composition" },
  { crate: "tower-http", role: "request tracing · compression · timeouts" },
  { crate: "sqlx", role: "Postgres · compile-time query validation" },
  { crate: "fred", role: "Redis · rate limiter · worker registry" },
  { crate: "crossbeam-channel", role: "lock-free MPSC on the hot path" },
  { crate: "bytes", role: "zero-copy payload fan-out" },
  { crate: "cuckoofilter", role: "deletable idempotency pre-screen" },
  { crate: "aws-sdk-rust", role: "SES v2 · S3 · Secrets Manager" },
  { crate: "tracing-opentelemetry", role: "OTel span instrumentation per service" },
  { crate: "opentelemetry-otlp", role: "OTLP export → CloudWatch · Jaeger" },
  { crate: "tokio-console", role: "async task profiling + starvation detection" },
  { crate: "criterion", role: "benchmarking · allocation counting" },
  { crate: "pin-project", role: "self-referential async stream structs" },
  { crate: "tokio-util", role: "CancellationToken · graceful shutdown" },
  { crate: "uuid (v7)", role: "time-ordered IDs · sequential index writes" },
  { crate: "thiserror", role: "typed errors across service boundaries" },
  { crate: "jsonwebtoken", role: "JWT validation in gateway-svc" },
  { crate: "hmac + sha2", role: "webhook payload signing · vnode hashing" },
  { crate: "argon2", role: "tenant API key hashing" },
  { crate: "reqwest", role: "outbound webhook HTTP delivery" },
  { crate: "testcontainers", role: "Postgres + Redis in integration tests" },
  { crate: "refinery", role: "versioned SQL migrations" },
];

const SIGNALS = [
  { tag: "storage", cls: "db", text: "SKIP LOCKED gives lock-free row exclusion without advisory locks or serializable transactions. Multiple workers claim different jobs concurrently with no conflicts. Compared to SELECT FOR UPDATE, it never blocks — it simply skips locked rows and moves on." },
  { tag: "storage", cls: "db", text: "LISTEN/NOTIFY is not reliable for at-least-once delivery — a worker that crashes between notification and claim loses the message. The outbox CDC task handles delivery guarantees independently. LISTEN/NOTIFY is used only for low-latency wake." },
  { tag: "storage", cls: "db", text: "Append-only event log instead of a mutable status column. Replaying job_events reconstructs any job's history at any point in time. This makes debugging failures trivial and makes dead-letter replay in admin-svc exact." },
  { tag: "microservices", cls: "micro", text: "Outbox pattern over dual-write: writing to the queue atomically with the job record means there's no window where the job exists but hasn't been dispatched. The CDC task provides the eventual publishing guarantee." },
  { tag: "microservices", cls: "micro", text: "Circuit breaker as a Tower::Layer rather than a global flag: scoped to the downstream service it protects, composable with other middleware, and testable in isolation." },
  { tag: "microservices", cls: "micro", text: "CQRS because the write path and read path have genuinely different access patterns. The write path needs low-latency transactional inserts. The admin read path runs multi-join analytics over millions of delivery_log rows." },
  { tag: "distributed", cls: "dist", text: "SWIM over a central heartbeat: a heartbeat server is a single point of failure and a bottleneck at scale. SWIM scales O(log N) and has no coordinator. The tradeoff is that false positive detection latency is tunable but never zero." },
  { tag: "distributed", cls: "dist", text: "Consistent hashing with 150 virtual nodes: without virtual nodes, removing a single physical worker reassigns all its keys to one successor, causing a hotspot. 150 per worker is the Cassandra default — a well-studied heuristic." },
  { tag: "distributed", cls: "dist", text: "Decorrelated jitter over exponential backoff: after a mass failure, naive exponential backoff synchronizes retries across instances. The thundering herd problem it prevents has taken down production systems." },
  { tag: "infrastructure", cls: "cloud", text: "Queue depth as the ECS scaling metric instead of CPU: a queue worker's CPU is low when idle and spikes when overwhelmed. Queue depth is a leading indicator; CPU is a lagging one." },
  { tag: "infrastructure", cls: "cloud", text: "IRSA over a shared IAM role: each service needs exactly the permissions its function requires. A shared role is a security smell — credential scope should be minimal and auditable per service." },
  { tag: "Rust", cls: "rust", text: "Acquire/Release on AtomicU8 node state rather than SeqCst: SeqCst imposes a total global order on all atomic operations — unnecessarily expensive here. The gossip task always writes; the routing task always reads." },
  { tag: "Rust", cls: "rust", text: "bytes::Bytes for zero-copy fan-out: cloning an Arc pointer is two atomic increments. Cloning a heap Vec is a malloc and a memcpy. At 3 delivery channels per notification, zero-copy fan-out eliminates 3 allocations per notification." },
];

const COMM_ROWS: [string, string, string, string, string][] = [
  ["gateway → enqueue-svc", "gRPC", "grpc", "sync request/reply", "circuit breaker trips → 503 to client"],
  ["gateway → admin-svc", "gRPC", "grpc", "sync request/reply", "circuit breaker → graceful degradation"],
  ["enqueue-svc → worker-svc", "async queue", "async", "outbox + CDC + LISTEN/NOTIFY", "worker down → jobs persist in Postgres, zero loss"],
  ["worker-svc → delivery-*", "gRPC", "grpc", "fan-out, bulkhead per channel", "channel down → dead-letter; others unaffected"],
  ["scheduler-svc → enqueue-svc", "gRPC", "grpc", "saga orchestration step", "enqueue fail → saga compensates in reverse"],
  ["worker-svc ↔ worker-svc", "UDP gossip", "udp", "SWIM probe + epidemic broadcast", "partition → suspect → dead → ring rebalance"],
  ["all services → Postgres", "TCP / sqlx pool", "", "connection pool, schema per service", "Multi-AZ failover, pool reconnect"],
  ["all services → Redis", "TCP / fred-rs", "", "rate limit · idempotency · backpressure", "Redis down → configurable allow-all fallback"],
];

// ── Page ─────────────────────────────────────────────────────────────────────
export default function NotiQPage() {
  if (isProjectHidden("notiq")) notFound();
  const { openPhases, togglePhase } = usePhaseAccordion([0]);
  const [activeTab, setActiveTab] = useState<TabId>("micro");

  return (
    <PortfolioPageShell>
      <PortfolioHero
        eyebrow="Rust · Distributed Systems · AWS"
        title={
          <>
            NotiQ — <span style={{ color: "var(--acc)" }}>Distributed Notification Platform</span>
          </>
        }
        lead="Eight Rust microservices communicating over gRPC and a Postgres-native job queue. Built to explore what actually breaks when you operate a reliable delivery system at scale — gossip-based membership, consistent hashing, lock-free concurrency, and end-to-end backpressure across service boundaries."
        pills={[
          { label: "Language", value: "Rust" },
          { label: "Services", value: "8 microservices" },
          { label: "Queue", value: "Postgres-native · SKIP LOCKED" },
          { label: "Membership", value: "SWIM gossip · consistent hashing" },
          { label: "Infra", value: "AWS ECS · Terraform" },
          { label: "Observability", value: "OpenTelemetry · CloudWatch" },
        ]}
      />

      <PortfolioRainbow />

      <PortfolioSection label="system architecture">
        <ArchSvg />
      </PortfolioSection>

      <PortfolioSection label="services — bounded contexts">
        <PortfolioServiceGrid services={SERVICES} />
      </PortfolioSection>

      <PortfolioSection label="service communication">
        <PortfolioCommTable rows={COMM_ROWS} />
      </PortfolioSection>

      <PortfolioSection label="how it was built — key decisions">
        <PortfolioPhases phases={PHASES} openPhases={openPhases} onToggle={togglePhase} />
      </PortfolioSection>

      <PortfolioSection label="engineering depth">
        <PortfolioConceptTabs tabs={TABS} activeTab={activeTab} onSelect={setActiveTab}>
          <PortfolioConceptGrid concepts={CONCEPTS[activeTab]} />
        </PortfolioConceptTabs>
      </PortfolioSection>

      <PortfolioSection label="AWS infrastructure">
        <PortfolioCoverageGrid items={INFRA} />
      </PortfolioSection>

      <PortfolioSection label="data model">
        <ErdSvg />
      </PortfolioSection>

      <PortfolioSection label="tech stack">
        <PortfolioStackGrid items={STACK} />
      </PortfolioSection>

      <PortfolioSection label="decisions worth discussing">
        <PortfolioSignals items={SIGNALS} />
      </PortfolioSection>
    </PortfolioPageShell>
  );
}
