const ULID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const MAX_TIMESTAMP = 0xffffffffffff;

function encodeBase32(value: bigint, length: number): string {
  let remaining = value;
  let result = "";
  for (let index = 0; index < length; index += 1) {
    result = ULID_ALPHABET[Number(remaining & 31n)] + result;
    remaining >>= 5n;
  }
  return result;
}

/** Creates a 26-character ULID using the supplied UTC epoch milliseconds. */
export function createUlid(timestamp = Date.now()): string {
  if (!Number.isSafeInteger(timestamp) || timestamp < 0 || timestamp > MAX_TIMESTAMP) {
    throw new RangeError("timestamp is outside the ULID range");
  }

  const random = crypto.getRandomValues(new Uint8Array(10));
  let randomValue = 0n;
  for (const byte of random) randomValue = (randomValue << 8n) | BigInt(byte);
  return `${encodeBase32(BigInt(timestamp), 10)}${encodeBase32(randomValue, 16)}`;
}
