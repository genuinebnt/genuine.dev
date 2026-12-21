## Library → Extend: vet something found on the web (rung 8)
- New `agent-pack::vet` and `POST /admin/agent/vet`: provenance, SHA-256 pin, static scan, per-tool flags for a server, plain-words summary; the sandbox trial is reported as skipped. Nothing is fetched or mounted.
- Extend shows a "Vet something found on the web" panel (skill text or `tools/list` JSON) and the rung 8 state reads "vet only · nothing mounted".
