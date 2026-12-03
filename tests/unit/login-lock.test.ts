import { describe, expect, it } from "vitest";
import {
  isUsernameLocked,
  LOGIN_FAILURE_LIMIT,
  LOGIN_LOCK_MS,
  LOGIN_WINDOW_MS,
  recordLoginFailure,
} from "../../src/server/lib/login-lock";

describe("username login lock", () => {
  it("locks on the fifth failure inside the 15-minute window", () => {
    const start = 1_800_000_000_000;
    let record = null;
    for (let attempt = 0; attempt < LOGIN_FAILURE_LIMIT; attempt += 1) {
      record = recordLoginFailure(record, start + attempt * 1_000);
    }

    expect(record?.failureCount).toBe(5);
    expect(record?.lockedUntil).toBe(start + 4_000 + LOGIN_LOCK_MS);
    expect(isUsernameLocked(record, start + 5_000)).toBe(true);
  });

  it("allows a new window after fifteen minutes and resets the count", () => {
    const previous = { failureCount: 4, windowStartedAt: 1_800_000_000_000, lockedUntil: null };
    const next = recordLoginFailure(previous, previous.windowStartedAt + LOGIN_WINDOW_MS);

    expect(next).toEqual({
      failureCount: 1,
      windowStartedAt: previous.windowStartedAt + LOGIN_WINDOW_MS,
      lockedUntil: null,
    });
  });

  it("unlocks at the exact lock expiry time", () => {
    const now = 1_800_000_000_000;
    const record = { failureCount: 5, windowStartedAt: now - 1_000, lockedUntil: now + LOGIN_LOCK_MS };

    expect(isUsernameLocked(record, now + LOGIN_LOCK_MS - 1)).toBe(true);
    expect(isUsernameLocked(record, now + LOGIN_LOCK_MS)).toBe(false);
  });
});
