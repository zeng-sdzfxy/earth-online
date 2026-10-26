import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { z } from "zod";
import { registerSpeechRoutes } from "../server/http/speech.ts";
import { DomainError } from "../server/domain/error.ts";
test("speech HTTP validates session/scope, deduplicates, bounds permissions and suppresses revoked-session late audio", async () => {
  let valid = true,
    calls = 0,
    release: (() => void) | undefined;
  const store = {
    sessionUser: (token: string) =>
      valid && token === "test-session" ? { id: "user" } : null,
  };
  const synth = {
    available: true,
    synthesize: async () => {
      calls++;
      if (release !== undefined)
        await new Promise<void>((r) => {
          release = r;
        });
      return {
        audio: Buffer.from("synthetic audio"),
        contentType: "audio/wav",
        characters: 4,
      };
    },
  };
  const app = express();
  app.use(express.json());
  registerSpeechRoutes(app, store as never, synth);
  app.use(
    (
      e: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) =>
      res
        .status(
          e instanceof DomainError
            ? e.status
            : e instanceof z.ZodError
              ? 400
              : 500,
        )
        .json({ error: e instanceof DomainError ? e.message : "invalid" }),
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}`;
  const body = {
    text: "当前一句",
    requestKey: randomUUID(),
    kind: "reply",
    consent: "chelsie-v1",
  };
  const post = (
    input: unknown,
    headers: Record<string, string> = {},
    path = "/api/speech/synthesize",
  ) =>
    fetch(base + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: "earth_session=test-session",
        ...headers,
      },
      body: JSON.stringify(input),
    });
  try {
    const status = await fetch(base + "/api/speech/status", {
      headers: { Cookie: "earth_session=test-session" },
    });
    const details = await status.json();
    assert.equal(details.expressionControl, false);
    assert.equal(details.model, "qwen3-tts-flash");
    assert.match(details.style, /未启用表达指令/);
    assert.equal((await post(body, { Cookie: "" })).status, 401);
    assert.equal(
      (await post(body, { Origin: "https://evil.example" })).status,
      403,
    );
    assert.equal(
      (await post(body, {}, "/api/speech/synthesize?history=all")).status,
      400,
    );
    assert.equal((await post({ ...body, history: true })).status, 400);
    assert.equal((await post({ ...body, consent: "" })).status, 400);
    assert.equal(calls, 0);
    const first = await post(body);
    assert.equal(first.status, 200);
    assert.equal(first.headers.get("content-type"), "audio/wav");
    assert.equal(await first.text(), "synthetic audio");
    assert.equal((await post(body)).status, 200);
    assert.equal(calls, 1);
    assert.equal((await post({ ...body, text: "changed" })).status, 409);
    release = () => {};
    const pending = post({ ...body, requestKey: randomUUID() });
    for (let i = 0; i < 50 && calls < 2; i++)
      await new Promise((r) => setTimeout(r, 10));
    assert.equal(calls, 2);
    assert.equal(
      (await post({ ...body, requestKey: randomUUID() })).status,
      409,
    );
    valid = false;
    release();
    assert.equal((await pending).status, 401);
  } finally {
    await new Promise<void>((r, j) => server.close((e) => (e ? j(e) : r())));
  }
});
