import { afterEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { websiteRoutes } from "../../src/server/admin/website";
import { publicImages } from "../../src/server/public/images";
import { panelUploadRoutes } from "../../src/server/panel/upload-routes";
import type { PanelActor } from "../../src/server/panel/access";
import { createD1Harness } from "../helpers/d1";
import { IMAGE_LIMITS } from "../../src/shared/constants";

const ID = "01J00000000000000000000002";
function webp(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(30); bytes.set([82, 73, 70, 70, 22, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 88, 10, 0, 0, 0]);
  const write24 = (offset: number, value: number) => { bytes[offset] = value & 255; bytes[offset + 1] = (value >> 8) & 255; bytes[offset + 2] = (value >> 16) & 255; };
  write24(24, width - 1); write24(27, height - 1); return bytes;
}
const harnesses: ReturnType<typeof createD1Harness>[] = [];
afterEach(() => { harnesses.splice(0).forEach(({ sql }) => sql.close()); });
function setup() {
  const harness = createD1Harness(); harnesses.push(harness);
  harness.sql.exec(`INSERT INTO accounts (id,business_name,owner_name,owner_phone,plan,status,trial_ends_at,started_at,created_at) VALUES ('a','Test','Test','03000000000','monthly','trial','2099-01-01',1,1);
    INSERT INTO restaurants (id,account_id,name,slug,created_at) VALUES ('${ID}','a','Test','test',1);`);
  const objects = new Map<string, Uint8Array>();
  const bucket = {
    put: vi.fn(async (key: string, bytes: Uint8Array) => { objects.set(key, bytes); }),
    delete: vi.fn(async (key: string) => { objects.delete(key); }),
    get: vi.fn(async (key: string) => {
      const bytes = objects.get(key);
      return bytes ? { key, body: new Blob([new Uint8Array(bytes)]).stream(), httpEtag: '"test"', size: bytes.length, writeHttpMetadata(headers: Headers) { headers.set("content-type", "image/webp"); } } : null;
    }),
  } as unknown as R2Bucket;
  const app = new Hono<{ Bindings: Env }>();
  app.route("/api/admin", websiteRoutes); app.route("/img", publicImages);
  const env = { DB: harness.database, MEDIA: bucket } as Env;
  async function upload(bytes: Uint8Array | undefined = undefined, type = "image/webp", kind = "logo") {
    const image = bytes ?? webp(kind === "cover" ? 1600 : 512, kind === "cover" ? 600 : 512);
    const body = new FormData(); body.set("restaurant_id", ID); body.set("kind", kind); body.set("image", new File([new Uint8Array(image)], "photo.webp", { type }));
    return app.request("/api/admin/uploads", { method: "POST", body }, env);
  }
  return { ...harness, app, env, bucket, objects, upload };
}
describe("branding upload and image route", () => {
  it.each(["logo", "cover"])("serves a %s uploaded by its restaurant owner", async (kind) => {
    const ctx = setup();
    const app = new Hono<{ Bindings: Env; Variables: { actor: PanelActor } }>();
    app.use("*", async (context, next) => {
      context.set("actor", { id: "owner", role: "owner", accountId: "a", mustChangePassword: false });
      await next();
    });
    app.route("/api/panel/uploads", panelUploadRoutes);
    app.route("/img", publicImages);
    const body = new FormData();
    body.set("restaurant_id", ID); body.set("kind", kind);
    const bytes = webp(kind === "cover" ? 1600 : 512, kind === "cover" ? 600 : 512);
    body.set("image", new File([new Uint8Array(bytes)], "photo.webp", { type: "image/webp" }));
    const response = await app.request("/api/panel/uploads", { method: "POST", body }, ctx.env);
    expect(response.status).toBe(201);
    const { data } = await response.json() as { data: { key: string } };
    const image = await app.request(`/img/${data.key}`, {}, ctx.env);
    expect(image.status).toBe(200);
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(bytes);
  });
  it.each(["logo", "cover"])("stores and serves %s, removes its previous object", async (kind) => {
    const ctx = setup();
    const first = await ctx.upload(undefined, "image/webp", kind);
    expect(first.status).toBe(201);
    const { data } = await first.json() as { data: { key: string } };
    const image = await ctx.app.request(`/img/${data.key}`, {}, ctx.env);
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/webp");
    expect(image.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(webp(kind === "cover" ? 1600 : 512, kind === "cover" ? 600 : 512));
    expect((await ctx.upload(undefined, "image/webp", kind)).status).toBe(201);
    expect(ctx.objects.has(data.key)).toBe(false);
  });
  it("rejects a wrong type without writing storage", async () => {
    const ctx = setup(); expect((await ctx.upload(new TextEncoder().encode("not an image"), "image/png")).status).toBe(400);
    expect(ctx.bucket.put).not.toHaveBeenCalled();
  });
  it("rejects an oversized compressed file without writing storage", async () => {
    const ctx = setup(); expect((await ctx.upload(new Uint8Array(IMAGE_LIMITS.compressedBytes + 1))).status).toBe(413);
    expect(ctx.bucket.put).not.toHaveBeenCalled();
  });
  it("stores and serves a logo through the existing D1 fallback when MEDIA is not bound", async () => {
    const ctx = setup();
    const response = await ctx.app.request("/api/admin/uploads", { method: "POST", body: await makeLogoForm() }, { DB: ctx.database } as Env);
    expect(response.status).toBe(201);
    const { data } = await response.json() as { data: { key: string } };
    const served = await ctx.app.request(`/img/${data.key}`, {}, { DB: ctx.database } as Env);
    expect(served.status).toBe(200);
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(webp(512, 512));
    expect(ctx.bucket.put).not.toHaveBeenCalled();
  });
});

async function makeLogoForm(): Promise<FormData> {
  const body = new FormData(); body.set("restaurant_id", ID); body.set("kind", "logo"); body.set("image", new File([new Uint8Array(webp(512, 512))], "photo.webp", { type: "image/webp" })); return body;
}
