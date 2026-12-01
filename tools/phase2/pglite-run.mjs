// Phase 2 (2026-12-01): applies supabase/migrations in order to an in-memory PGlite with small Supabase stubs, then runs a test SQL file
// with "\\i MIGRATION" replaced by a migration file. Setup: mkdir /tmp/pgl && cd /tmp/pgl && npm i @electric-sql/pglite, copy this file there.
// Run: node pglite-run.mjs <migrations dir> 20261201 tools/phase2/m32-test.sql <migrations dir>/20261201000032_autodrafts.sql
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import fs from "node:fs";
const dir = process.argv[2]; const db = new PGlite({ extensions: { pgcrypto } });
const stub = `
create role anon; create role authenticated; create role service_role; create role supabase_auth_admin;
create schema auth; create schema extensions; create schema storage; create schema cron;
create extension pgcrypto schema extensions;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select 'service_role' $$;
create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ select 1::bigint $$;
create function cron.unschedule(a text) returns boolean language sql as $$ select true $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner uuid);
create publication supabase_realtime;
`;
await db.exec(stub);
const files = fs.readdirSync(dir).filter(f => f.endsWith(".sql")).sort();
const until = process.argv[3] || "zzz";
for (const f of files) { if (f >= until) break;
  let sql = fs.readFileSync(`${dir}/${f}`, "utf8").replace(/create extension[^;]*;/gi, "").replace(/notify pgrst[^;]*;/gi, "");
  try { await db.exec(sql); console.log("ok", f); } catch (e) { console.log("FAIL", f, e.message.slice(0, 300)); process.exit(1); } }
await fs.promises.writeFile("/tmp/pgl/dump.ok", "1");
if (process.argv[4]) { let t = fs.readFileSync(process.argv[4], "utf8"); if (process.argv[5]) t = t.replace("\\i MIGRATION", fs.readFileSync(process.argv[5], "utf8").replace(/notify pgrst[^;]*;/gi, "")); try { const r = await db.exec(t); for (const x of r) if (x.rows?.length) console.log(JSON.stringify(x.rows)); } catch (e) { console.log("TESTFAIL", e.message); process.exit(1); } }
