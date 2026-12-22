# ContextRelay

A shared, inspectable memory layer for multi-agent systems, designed for durable context handoff, scoped recall, and provenance-aware retrieval.

## Status

Initial scaffold is being built. This repository is an early prototype, not production-ready.

## Planned architecture

- TypeScript/Node HTTP API
- YugabyteDB-compatible PostgreSQL storage
- Agent-scoped memory records with namespaces, tags, TTL, and provenance
- Search and retrieval endpoints for agent handoffs
- Docker Compose for local development

## Local development

Requirements: Node.js 20+ and PostgreSQL-compatible database.

```bash
npm install
cp .env.example .env
npm run dev
```

See `docs/API.md` for the API contract. Never store secrets or credentials as memory.

## License

MIT