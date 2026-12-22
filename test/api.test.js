import test from "node:test";
import assert from "node:assert/strict";
test("API contract documents workspace-scoped CRUD routes", async()=>{
 const fs=await import("node:fs/promises");
 const docs=await fs.readFile(new URL("../docs/API.md",import.meta.url),"utf8");
 for(const route of ["POST /v1/memories","GET /v1/memories","DELETE /v1/memories/{id}","GET /health"]) assert.ok(docs.includes(route));
});
