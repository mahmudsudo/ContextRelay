# ContextRelay

ContextRelay is a shared memory gateway for multi-agent applications. **Meko Cloud MCP** provides semantic memory writes and retrieval; **YugabyteDB YSQL** stores the durable workspace mirror, tags, expiry, and app-side metadata.

## Features

- Store durable agent memories through Meko's supported MCP `memory_add` tool
- Retrieve semantically ranked memories through Meko's MCP `memory_search` tool
- Delete memories through Meko's MCP `memory_delete_by_id` tool
- YugabyteDB/PostgreSQL mirror for workspace-scoped records and operational metadata
- Optional API-key protection on ContextRelay's own HTTP API
- In-memory fallback for local UI development when YugabyteDB is not configured

## Prerequisites

- Node.js 20+
- YugabyteDB YSQL (or PostgreSQL-compatible database)
- A Meko Cloud API key and datapack ID

## Configure Meko Cloud

1. Generate an API key in Meko Cloud under **Settings → API Keys**. Save the full key when it is shown; it starts with `mko_tkn_`.
2. Create a datapack in the portal. If portal creation fails, Meko's public Datapack API also supports `POST https://api.mekodata.ai/api/v1/datapacks` with the same Bearer key and a `User-Agent` header. See the [Datapack API documentation](https://docs.mekodata.ai/reference/datapack-api/).
3. Save the returned `datapack_id`.
4. Configure `MEKO_BASE_URL=https://mcp.mekodata.ai/mcp`, `MEKO_API_TOKEN`, and `MEKO_DATAPACK_ID`.

Meko's MCP endpoint is shared across datapacks. The datapack is selected in each MCP tool call using `datapack_id`. The API key must be sent as `Authorization: Bearer <key>`, and Meko requires a `User-Agent` header. See [Connect your agents](https://docs.mekodata.ai/use-meko/connect/) and the [MCP Server reference](https://docs.mekodata.ai/reference/mcp-server/).

## Configure YugabyteDB Cloud on Render

The Cloud connection must use TLS certificate verification. In the Render service's **Secret Files** section, add the Yugabyte root CA certificate as `yugabyte-root.crt`. Render mounts it at `/etc/secrets/yugabyte-root.crt`. Then set:

- `DATABASE_URL`: your Yugabyte YSQL connection string, including the correct host, port, database, and user credentials. Keep credentials in Render, never in Git.
- `PGSSL_MODE=verify-full`
- `PGSSL_CA_FILE=/etc/secrets/yugabyte-root.crt`

The application removes `sslmode` from the connection URL and applies the selected TLS mode explicitly, so node-postgres does not silently override the supplied CA configuration. Supported modes are `disable`, `require`, `verify-ca`, and `verify-full`. Use `disable` only for local development.

## Run locally

1. Start YugabyteDB:
   ```bash
   docker compose up -d yugabytedb
   ```
2. Configure `.env` from `.env.example` with `DATABASE_URL`, `MEKO_API_TOKEN`, `MEKO_DATAPACK_ID`, and a strong `CONTEXTRELAY_API_KEY`.
3. Install and run:
   ```bash
   npm install
   npm start
   ```
4. Open `http://localhost:3000`.

## API

See [docs/API.md](docs/API.md). Create memories with `POST /v1/memories`; search with `GET /v1/memories?q=...`. The browser UI sends the ContextRelay API key from the current tab's session.

## Architecture and limitations

Meko is the semantic context layer; YugabyteDB is the persistent workspace mirror and metadata store. Memory operations use the Meko MCP tools, not invented REST memory endpoints. ContextRelay stores workspace and namespace in each memory's metadata and filters returned Meko search results against those values; YugabyteDB remains the authoritative local workspace mirror and fallback.

Workspace is a logical scope, not a complete tenant authorization system. Before production, add tenant-bound identities, rate limits, audit trails, retention controls, encrypted backups, and conflict reconciliation for writes that succeed in Meko but fail in the YugabyteDB mirror. Validate Meko response metadata and workspace isolation with a live datapack before treating the service as production-ready.

## License

MIT
