# ContextRelay

ContextRelay is a shared memory gateway for multi-agent applications. **Meko is the context engine** for semantic memory writes and retrieval; **YugabyteDB YSQL** stores the durable workspace mirror, tags, expiry, and app-side metadata.

## Features

- Write shared agent memories through Meko's REST API
- Semantic retrieval through Meko's datapack search endpoint, filtered by workspace and namespace
- YugabyteDB/PostgreSQL mirror for workspace-scoped records and operational metadata
- Optional API-key protection on ContextRelay's own HTTP API
- In-memory fallback for local UI development when YugabyteDB is not configured
- Browser UI for storing and recalling memories

## Prerequisites

- Node.js 20+
- YugabyteDB YSQL (or PostgreSQL-compatible database)
- Meko running locally or a reachable Meko server / Meko Cloud API
- A Meko client token and datapack ID

## Run locally

1. Install and start Meko using the [Meko project instructions](https://github.com/yugabyte/meko). Create a datapack and get its ID and client token.
2. Start YugabyteDB:

   ```bash
   docker compose up -d yugabytedb
   ```

3. Configure `.env` from `.env.example` with `DATABASE_URL`, `MEKO_BASE_URL`, `MEKO_API_TOKEN`, `MEKO_DATAPACK_ID`, and a strong `CONTEXTRELAY_API_KEY`.
4. Install and run:

   ```bash
   npm install
   npm start
   ```

Open `http://localhost:3000`.

## API

See [docs/API.md](docs/API.md). Create memories with `POST /v1/memories`; search with `GET /v1/memories?q=...`. The browser UI sends the ContextRelay API key from the current tab's session.

## Architecture and limitations

Meko is the semantic context layer; YugabyteDB is the persistent workspace mirror and metadata store. The app uses Meko's `POST /api/v1/datapacks/:id/memories` and `POST /api/v1/datapacks/:id/search` routes. If Meko is not configured, the app can store and search locally, but that mode is not the full hackathon integration.

Workspace and namespace filters are passed to Meko as memory metadata filters. The current mirror uses substring search for local fallback. Workspace is a logical scope, not a complete tenant authorization system. Before production, add tenant-bound identities, rate limits, audit trails, retention controls, encrypted backups, and conflict reconciliation for writes that succeed in Meko but fail in the YugabyteDB mirror.

## License

MIT