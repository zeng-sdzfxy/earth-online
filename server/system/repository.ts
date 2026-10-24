import type { DatabaseSync } from "node:sqlite";
import type { SystemProfile } from "../../src/system/contracts.ts";
import { createAssessmentRepository } from "./assessment.ts";
import { createMessages } from "./messages.ts";
import { createProfileReader } from "./profile.ts";
import { createRouteRepository } from "./routes.ts";
import { createSchedulingRepository } from "./scheduling.ts";
import { createTalentRepository } from "./talent-repository.ts";
export function systemRepository(db: DatabaseSync, clock: () => Date) {
  const messages = createMessages(db, clock);
  const talent = createTalentRepository(db, clock, {
    profile: (id) => profile(id),
  });
  const profile: (id: string) => SystemProfile = createProfileReader(
    db,
    talent.challengeState,
  );
  const assessment = createAssessmentRepository(db, clock, {
    profile,
    message: messages.message,
  });
  return {
    ...assessment,
    ...talent,
    ...createRouteRepository(db, clock),
    ...messages,
    ...createSchedulingRepository(db, clock),
    profile,
  };
}
