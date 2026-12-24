const base = (process.env.MEKO_BASE_URL || "https://mcp.mekodata.ai/mcp").replace(/\/$/, "");
const token = process.env.MEKO_API_TOKEN || "";
const datapack = process.env.MEKO_DATAPACK_ID || "";
const userAgent = process.env.MEKO_USER_AGENT || "contextrelay/0.2.0";
const timeoutMs = Number(process.env.MEKO_TIMEOUT_MS || 20000);
let rpcId = 0;

export const mekoEnabled = () => Boolean(token && datapack);

function parseSse(text) {
  const messages = [];
  let data = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
    else if (!line && data.length) {
      const joined = data.join("\n");
      if (joined && joined !== "[DONE]") {
        try { messages.push(JSON.parse(joined)); } catch {}
      }
      data = [];
    }
  }
  if (data.length) {
    try { messages.push(JSON.parse(data.join("\n"))); } catch {}
  }
  return messages;
}

async function postRpc(payload, sessionId, protocolVersion) {
  const headers = {
    authorization: "Bearer " + token,
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "user-agent": userAgent
  };
  if (sessionId) headers["mcp-session-id"] = sessionId;
  if (protocolVersion) headers["mcp-protocol-version"] = protocolVersion;
  const response = await fetch(base, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const text = response.status === 202 ? "" : await response.text();
  if (!response.ok) {
    let detail = text;
    try { detail = JSON.parse(text).error?.message || JSON.parse(text).message || text; } catch {}
    throw new Error("Meko MCP HTTP " + response.status + ": " + String(detail).slice(0, 500));
  }
  let message = null;
  if (text) {
    try { message = JSON.parse(text); }
    catch {
      const events = parseSse(text);
      message = events.at(-1) || null;
    }
  }
  if (message?.error) throw new Error("Meko MCP error: " + (message.error.message || JSON.stringify(message.error)));
  return { message, sessionId: response.headers.get("mcp-session-id") || sessionId, protocolVersion: response.headers.get("mcp-protocol-version") || protocolVersion };
}

async function withMekoTool(name, args) {
  if (!mekoEnabled()) throw new Error("Meko is not configured: set MEKO_API_TOKEN and MEKO_DATAPACK_ID");
  let sessionId = null;
  let protocolVersion = "2025-03-26";
  try {
    const initialized = await postRpc({
      jsonrpc: "2.0",
      id: ++rpcId,
      method: "initialize",
      params: {
        protocolVersion,
        capabilities: {},
        clientInfo: { name: "contextrelay", version: "0.2.0" }
      }
    });
    sessionId = initialized.sessionId;
    protocolVersion = initialized.protocolVersion || initialized.message?.result?.protocolVersion || protocolVersion;
    if (initialized.message?.error) throw new Error(initialized.message.error.message || "Meko MCP initialization failed");

    await postRpc({ jsonrpc: "2.0", method: "notifications/initialized" }, sessionId, protocolVersion);

    const id = ++rpcId;
    const called = await postRpc({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name, arguments: { ...args, datapack_id: datapack } }
    }, sessionId, protocolVersion);
    const message = called.message;
    if (!message) throw new Error("Meko MCP returned an empty tool response");
    if (message.error) throw new Error(message.error.message || "Meko MCP tool failed");
    const result = message.result;
    if (!result) throw new Error("Meko MCP response did not include a tool result");
    if (result.isError) {
      const detail = (result.content || []).map(item => item.text || "").filter(Boolean).join("\n");
      throw new Error(detail || "Meko MCP tool " + name + " failed");
    }
    if (result.structuredContent) return result.structuredContent;
    const textContent = (result.content || []).filter(item => item.type === "text").map(item => item.text || "").join("\n").trim();
    if (!textContent) return result;
    try { return JSON.parse(textContent); } catch { return { text: textContent, content: result.content || [] }; }
  } finally {
    if (sessionId) {
      try {
        await fetch(base, {
          method: "DELETE",
          headers: {
            authorization: "Bearer " + token,
            "user-agent": userAgent,
            "mcp-session-id": sessionId,
            ...(protocolVersion ? { "mcp-protocol-version": protocolVersion } : {})
          },
          signal: AbortSignal.timeout(3000)
        });
      } catch {}
    }
  }
}

function normalizeSearch(result) {
  if (Array.isArray(result?.results)) return result;
  if (Array.isArray(result?.memories)) return { ...result, results: result.memories };
  if (Array.isArray(result?.data?.results)) return { ...result, results: result.data.results };
  return result;
}

export async function addMekoMemory({ content, agent_id, workspace, namespace, tags, metadata }) {
  const result = await withMekoTool("memory_add", {
    text: content,
    agent_id,
    metadata: { ...metadata, workspace, namespace, tags, source: "contextrelay" }
  });
  const memory = result.memory || result.result || result;
  return { id: memory.memory_id || memory.id || result.memory_id || result.id || null, result };
}

export async function searchMekoMemory({ query, workspace, namespace, agent_id, limit = 20 }) {
  const result = normalizeSearch(await withMekoTool("memory_search", {
    query,
    agent_id,
    limit: Math.min(100, Math.max(1, Number(limit) || 20))
  }));
  const rows = result.results || [];
  const filtered = rows.filter(hit => {
    const metadata = hit.metadata || hit.memory?.metadata || {};
    return (!workspace || metadata.workspace === workspace) && (!namespace || metadata.namespace === namespace);
  });
  return { ...result, results: filtered };
}

export async function deleteMekoMemory(id, agent_id) {
  return withMekoTool("memory_delete_by_id", { memory_id: id, agent_id });
}
