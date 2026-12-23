import { createClient as createWebClient } from "@libsql/client/web";
import type { createClient as createNodeClientType } from "@libsql/client";
import { createRequire } from "node:module";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url) {
  throw new Error("TURSO_DATABASE_URL environment variable is not set");
}

if (
  (url.startsWith("libsql:") || url.startsWith("https:")) &&
  !authToken
) {
  throw new Error("TURSO_AUTH_TOKEN environment variable is not set");
}

// Local development/testing may point TURSO_DATABASE_URL at a file:
// database (the web client cannot open files, the node client can).
// Production always uses libsql:/https: against Turso.
//
// The node client is loaded lazily through an opaque require so this
// module does not pull its native libsql binaries (~19 MB, gnu + musl)
// into the production serverless function, where only the web client
// runs. The file: branch only executes locally, where node_modules is
// present. (server/analytics-scorecard-backups.ts still imports the
// node client for its in-memory restore simulation, so the binaries
// remain traced until that feature moves off native libsql.)
function createFileClient(fileUrl: string) {
  const requireFn = createRequire(import.meta.url);
  const nodeClientModule = requireFn(
    ["@libsql", "client"].join("/"),
  ) as { createClient: typeof createNodeClientType };
  return nodeClientModule.createClient({ url: fileUrl });
}

export const client = url.startsWith("file:")
  ? createFileClient(url)
  : createWebClient({ url, authToken });

export const db = drizzle(client, { schema });
export * from "./schema";
