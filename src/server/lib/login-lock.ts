export const LOGIN_FAILURE_LIMIT = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_LOCK_MS = 15 * 60 * 1000;

export type LoginLockRecord = {
  failureCount: number;
  windowStartedAt: number;
  lockedUntil: number | null;
};

export function isUsernameLocked(record: LoginLockRecord | null, now: number): boolean {
  return record?.lockedUntil !== null && record?.lockedUntil !== undefined && now < record.lockedUntil;
}

export function recordLoginFailure(record: LoginLockRecord | null, now: number): LoginLockRecord {
  if (record === null || now - record.windowStartedAt >= LOGIN_WINDOW_MS) {
    return { failureCount: 1, windowStartedAt: now, lockedUntil: null };
  }

  const failureCount = Math.min(LOGIN_FAILURE_LIMIT, record.failureCount + 1);
  return {
    failureCount,
    windowStartedAt: record.windowStartedAt,
    lockedUntil: failureCount === LOGIN_FAILURE_LIMIT ? now + LOGIN_LOCK_MS : null,
  };
}
