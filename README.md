# ContextRelay

ContextRelay is a shared memory service for multi-agent applications. It gives agents a simple HTTP interface to persist and recall workspace-scoped context, with namespace filtering, tags, provenance metadata, and optional expiry.

## Features

- `POST /v1/memories` to store an agent memory
- `GET /v1/memories` to retrieve workspace-scoped memories using substring search
- `DELETE /v1/memories/:id` to remove a memory
- Optional API-key protection with `X-API-Key`
- YugabyteDB YSQL / PostgreSQL storage through `DATABASE_URL`
- In-memory mode for quick demos (data disappears on restart)
- Browser UI for storing and recalling memories

## Run locally

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`. For durable storage, start YugabyteDB or PostgreSQL and set `DATABASE_URL`. The included Docker Compose file starts a local YugabyteDB and the app.

## API

See [docs/API.md](docs/API.md) for request and response examples. Never store passwords, API keys, payment credentials, or sensitive personal data as agent memories.

## Limitations

The current search is PostgreSQL substring matching, not embeddings or semantic retrieval. Workspace is a logical isolation key, not a full tenant authorization system. Before production, add tenant-bound identities, rate limits, audit trails, retention controls, encrypted backups, and semantic search.

## License

MIT