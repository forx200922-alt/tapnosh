import { CARD_CODE_ALPHABET } from "../../../shared/constants";

const CARD_CODE_LENGTH = 8;
const MAX_ACCEPTED_BYTE = Math.floor(256 / CARD_CODE_ALPHABET.length) * CARD_CODE_ALPHABET.length;

export function generateCardCode(): string {
  let code = "";

  while (code.length < CARD_CODE_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(CARD_CODE_LENGTH));
    for (const byte of bytes) {
      if (byte >= MAX_ACCEPTED_BYTE) continue;
      const character = CARD_CODE_ALPHABET[byte % CARD_CODE_ALPHABET.length];
      if (character !== undefined) code += character;
      if (code.length === CARD_CODE_LENGTH) break;
    }
  }

  return code;
}
