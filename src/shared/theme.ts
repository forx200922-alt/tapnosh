export type RestaurantTheme = { background: string; button: string; accent: string };
export type DerivedTheme = RestaurantTheme & { surface: string; text: string; buttonText: string; mutedText: string };

export type ThemeContrast = {
  backgroundRatio: number;
  buttonRatio: number;
  warning: boolean;
  canSave: boolean;
};

export const DEFAULT_RESTAURANT_THEME: RestaurantTheme = {
  background: "#0E1A2B",
  button: "#D99A2B",
  accent: "#F0B54A",
};

export function themeContrast(theme: RestaurantTheme): ThemeContrast {
  const backgroundRatio = bestTextContrast(theme.background);
  const buttonRatio = bestTextContrast(theme.button);
  return {
    backgroundRatio,
    buttonRatio,
    warning: backgroundRatio < 4.5 || buttonRatio < 4.5,
    canSave: backgroundRatio >= 3 && buttonRatio >= 3,
  };
}

export function deriveTheme(theme: RestaurantTheme): DerivedTheme {
  const text = bestTextColor(theme.background);
  return {
    ...theme,
    surface: adjustColor(theme.background, isLight(theme.background) ? -0.06 : 0.06),
    text,
    buttonText: bestTextColor(theme.button),
    mutedText: text,
  };
}

export function contrastRatio(first: string, second: string): number {
  const firstLuminance = luminance(first);
  const secondLuminance = luminance(second);
  return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05);
}

function bestTextContrast(background: string): number {
  return Math.max(contrastRatio(background, "#000000"), contrastRatio(background, "#FFFFFF"));
}

function bestTextColor(background: string): string {
  return contrastRatio(background, "#000000") >= contrastRatio(background, "#FFFFFF") ? "#000000" : "#FFFFFF";
}

function luminance(hex: string): number {
  const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/iu.exec(hex);
  if (!match) throw new RangeError("theme colors must use six digit hex values");
  const channel = (value: string): number => {
    const srgb = Number.parseInt(value, 16) / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(match[1]!) + 0.7152 * channel(match[2]!) + 0.0722 * channel(match[3]!);
}

function isLight(hex: string): boolean {
  return luminance(hex) > 0.179;
}

function adjustColor(hex: string, amount: number): string {
  const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/iu.exec(hex);
  if (!match) throw new RangeError("theme colors must use six digit hex values");
  const channels = match.slice(1).map((part) => {
    const value = Number.parseInt(part!, 16);
    const adjusted = amount > 0 ? value + (255 - value) * amount : value * (1 + amount);
    return Math.round(adjusted).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`.toUpperCase();
}
