import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import pg from "pg";

// Capture a host-provided URL before create-db's dotenv load can fill it from .env.
const hostUrl = isUsable(process.env.DATABASE_URL) ? process.env.DATABASE_URL : "";

const root = process.cwd();
const cacheDir = process.env.NETLIFY === "true" || existsSync("/opt/build/cache") ? "/opt/build/cache/tenpercent" : "";
const cacheFile = cacheDir ? resolve(cacheDir, "database.json") : "";
const catalogPath = resolve(root, "prisma/catalog.sql.gz");

function redact(text) {
  return String(text).replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://[redacted]");
}

function isUsable(url) {
  return Boolean(url) && !url.includes("placeholder:placeholder@");
}

function clientConfig(url) {
  return {
    connectionString: url.includes("sslmode=require") ? url.replace("sslmode=require", "sslmode=verify-full") : url,
    connectionTimeoutMillis: 20000,
    ssl: url.includes("sslmode=") ? { rejectUnauthorized: false } : undefined,
  };
}

async function ping(url) {
  const client = new pg.Client(clientConfig(url));
  try {
    await client.connect();
    await client.query("SELECT 1");
    return "";
  } catch (error) {
    return redact(error.message);
  } finally {
    await client.end().catch(() => {});
  }
}

async function waitUntilReady(url) {
  let last = "not ready";
  for (let attempt = 1; attempt <= 12; attempt += 1) {
    last = await ping(url);
    if (!last) return;
    console.log(`Database is not accepting connections yet (attempt ${attempt}).`);
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }
  throw new Error(`Database did not become ready: ${last}`);
}

function withParam(url, name, value) {
  if (url.includes(`${name}=`)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}${name}=${value}`;
}

// A sleeping or brand new database can take longer to answer than Prisma's 5 second default.
function patientUrl(url) {
  return withParam(url, "connect_timeout", 30);
}

function runtimeUrl(url) {
  return withParam(patientUrl(url), "connection_limit", 1);
}

function writeRuntimeEnv(url, temporary) {
  const flag = temporary ? "TENPERCENT_TEMP_DB=1\n" : "";
  writeFileSync(resolve(root, ".env.production"), `DATABASE_URL=${JSON.stringify(url)}\n${flag}`, { mode: 0o600 });
}

function remember(url, claimUrl) {
  if (!cacheFile) return;
  mkdirSync(dirname(cacheFile), { recursive: true });
  writeFileSync(cacheFile, JSON.stringify({ url, claimUrl: claimUrl || "" }), { mode: 0o600 });
}

function readCache() {
  if (!cacheFile || !existsSync(cacheFile)) return null;
  try {
    return JSON.parse(readFileSync(cacheFile, "utf8"));
  } catch {
    return null;
  }
}

async function provision() {
  const { create } = await import("create-db");
  const created = await create({ region: "us-east-1" });
  if (!created.success || !created.connectionString) {
    const message = created.success ? "no connection string" : created.message || created.error;
    throw new Error(`Could not provision Postgres: ${redact(message)}`);
  }
  const host = new URL(created.connectionString).host;
  console.log(`Provisioned a temporary Postgres database at ${host} (${created.region}).`);
  console.log(`It is deleted on ${created.deletionDate} unless it is claimed.`);
  console.log(`TENPERCENT_CLAIM_URL=${created.claimUrl}`);
  return { url: created.connectionString, claimUrl: created.claimUrl };
}

async function pushSchema(url) {
  for (let attempt = 1; ; attempt += 1) {
    // No --accept-data-loss: a schema change that would delete data stops the build for a person to look at.
    const result = spawnSync("npx", ["prisma", "db", "push", "--skip-generate"], {
      cwd: root,
      env: { ...process.env, DATABASE_URL: patientUrl(url) },
      encoding: "utf8",
    });
    if (result.stdout) process.stdout.write(redact(result.stdout));
    if (result.stderr) process.stderr.write(redact(result.stderr));
    if (result.status === 0) return;
    // Only a connection failure is worth another go. Anything else would fail the same way again.
    const unreachable = /P1001|P1002|P1017/.test(`${result.stdout}${result.stderr}`);
    if (!unreachable || attempt >= 6) throw new Error("prisma db push failed");
    console.log(`Prisma could not reach the database yet. Trying again (attempt ${attempt + 1} of 6).`);
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
}

async function personCount(url) {
  const client = new pg.Client(clientConfig(url));
  await client.connect();
  try {
    const result = await client.query('SELECT COUNT(*)::int AS n FROM public."Person"');
    return result.rows[0].n;
  } catch (error) {
    if (error.code === "42P01") return 0;
    throw error;
  } finally {
    await client.end();
  }
}

function catalogInserts() {
  const sql = gunzipSync(readFileSync(catalogPath)).toString("utf8");
  const inserts = sql.split("\n").filter((line) => line.startsWith("INSERT INTO "));
  if (inserts.length < 2000) throw new Error(`Catalog dump looks incomplete (${inserts.length} rows).`);
  return inserts;
}

async function restoreCatalog(url) {
  const inserts = catalogInserts();
  const client = new pg.Client(clientConfig(url));
  await client.connect();
  try {
    await client.query("BEGIN");
    let done = 0;
    for (const statement of inserts) {
      await client.query(statement);
      done += 1;
      if (done % 500 === 0) console.log(`Restored ${done} of ${inserts.length} catalog rows.`);
    }
    await client.query("COMMIT");
    console.log(`Restored ${inserts.length} catalog rows.`);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw new Error(`Catalog restore failed: ${redact(error.message)}`);
  } finally {
    await client.end();
  }
}

async function main() {
  let url = hostUrl;
  let claimUrl = "";

  if (!url) {
    const cached = readCache();
    if (cached?.url && !(await ping(cached.url))) {
      url = cached.url;
      claimUrl = cached.claimUrl || "";
      console.log("Reusing the database from the previous Netlify build.");
      if (claimUrl) console.log(`TENPERCENT_CLAIM_URL=${claimUrl}`);
    } else if (cached?.url) {
      console.log("Saved database is not reachable. Provisioning a new one.");
    }
  }

  if (!url) {
    console.warn("WARNING: DATABASE_URL is not set for this build, so saves will go into a temporary database.");
    const created = await provision();
    url = created.url;
    claimUrl = created.claimUrl;
  }

  console.log(`Using database host ${new URL(url).host}.`);
  await waitUntilReady(url);
  process.env.DATABASE_URL = url;
  writeRuntimeEnv(runtimeUrl(url), !hostUrl);
  remember(url, claimUrl);
  await pushSchema(url);

  const count = await personCount(url);
  if (count > 0) {
    console.log(`Catalog already has ${count} people.`);
  } else {
    console.log("Catalog is empty. Restoring actors, directors, and genres.");
    await restoreCatalog(url);
  }
  topUpStars(url);
}

/** Adds well-known actors the catalog lacks. Optional: a failure never stops the build. */
function topUpStars(url) {
  // Netlify previews can share the live database, so only a production build adds to it.
  if (process.env.CONTEXT && process.env.CONTEXT !== "production") {
    console.log("Not a production build, so the star top-up is skipped.");
    return;
  }
  if (!process.env.TMDB_READ_TOKEN) {
    console.log("TMDB_READ_TOKEN is not set, so the star top-up is skipped.");
    return;
  }
  const result = spawnSync("npx", ["tsx", "scripts/top-up.ts"], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: url },
    encoding: "utf8",
    timeout: 120_000,
  });
  if (result.stdout) process.stdout.write(redact(result.stdout));
  if (result.status !== 0) console.log("Star top-up did not finish. The next build tries again.");
}

main().catch((error) => {
  console.error(redact(error.stack || error.message || error));
  process.exit(1);
});
