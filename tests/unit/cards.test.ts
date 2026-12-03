import { describe, expect, it } from "vitest";
import { CARD_CODE_ALPHABET } from "../../src/shared/constants";
import { generateCardCode } from "../../src/server/admin/cards/codes";
import {
  decryptChipPassword,
  encryptChipPassword,
  generateChipPassword,
} from "../../src/server/admin/cards/crypto";

const testKey = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));

describe("card code generation", () => {
  it("generates eight characters without look-alikes", () => {
    const code = generateCardCode();

    expect(code).toHaveLength(8);
    expect([...code].every((character) => CARD_CODE_ALPHABET.includes(character))).toBe(true);
    expect(/[0O1lI]/u.test(code)).toBe(false);
  });

  it("generates an eight-character hexadecimal chip password", () => {
    expect(generateChipPassword()).toMatch(/^[0-9a-f]{8}$/u);
  });
});

describe("chip password encryption", () => {
  it("round trips with AES-GCM and a fresh IV", async () => {
    const first = await encryptChipPassword("a1b2c3d4", testKey);
    const second = await encryptChipPassword("a1b2c3d4", testKey);

    expect(first).not.toBe(second);
    expect(await decryptChipPassword(first, testKey)).toBe("a1b2c3d4");
  });

  it("rejects ciphertext modified after encryption", async () => {
    const encrypted = await encryptChipPassword("a1b2c3d4", testKey);
    const [version, iv, ciphertext] = encrypted.split(".");
    if (version === undefined || iv === undefined || ciphertext === undefined) throw new Error("Test envelope missing");
    const altered = `${version}.${iv}.${ciphertext.slice(0, -1)}${ciphertext.endsWith("A") ? "B" : "A"}`;

    await expect(decryptChipPassword(altered, testKey)).rejects.toThrow();
  });
});
