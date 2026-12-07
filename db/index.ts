import { createClient } from "@libsql/client/web";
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

export const client = createClient({
  url,
  authToken,
});

export const db = drizzle(client, { schema });
export * from "./schema";
