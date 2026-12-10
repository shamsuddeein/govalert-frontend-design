import { createClient as createWebClient } from "@libsql/client/web";
import { createClient as createNodeClient } from "@libsql/client";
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
export const client = url.startsWith("file:")
  ? createNodeClient({ url })
  : createWebClient({ url, authToken });

export const db = drizzle(client, { schema });
export * from "./schema";
