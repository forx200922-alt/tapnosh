import { describe, expect, it } from "vitest";
import { createTurnstileSession, verifyTurnstileSession } from "../../src/server/public/turnstile";

describe("heart Turnstile session grant", () => {
  it("is signed for one device and rejects tampering or another device", async () => {
    const grant = await createTurnstileSession("device-a", "test-secret");
    await expect(verifyTurnstileSession(grant, "device-a", "test-secret")).resolves.toBe(true);
    await expect(verifyTurnstileSession(grant, "device-b", "test-secret")).resolves.toBe(false);
    await expect(verifyTurnstileSession(`${grant}x`, "device-a", "test-secret")).resolves.toBe(false);
    await expect(verifyTurnstileSession(grant, "device-a", "different-secret")).resolves.toBe(false);
  });
});
