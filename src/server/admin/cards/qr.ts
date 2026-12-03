import { Byte, Encoder } from "@nuintun/qrcode";

export function qrSvg(value: string): string {
  if (value.length === 0 || value.length > 512) throw new RangeError("QR content length is invalid");
  const code = new Encoder({ level: "M" }).encode(new Byte(value));
  const quiet = 4;
  const size = code.size + quiet * 2;
  const paths: string[] = [];
  for (let y = 0; y < code.size; y += 1) {
    for (let x = 0; x < code.size; x += 1) {
      if (code.get(x, y) === 1) paths.push(`M${x + quiet} ${y + quiet}h1v1h-1z`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="QR code"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path fill="#000" d="${paths.join("")}"/></svg>`;
}
