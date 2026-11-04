import express from "express";
import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { dirname, resolve } from "node:path";
import { DatabaseSync, backup } from "node:sqlite";
import { createApp } from "./app.ts";
import { inspectMigrationState } from "./db/migrations.ts";
import { createStore } from "./store.ts";
import { createOwnerProvider } from "./system/owner-model.ts";

const production =
  process.argv.includes("--production") ||
  process.env.NODE_ENV === "production";
const local = process.argv.includes("--local");
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";
if (local && host !== "127.0.0.1")
  throw new Error("Local mode requires loopback binding");
const databasePath = resolve(
  process.env.DATABASE_PATH ?? ".data/earth-online.sqlite",
);
if (
  production &&
  (!process.env.PUBLIC_ORIGIN ||
    new URL(process.env.PUBLIC_ORIGIN).protocol !== "https:")
)
  throw new Error(
    "Production requires PUBLIC_ORIGIN with HTTPS. See docs/DEPLOYMENT.md.",
  );
if ((production || local) && !existsSync("dist/index.html"))
  throw new Error("Run npm run build before starting production.");
mkdirSync(dirname(databasePath), { recursive: true });
if (existsSync(databasePath)) {
  const previous = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const state = inspectMigrationState(previous);
    if (state.current > 0 && state.pending.length) {
      const target = `${databasePath}.before-v${state.latest}-${Date.now()}.sqlite`;
      await backup(previous, target);
      console.log("Saved pre-migration database backup.");
    }
  } finally {
    previous.close();
  }
}
const store = createStore(databasePath);
if (
  !store.initialized() &&
  (production || host !== "127.0.0.1") &&
  (process.env.SETUP_TOKEN?.length ?? 0) < 20
)
  throw new Error(
    "First setup on a public listener requires SETUP_TOKEN of at least 20 characters.",
  );
const ownerModel = await createOwnerProvider(undefined, {
  meterPath: resolve(dirname(databasePath), "model-usage.sqlite"),
});
const app = createApp(store, {
  aiProvider: ownerModel.provider,
  audit: (event) =>
    appendFileSync(
      resolve(dirname(databasePath), "operations.jsonl"),
      JSON.stringify({ time: new Date().toISOString(), ...event }) + "\n",
      { mode: 0o600 },
    ),
  production,
  publicOrigin: process.env.PUBLIC_ORIGIN,
  setupToken: process.env.SETUP_TOKEN,
});
const httpServer = createHttpServer(app);
if (production || local) {
  app.use(express.static(resolve("dist"), { maxAge: "1h", index: false }));
  app.get("/{*path}", (_req, res) =>
    res
      .setHeader("Cache-Control", "no-cache")
      .sendFile(resolve("dist/index.html")),
  );
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    server: { middlewareMode: true, hmr: { server: httpServer } },
    appType: "spa",
  });
  app.use(vite.middlewares);
}
const server = httpServer.listen(port, host, () =>
  console.log(`Earth Online running at http://${host}:${port}`),
);
const dailyTimer = setInterval(
  () =>
    void app.locals
      .runWeekly()
      .catch(() => console.error("Daily quest scheduler failed.")),
  30_000,
);
dailyTimer.unref();
const researchTimer = setInterval(
  () =>
    void app.locals
      .runResearch()
      .catch(() => console.error("Public research scheduler failed.")),
  60000,
);
researchTimer.unref();
function shutdown() {
  clearInterval(dailyTimer);
  clearInterval(researchTimer);
  ownerModel.close();
  server.close(() => {
    store.close();
    process.exit(0);
  });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
