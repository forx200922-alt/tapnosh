import { Hono, type MiddlewareHandler } from "hono";
import { en } from "../../shared/i18n/en";
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { authSchema, user } from "../lib/auth-schema";
import { createAuth } from "../lib/auth";
import { accountRoutes } from "./accounts/routes";
import { adminRoutes } from "./routes";
import { websiteRoutes } from "./website";
import { adminSettingsRoutes } from "./settings";
import { adminLandingRoutes } from "./landing";
import { adminSupportRoutes } from "./support";
import { adminRiddleRoutes } from "./riddles";
import { adminCartoonRoutes } from "./cartoons";

export type AdminActor = {
  id: string;
  role: "admin";
  accountId: string | null;
  mustChangePassword: boolean;
};

type AdminApiEnvironment = {
  Bindings: Env;
  Variables: { actor: AdminActor };
};

const sameOriginMutation: MiddlewareHandler<AdminApiEnvironment> = async (context, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(context.req.method)) return next();

  const origin = context.req.header("origin");
  const configuredBase = context.env.BASE_URL;
  if (origin === undefined || configuredBase === undefined || origin !== new URL(configuredBase).origin) {
    return apiError("forbidden", 403, en.forbidden);
  }

  return next();
};

export const adminApi = new Hono<AdminApiEnvironment>();

adminApi.use("*", async (context, next) => {
  const auth = createAuth(context.env);
  const session = await auth.api.getSession({ headers: context.req.raw.headers });
  if (session === null) return apiError("unauthorized", 401, en.unauthorized);

  const db = drizzle(context.env.DB, { schema: authSchema });
  const userRow = await db.select({
    id: user.id,
    role: user.role,
    accountId: user.accountId,
    mustChangePassword: user.mustChangePassword,
  }).from(user).where(eq(user.id, session.user.id)).get();
  if (userRow === undefined) return apiError("unauthorized", 401, en.unauthorized);
  if (userRow.role !== "admin") return apiError("forbidden", 403, en.forbidden);

  const actor: AdminActor = {
    id: userRow.id,
    role: "admin",
    accountId: userRow.accountId,
    mustChangePassword: userRow.mustChangePassword,
  };
  context.set("actor", actor);
  return next();
});

adminApi.use("*", sameOriginMutation);

adminApi.route("/accounts", accountRoutes);
adminApi.route("/settings", adminSettingsRoutes);
adminApi.route("/support", adminSupportRoutes);
adminApi.route("/", adminRiddleRoutes);
adminApi.route("/", adminCartoonRoutes);
adminApi.route("/", adminRoutes);
adminApi.route("/", websiteRoutes);
adminApi.route("/", adminLandingRoutes);

adminApi.get("/session", (context) => {
  const actor = context.get("actor");
  const response = SessionResponseSchema.parse({
    data: { id: actor.id, role: actor.role, mustChangePassword: actor.mustChangePassword },
  });
  return context.json(response);
});

const SessionResponseSchema = z.object({
  data: z.object({
    id: z.string(),
    role: z.literal("admin"),
    mustChangePassword: z.boolean(),
  }),
});

function apiError(code: string, status: number, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}
