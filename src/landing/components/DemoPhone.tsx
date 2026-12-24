import type { LandingIconKey } from "../../shared/schemas/landing";
import { LandingIcon } from "./Icons";
import { UiIcon } from "../../shared/ui-icon";

interface DemoPhoneProps {
  restaurantName: string;
  tagline: string;
  buttons: string[];
  coverKey: string | null;
  logoKey: string | null;
}

const BUTTON_ICONS: LandingIconKey[] = ["utensils", "star", "gamepad", "gift", "wifi", "sparkles"];

export function DemoPhone({ restaurantName, tagline, buttons, coverKey, logoKey }: DemoPhoneProps) {
  const initial = restaurantName.trim().charAt(0).toUpperCase() || "Z";

  return (
    <div class="story-phone" data-story-phone aria-hidden="true">
      <div class="story-phone-notch" />
      <div class="story-phone-screen">
        <div
          class="demo-cover"
          style={
            coverKey
              ? { backgroundImage: `url(/img/${coverKey})`, backgroundSize: "cover", backgroundPosition: "center" }
              : undefined
          }
        >
          <span class="demo-cover-badge">Demo table</span>
          <div class="demo-logo-circle">
            {logoKey ? (
              <img src={`/img/${logoKey}`} alt="" width="48" height="48" />
            ) : (
              <span>{initial}</span>
            )}
          </div>
        </div>

        <div class="demo-body">
          <p class="demo-name">{restaurantName}</p>
          <p class="demo-tagline">{tagline}</p>

          <div class="demo-socials">
            <span class="demo-social-dot"><UiIcon name="phone" size={12} /></span>
            <span class="demo-social-dot"><UiIcon name="map-pin" size={12} /></span>
            <span class="demo-social-dot"><UiIcon name="message-circle" size={12} /></span>
          </div>

          <div class="demo-buttons" data-demo-buttons>
            {buttons.map((label, index) => (
              <div
                key={`${label}-${index}`}
                class={`demo-btn ${index === 1 ? "demo-btn-accent" : ""}`}
                data-demo-btn
              >
                <span class="demo-btn-icon">
                  <LandingIcon kind={BUTTON_ICONS[index % BUTTON_ICONS.length] ?? "utensils"} size={15} />
                </span>
                <span class="demo-btn-label">{label}</span>
                <span class="demo-btn-chevron"><UiIcon name="chevron-right" size={14} /></span>
              </div>
            ))}
          </div>

          <p class="demo-powered">Powered by Tapnosh</p>
        </div>
      </div>
    </div>
  );
}
