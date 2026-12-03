import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { en } from "../../shared/i18n/en";
import { createUlid } from "../../shared/ids";
import { loginAttempts, phaseOneSchema } from "./schema";
import { user } from "./auth-schema";
import { createAuth } from "./auth";
import { isUsernameLocked, LOGIN_FAILURE_LIMIT, LOGIN_LOCK_MS, LOGIN_WINDOW_MS } from "./login-lock";

const LoginBodySchema = z.strictObject({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(256),
});

const AuthPayloadSchema = z.record(z.string(), z.unknown());

export async function login(request: Request, environment: Env): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.clone().json();
  } catch {
    return apiError("invalid_request", 400, en.invalidRequest);
  }

  const parsedBody = LoginBodySchema.safeParse(rawBody);
  if (!parsedBody.success) return apiError("invalid_request", 400, en.invalidRequest);

  const username = parsedBody.data.username.toLowerCase();
  const database = drizzle(environment.DB, { schema: phaseOneSchema });
  const existing = await database.select().from(loginAttempts).where(eq(loginAttempts.username, username)).get();
  const now = Date.now();

  if (isUsernameLocked(existing === undefined ? null : {
    failureCount: existing.failureCount,
    windowStartedAt: existing.windowStartedAt.getTime(),
    lockedUntil: existing.lockedUntil?.getTime() ?? null,
  }, now)) {
    return apiError("too_many_attempts", 429, en.tooManyAttempts);
  }

  const target = new URL(request.url);
  target.pathname = "/api/auth/sign-in/username";
  const authRequest = new Request(target, {
    method: "POST",
    headers: request.headers,
    body: JSON.stringify(parsedBody.data),
  });

  const auth = createAuth(environment);
  const authResponse = await auth.handler(authRequest);
  if (!authResponse.ok) {
    await recordFailure(environment.DB, username, now);
    const status = authResponse.status === 429 ? 429 : 401;
    return status === 429
      ? apiError("too_many_attempts", status, en.tooManyAttempts)
      : apiError("invalid_credentials", status, en.invalidCredentials);
  }

  await database.delete(loginAttempts).where(eq(loginAttempts.username, username)).run();
  const userRow = await database.select().from(user).where(eq(user.username, username)).get();
  if (userRow?.role === "admin") {
    await database.insert(phaseOneSchema.auditLog).values({
      id: createUlid(now),
      actorId: userRow.id,
      action: "auth.login",
      entity: "user",
      details: null,
      createdAt: new Date(now),
    }).run();
  }

  const payload = AuthPayloadSchema.safeParse(await authResponse.json());
  if (!payload.success) return apiError("server_error", 500, en.serverError);
  return new Response(JSON.stringify({ data: payload.data }), {
    status: authResponse.status,
    headers: authResponse.headers,
  });
}

async function recordFailure(
  database: D1Database,
  username: string,
  now: number,
): Promise<void> {
  await database.prepare(
    "INSERT INTO login_attempts (username, failure_count, window_started_at, locked_until, created_at) VALUES (?, 1, ?, NULL, ?) " +
      "ON CONFLICT(username) DO UPDATE SET " +
      "failure_count = CASE WHEN login_attempts.window_started_at <= ? THEN 1 ELSE MIN(login_attempts.failure_count + 1, ?) END, " +
      "window_started_at = CASE WHEN login_attempts.window_started_at <= ? THEN ? ELSE login_attempts.window_started_at END, " +
      "locked_until = CASE WHEN (CASE WHEN login_attempts.window_started_at <= ? THEN 1 ELSE MIN(login_attempts.failure_count + 1, ?) END) >= ? THEN ? ELSE NULL END",
  ).bind(
    username,
    now,
    now,
    now - LOGIN_WINDOW_MS,
    LOGIN_FAILURE_LIMIT,
    now - LOGIN_WINDOW_MS,
    now,
    now - LOGIN_WINDOW_MS,
    LOGIN_FAILURE_LIMIT,
    LOGIN_FAILURE_LIMIT,
    now + LOGIN_LOCK_MS,
  ).run();
}

function apiError(code: string, status: number, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}
