import { describe, expect, it } from "vitest";
import { extractCoordinates, WebsiteUpdateSchema } from "../../src/shared/website";

describe("website data validation", () => {
  it("parses coordinate pairs from maps links without exposing values to errors", () => {
    expect(extractCoordinates("https://www.google.com/maps?q=33.123,73.456")).toEqual({ lat: 33.123, lng: 73.456 });
    expect(extractCoordinates("-91, 0")).toBeNull();
    expect(extractCoordinates("https://maps.app.goo.gl/example")).toBeNull();
  });

  it("requires secure URLs and six digit hex colors", () => {
    expect(WebsiteUpdateSchema.shape.theme.safeParse({ background: "#fff", button: "#D99A2B", accent: "#F0B54A" }).success).toBe(false);
    expect(WebsiteUpdateSchema.shape.social.safeParse([{ platform: "website", url: "http://example.com" }]).success).toBe(false);
  });

  it("accepts cover zoom only within the editor limits", () => {
    expect(WebsiteUpdateSchema.shape.cover_zoom.safeParse(1).success).toBe(true);
    expect(WebsiteUpdateSchema.shape.cover_zoom.safeParse(3).success).toBe(true);
    expect(WebsiteUpdateSchema.shape.cover_zoom.safeParse(3.1).success).toBe(false);
  });
});
