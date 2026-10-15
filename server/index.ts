import { mkdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import express from "express";
import { createServer as createHttpServer } from "node:http";
import { DatabaseSync, backup } from "node:sqlite";
import { createStore } from "./store.ts";
import { createApp } from "./app.ts";
import { createOwnerProvider } from "./system/owner-model.ts";

const production =
  process.argv.includes("--production") ||
  process.env.NODE_ENV === "production";
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";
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
if (production && !existsSync("dist/index.html"))
  throw new Error("Run npm run build before starting production.");
mkdirSync(dirname(databasePath), { recursive: true });
if (existsSync(databasePath)) {
  const previous = new DatabaseSync(databasePath);
  try {
    const hasVersions = previous
      .prepare("SELECT name FROM sqlite_master WHERE name='schema_versions'")
      .get();
    if (
      hasVersions &&
      !previous
        .prepare("SELECT version FROM schema_versions WHERE version=5")
        .get()
    ) {
      const target = `${databasePath}.before-v5-${Date.now()}.sqlite`;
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
const ownerModel = await createOwnerProvider();
const app = createApp(store, {
  aiProvider: ownerModel.provider,
  production,
  publicOrigin: process.env.PUBLIC_ORIGIN,
  setupToken: process.env.SETUP_TOKEN,
});
const httpServer = createHttpServer(app);
if (production) {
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
      .runDaily()
      .catch(() => console.error("Daily quest scheduler failed.")),
  30_000,
);
dailyTimer.unref();
function shutdown() {
  clearInterval(dailyTimer);
  ownerModel.close();
  server.close(() => {
    store.close();
    process.exit(0);
  });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
