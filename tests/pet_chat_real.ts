// One synthetic model call; never opens the formal application database.
import { mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { createStore } from "../server/store.ts";
import { createOwnerProvider } from "../server/system/owner-model.ts";
import { PetChatService } from "../server/pet/chat.ts";
const dir = `artifacts/p004/real-${randomUUID()}`;
mkdirSync(dir, { recursive: true });
const store = createStore(dir + "/synthetic.sqlite");
const owner = await createOwnerProvider(undefined, {
  meterPath: dir + "/usage.sqlite",
});
try {
  assert.equal(
    owner.provider.status().configured,
    true,
    "Existing model unavailable",
  );
  const user = store.createUser({
    nickname: "独立合成验证",
    password: "Synthetic-only-2026",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  const service = new PetChatService(store, owner.provider);
  let deltas = 0;
  const result = await service.send(
    user.id,
    {
      requestKey: randomUUID(),
      text: "独立合成验证：一个人想开始读书十分钟，请只用一句简短中文给一个开始步骤，不要声称已修改任务。",
      revision: 1,
      generation: 0,
      includeContext: false,
    },
    () => deltas++,
    AbortSignal.timeout(90000),
  );
  assert.ok(result.reply.trim());
  assert.equal(store.petChat.history(user.id, 0).items.length, 2);
  const usage = owner.provider.usageSummary() as any;
  assert.equal(usage.total.calls, 1);
  const report = {
    synthetic: true,
    formalDatabaseOpened: false,
    calls: usage.total.calls,
    streamDeltas: deltas,
    reply: result.reply,
    usage,
    semanticQualityAccepted: false,
    billingAccuracyAccepted: false,
  };
  writeFileSync(dir + "/result.json", JSON.stringify(report, null, 2));
  writeFileSync("artifacts/p004/real-current.json", JSON.stringify({ dir }));
  console.log(
    JSON.stringify({
      dir,
      calls: usage.total.calls,
      streamDeltas: deltas,
      replyLength: result.reply.length,
      complete: true,
    }),
  );
} finally {
  owner.close();
  store.close();
}
