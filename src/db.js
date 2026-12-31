import { readFileSync } from "node:fs";
import pg from "pg";

const { Pool } = pg;

export function createPool() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return null;

  const url = new URL(databaseUrl);
  const urlSslMode = url.searchParams.get("sslmode");
  // node-postgres lets sslmode in the URL override the explicit ssl object.
  // Remove it and translate the mode ourselves so a supplied CA is honoured.
  url.searchParams.delete("sslmode");

  const mode = String(
    process.env.PGSSL_MODE || urlSslMode || process.env.PGSSL || "require"
  ).toLowerCase();

  if (mode === "disable") {
    return new Pool({
      connectionString: url.toString(),
      ssl: false,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
      max: 5
    });
  }

  if (!["require", "verify-ca", "verify-full"].includes(mode)) {
    throw new Error(
      "Unsupported PostgreSQL TLS mode. Use PGSSL_MODE=disable, require, verify-ca, or verify-full."
    );
  }

  const verifyCertificate = mode === "verify-ca" || mode === "verify-full";
  const ssl = { rejectUnauthorized: verifyCertificate };
  const caPath =
    process.env.PGSSL_CA_FILE ||
    (verifyCertificate ? "/etc/secrets/yugabyte-root.crt" : "");

  if (caPath) {
    try {
      ssl.ca = readFileSync(caPath, "utf8");
    } catch (error) {
      throw new Error(
        `Unable to read the PostgreSQL root CA at ${caPath}. Add the Yugabyte root certificate as a Render Secret File with this filename, or set PGSSL_CA_FILE. Original error: ${error.message}`
      );
    }
  }

  if (verifyCertificate && !ssl.ca) {
    throw new Error(
      "TLS certificate verification is enabled but no CA certificate is configured. Set PGSSL_CA_FILE to the mounted Yugabyte root certificate."
    );
  }

  return new Pool({
    connectionString: url.toString(),
    ssl,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    max: 5
  });
}
