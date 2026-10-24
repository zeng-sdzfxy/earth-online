import express from "express";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
// Empty isolated memory database. Clock control exists only in this harness.
let now = new Date();
const store = createStore(":memory:", () => now),
  app = express();
app.post("/__test/expire", (_req, res) => {
  now = new Date(now.getTime() + 7 * 86400000);
  res.json({ ok: true });
});
app.use(createApp(store, { systemOptions: { clock: () => now } }));
app.use(express.static(resolve("dist")));
app.listen(3112, "127.0.0.1", () =>
  console.log("Isolated identity browser ready on 3112"),
);
