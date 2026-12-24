import { LandingIcon } from "./Icons";

interface TapnoshCardProps {
  tagline: string;
  tableLabel: string;
  mode?: "blank" | "branded" | "flip";
}

/**
 * Decorative non-scannable placeholder QR graphic for the Tapnosh card showcase.
 * Intentionally NOT a valid/scannable QR matrix.
 */
function PlaceholderQrGraphic() {
  return (
    <div class="nfc-qr-box" aria-hidden="true">
      <svg
        class="card-qr-placeholder"
        width="54"
        height="54"
        viewBox="0 0 56 56"
        fill="none"
      >
        <rect width="56" height="56" rx="4" fill="#FFFFFF" />
        <rect x="4" y="4" width="14" height="14" rx="2" stroke="#0E1A2B" stroke-width="3" />
        <rect x="8.5" y="8.5" width="5" height="5" fill="#0E1A2B" />
        <rect x="38" y="4" width="14" height="14" rx="2" stroke="#0E1A2B" stroke-width="3" />
        <rect x="42.5" y="8.5" width="5" height="5" fill="#0E1A2B" />
        <rect x="4" y="38" width="14" height="14" rx="2" stroke="#0E1A2B" stroke-width="3" />
        <rect x="8.5" y="42.5" width="5" height="5" fill="#0E1A2B" />
        <rect x="24" y="6" width="5" height="5" fill="#0E1A2B" />
        <rect x="24" y="15" width="5" height="5" fill="#0E1A2B" />
        <rect x="6" y="24" width="5" height="5" fill="#0E1A2B" />
        <rect x="15" y="24" width="5" height="5" fill="#0E1A2B" />
        <rect x="25" y="25" width="6" height="6" fill="#0E1A2B" />
        <rect x="36" y="24" width="5" height="5" fill="#0E1A2B" />
        <rect x="46" y="24" width="5" height="5" fill="#0E1A2B" />
        <rect x="24" y="36" width="5" height="5" fill="#0E1A2B" />
        <rect x="36" y="36" width="5" height="5" fill="#0E1A2B" />
        <rect x="46" y="36" width="5" height="5" fill="#0E1A2B" />
        <rect x="24" y="46" width="5" height="5" fill="#0E1A2B" />
        <rect x="36" y="46" width="15" height="5" fill="#0E1A2B" />
      </svg>
      <span class="nfc-qr-caption">NO NFC?</span>
      <strong class="nfc-qr-scan">SCAN ME</strong>
    </div>
  );
}

function splitTagline(tagline: string): [string, string] {
  if (tagline.includes("/")) {
    const [first = "", ...rest] = tagline.split("/");
    return [first.trim(), rest.join("/").trim()];
  }
  const words = tagline.trim().split(/\s+/);
  if (words.length >= 2) {
    return [words[0] ?? "", words.slice(1).join(" ")];
  }
  return [tagline, ""];
}

function splitTableLabel(tableLabel: string): [string, string] {
  const match = tableLabel.trim().match(/^(.*?)(\d+)$/);
  if (match) {
    return [(match[1] ?? "").trim() || "Table No.", match[2] ?? ""];
  }
  return ["Table No.", tableLabel.trim()];
}

export function TapnoshCard({ tagline, tableLabel, mode = "flip" }: TapnoshCardProps) {
  const [line1, line2] = splitTagline(tagline);
  const [tablePrefix, tableNum] = splitTableLabel(tableLabel);

  return (
    <div class={`nfc-card-3d nfc-card-mode-${mode}`} data-story-card>
      <div class="nfc-card-face nfc-card-blank" aria-hidden={mode === "branded"}>
        <div class="nfc-card-sheen" aria-hidden="true" />
        <div class="nfc-blank-waves">
          <LandingIcon kind="wifi" size={38} />
        </div>
      </div>

      <div class="nfc-card-face nfc-card-branded" aria-hidden={mode === "blank"}>
        <div class="nfc-card-sheen" aria-hidden="true" />
        <div class="nfc-card-top">
          <div class="nfc-card-brand">
            <span class="nfc-card-powered">Powered by</span>
            <img src="/landing/brand/tapnosh-logo-reversed.svg" alt="Tapnosh" width="96" height="34" />
          </div>
          <div class="nfc-card-table-block">
            <span class="nfc-card-table-label">{tablePrefix}</span>
            <strong class="nfc-card-table-num">{tableNum}</strong>
          </div>
        </div>

        <div class="nfc-card-main">
          <p class="nfc-card-tagline">
            <span class="nfc-tagline-top">{line1}</span>
            {line2 && <span class="nfc-tagline-accent">{line2}</span>}
          </p>

          <div class="nfc-card-tap-zone" aria-hidden="true">
            <span class="nfc-tap-ripple nfc-tap-ripple-1" />
            <span class="nfc-tap-ripple nfc-tap-ripple-2" />
            <span class="nfc-tap-ripple nfc-tap-ripple-3" />
            <svg class="nfc-tap-arc-svg" viewBox="0 0 120 120" width="98" height="98">
              <defs>
                <path id="tap-top-arc" d="M 18,60 A 42,42 0 1,1 102,60" />
                <path id="tap-bottom-arc" d="M 16,62 A 44,44 0 0,0 104,62" />
              </defs>
              <circle cx="60" cy="60" r="31" fill="none" stroke="#F0B54A" stroke-width="5" />
              <circle cx="13" cy="60" r="2.2" fill="#F0B54A" />
              <circle cx="107" cy="60" r="2.2" fill="#F0B54A" />
              <text fill="#F0B54A" font-size="7.4" font-weight="700" letter-spacing="0.6">
                <textPath href="#tap-top-arc" startOffset="50%" text-anchor="middle">
                  TAP YOUR PHONE HERE
                </textPath>
              </text>
              <text fill="#F0B54A" font-size="6.8" font-weight="700" letter-spacing="0.5">
                <textPath href="#tap-bottom-arc" startOffset="50%" text-anchor="middle">
                  MENU · OFFERS · GAMES
                </textPath>
              </text>
            </svg>
            <span class="nfc-tap-waves-inner">
              <LandingIcon kind="wifi" size={26} />
            </span>
          </div>

          <PlaceholderQrGraphic />
        </div>
      </div>
    </div>
  );
}
