# HTTP API

All routes are under `/v1`. When `CONTEXTRELAY_API_KEY` is set, send it as `X-API-Key`.

## Create memory
`POST /v1/memories`

```json
{"workspace":"acme","agent_id":"planner","namespace":"project-alpha","content":"Customer prefers weekly summaries","tags":["preference"],"metadata":{"source":"conversation"},"ttl_seconds":86400}
```

Returns `201 { "memory": ... }`. TTL is capped at 30 days. Content is limited to 12,000 characters.

## Search memories
`GET /v1/memories?workspace=acme&namespace=project-alpha&q=weekly&limit=20`

Returns newest matching records. Workspace is the isolation boundary.

## Delete memory
`DELETE /v1/memories/{id}?workspace=acme`

## Health
`GET /health`

## Storage
Set `DATABASE_URL` to use YugabyteDB YSQL or PostgreSQL. Without it, the process uses ephemeral in-memory storage (lost on restart). This initial version uses substring search; semantic/vector retrieval is a planned extension. Do not store passwords, API keys, financial account data, or other secrets as memories.