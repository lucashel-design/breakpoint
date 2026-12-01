import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// One HTTP-based client per server instance. Neon's HTTP driver fits
// serverless functions: no open connection has to survive between requests.
const sql = neon(process.env.DATABASE_URL!);

export const db = drizzle({ client: sql, schema });
