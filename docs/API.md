# ContextRelay HTTP API

All routes are under `/v1`. When `CONTEXTRELAY_API_KEY` is set, send it as `X-API-Key`.

## Create memory

`POST /v1/memories`

```json
{"workspace":"acme","agent_id":"planner","namespace":"project-alpha","content":"Customer prefers weekly summaries","tags":["preference"],"metadata":{"source":"conversation"},"ttl_seconds":86400}
```

Returns `201 { "memory": ... }`. When Meko is configured, the memory is first written to the configured Meko datapack; the response includes `meko_memory_id`. Workspace, namespace, tags, and source are saved as Meko memory metadata and mirrored in YugabyteDB. TTL is capped at 30 days for the local mirror. Content is limited to 12,000 characters.

## Search memories

`GET /v1/memories?workspace=acme&namespace=project-alpha&q=weekly&limit=20`

With Meko configured, non-empty queries use Meko's semantic search endpoint and filter by workspace / namespace. With no Meko configuration, or for an empty query, the service reads the YugabyteDB mirror using substring matching.

## Delete memory

`DELETE /v1/memories/{id}?workspace=acme`

Deletes the mirrored record and, when available, its Meko memory.

## Health

`GET /health` reports whether the database and Meko connection are configured.

## Meko configuration

Set:

- `MEKO_BASE_URL`: the Meko server base URL, without a trailing slash (local default: `http://127.0.0.1:7777`).
- `MEKO_API_TOKEN`: the Meko client token, sent as `Authorization: Bearer ...`.
- `MEKO_DATAPACK_ID`: the datapack UUID to hold ContextRelay's shared memories.

Create a datapack with `meko-cli create_datapack contextrelay`, then obtain its ID with `meko-cli datapacks --json`. Get the token with `meko token`. For a remote deployment, use a reachable HTTPS Meko endpoint and do not expose a local-only Meko server to the public internet.

## Storage and security

Set `DATABASE_URL` to use YugabyteDB YSQL or PostgreSQL. Without it, the process uses ephemeral in-memory mirror storage (lost on restart). The Meko datapack is the semantic context source. Never store passwords, API keys, payment credentials, or sensitive personal data as memories. Workspace metadata filters are not a substitute for tenant authorization.