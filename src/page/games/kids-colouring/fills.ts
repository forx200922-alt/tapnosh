import { COLOURING_SPECIAL_FILLS } from "../../../shared/constants";

const definitions = `<svg xmlns="http://www.w3.org/2000/svg"><defs>
<linearGradient id="colour-rainbow" x1="0" y1="0" x2="600" y2="0" gradientUnits="userSpaceOnUse"><stop stop-color="#D94A4A"/><stop offset=".2" stop-color="#F7C947"/><stop offset=".4" stop-color="#85B955"/><stop offset=".6" stop-color="#478FBF"/><stop offset=".8" stop-color="#6557B5"/><stop offset="1" stop-color="#B46AAF"/></linearGradient>
<linearGradient id="colour-sunset" x2="0" y2="1"><stop stop-color="#F7C947"/><stop offset=".5" stop-color="#E88535"/><stop offset="1" stop-color="#D94A4A"/></linearGradient>
<linearGradient id="colour-ocean" x2="0" y2="1"><stop stop-color="#7ACDBB"/><stop offset="1" stop-color="#3E5A8F"/></linearGradient>
<linearGradient id="colour-candy" x2="1" y2="1"><stop stop-color="#F39BA4"/><stop offset=".5" stop-color="#D7A4D3"/><stop offset="1" stop-color="#8BC4E9"/></linearGradient>
<pattern id="colour-sparkle" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#F8E58A"/><circle cx="6" cy="7" r="2" fill="#ffffff"/><circle cx="18" cy="17" r="2" fill="#ffffff"/></pattern>
<pattern id="colour-stripes" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#F39BA4"/><path d="M0 20L20 0" stroke="#ffffff" stroke-width="6"/></pattern>
<pattern id="colour-dots" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#8BC4E9"/><circle cx="12" cy="12" r="5" fill="#ffffff"/></pattern>
<pattern id="colour-stars" width="36" height="36" patternUnits="userSpaceOnUse"><rect width="36" height="36" fill="#6557B5"/><path d="M18 5L21 14L30 14L23 20L26 29L18 23L10 29L13 20L6 14L15 14Z" fill="#F8E58A"/></pattern>
<pattern id="colour-hearts" width="34" height="34" patternUnits="userSpaceOnUse"><rect width="34" height="34" fill="#F39BA4"/><path d="M17 26L7 17Q3 10 9 8Q14 7 17 12Q20 7 25 8Q31 10 27 17Z" fill="#ffffff"/></pattern>
</defs></svg>`;

export function appendFillDefinitions(svg: SVGSVGElement): void {
  if (svg.querySelector("#colour-rainbow")) return;
  const parsed = new DOMParser().parseFromString(definitions, "image/svg+xml");
  const defs = parsed.querySelector("defs");
  if (defs) svg.insertBefore(svg.ownerDocument.importNode(defs, true), svg.firstChild);
}

export function svgFill(fill: string): string {
  return (COLOURING_SPECIAL_FILLS as readonly string[]).includes(fill) ? `url(#colour-${fill})` : fill;
}

export function mixedColour(hue: number, lightness: number): string {
  const h = ((Math.round(hue) % 360) + 360) % 360;
  const l = Math.max(0, Math.min(100, Math.round(lightness))) / 100;
  const saturation = 0.8;
  const chroma = (1 - Math.abs(2 * l - 1)) * saturation;
  const segment = h / 60;
  const second = chroma * (1 - Math.abs(segment % 2 - 1));
  const [red, green, blue] = segment < 1 ? [chroma, second, 0] : segment < 2 ? [second, chroma, 0] : segment < 3 ? [0, chroma, second]
    : segment < 4 ? [0, second, chroma] : segment < 5 ? [second, 0, chroma] : [chroma, 0, second];
  const offset = l - chroma / 2;
  return `#${[red, green, blue].map((channel) => Math.round((channel + offset) * 255).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}
