# Tapnosh Colours

Exact brand colours, how to use them, and ready-to-paste code. Save this file as `docs/COLOURS.md`. It replaces every colour estimate in `SPEC.md` and `DESIGN.md`. If another document disagrees with this file about a colour value, this file wins.

## 1. Where the values come from

I read the pixels of your logo file (`tapnosh-logo.png`, 2400 x 862, transparent background). The logo uses exactly three colours, and these are their real values:

| Name | Hex | Where it appears in the logo |
|---|---|---|
| **Navy** | `#0E1A2B` | The rounded square behind the icon, and the letters "tap" |
| **Gold** | `#D99A2B` | The letters "nosh" and the ring in the "o" |
| **Gold light** | `#F0B54A` | The fork, the two dots and the signal waves in the icon |

My earlier estimates were very close (navy `#0F1B2B`, light gold `#F0B54D`) but not exact. Use the values above.

Note that your logo already uses two golds: the lighter one in the icon and the deeper one in the wordmark. That is fine and I recommend keeping it. On the dark navy tile the lighter gold glows; on a white page the deeper gold has more body. In the product they are two named colours with two jobs (section 2).

Everything else in this file (white, cream, greys, status colours) is a supporting colour chosen to go with the three logo colours. It is not in your logo.

## 2. Brand palette and jobs

| Token | Hex | Job |
|---|---|---|
| `navy` | `#0E1A2B` | Sidebar, dark screens, text on light backgrounds, the logo tile |
| `gold` | `#D99A2B` | Actions: main buttons, selected states, active menu item, links on dark |
| `gold-light` | `#F0B54A` | Highlights, icon accents, selected chips, the gold band on the redeem screen |
| `white` | `#FFFFFF` | Cards, fields, text on navy |
| `cream` | `#FAF7F0` | Panel and Admin page background (a warm white that sits well with gold) |
| `ink-muted` | `#5B6573` | Secondary text |
| `line` | `#E4E0D6` | Borders and dividers |

Proportion on any screen: about 60 percent calm background (white, cream or navy), 30 percent surfaces and text, 10 percent gold.

## 3. Status colours

Status chips use a dark text colour on a light tint, with a word and an icon. These values are tuned so the text passes 4.5:1 contrast. (They replace the earlier values, whose text colours were too light.)

| Status | Text | Tint (chip background) | Where used |
|---|---|---|---|
| Success (paid, active, open, correct) | `#17794E` | `#E3F3EA` | Active, Open now, Correct |
| Warning (unpaid, attention) | `#9A5B00` | `#FDF0D8` | Unpaid, Expires soon |
| Danger (paused, delete, wrong) | `#B03225` | `#FBE4E1` | Paused, Delete, Wrong |
| Trial | `#0E1A2B` | `#F0B54A` | In trial |
| Neutral (cancelled, disabled) | `#5B6573` | `#E7E8EA` | Cancelled |

## 4. Scales

Tints made by mixing the brand colour with white, for borders, hover states and soft surfaces.

**Navy**

| Step | Hex |
|---|---|
| navy-900 (brand) | `#0E1A2B` |
| navy-800 | `#263140` |
| navy-700 | `#3E4855` |
| navy-600 | `#565F6B` |
| navy-500 | `#868C95` |
| navy-300 | `#B7BABF` |
| navy-200 | `#CFD1D5` |
| navy-100 | `#E7E8EA` |
| navy-50 | `#F3F4F4` |

**Raised surfaces on navy** (for cards on dark screens): `#1C2838`, `#263140`, `#303A49`.

**Gold**

| Step | Hex |
|---|---|
| gold-700 | `#986C1E` |
| gold-600 | `#AE7B22` |
| gold-500 (brand) | `#D99A2B` |
| gold-300 | `#E8C280` |
| gold-200 | `#F0D7AA` |
| gold-100 | `#F7EBD5` |
| gold-50 | `#FBF5EA` |

`gold-light` `#F0B54A` is the second brand gold and sits next to gold-500 in the scale.

Pressed states: darken a fill by 10 percent (gold becomes `#C38B27`).

## 5. Contrast (measured)

WCAG needs at least 4.5:1 for normal text and 3:1 for large text and icons.

| Colour on colour | Ratio | Verdict |
|---|---|---|
| Gold `#D99A2B` on navy | 7.17 | Pass |
| Gold light `#F0B54A` on navy | 9.50 | Pass |
| Navy on gold | 7.17 | Pass (use this for button labels) |
| Navy on gold light | 9.50 | Pass |
| White on navy | 17.48 | Pass |
| Navy on white | 17.48 | Pass |
| Navy on cream | 16.34 | Pass |
| Ink-muted on white | 5.91 | Pass |
| Ink-muted on cream | 5.52 | Pass |
| **Gold on white** | **2.44** | **Fail for text** |
| **Gold on cream** | **2.28** | **Fail for text** |
| **Gold light on white** | **1.84** | **Fail for text** |
| Success text on its tint | 4.71 | Pass |
| Warning text on its tint | 4.81 | Pass |
| Danger text on its tint | 5.19 | Pass |

### The rules that follow

1. **Never put gold text on white or cream.** Gold works on white or cream only as a fill, a line or an icon, with navy text on top of it.
2. Gold and gold light as text are allowed on navy or other dark backgrounds.
3. Button labels on a gold button are navy.
4. Body text on light backgrounds is navy. Secondary text is `ink-muted`.
5. Status is never shown by colour alone: always a word, and where it helps an icon.

## 6. Logo on different backgrounds

Your logo file has a transparent background and a navy "tap". That works on white and cream. For other backgrounds:

| Background | Use |
|---|---|
| White or cream | The logo as it is |
| Navy or any dark colour | A reversed logo: "tap" in white `#FFFFFF`, "nosh" stays gold. The navy tile would disappear into a navy background, so use the gold icon (fork and waves) without the tile |
| Gold or photo | The one-colour version in navy only |
| Favicon, app icon, social avatar | The navy tile with the icon, no wordmark |

Keep clear space around the logo equal to the height of the "o" ring. Never recolour, stretch or add effects. Get these versions made as SVG files before printing the cards.

## 7. Restaurant themes (diner page)

Each restaurant chooses three colours: background, button and accent. The defaults, when nothing is chosen, are the Tapnosh palette:

| Setting | Default |
|---|---|
| Background | `#0E1A2B` |
| Button | `#D99A2B` |
| Accent | `#F0B54A` |

Everything else is derived by the rules in `DESIGN.md` section 5.3 (surface, text, button text, muted text, border), and saving is blocked when contrast is below 3:1.

## 8. Code to paste

### CSS variables

```css
:root {
  /* brand (sampled from the logo) */
  --navy: #0E1A2B;
  --gold: #D99A2B;
  --gold-light: #F0B54A;

  /* supporting */
  --white: #FFFFFF;
  --cream: #FAF7F0;
  --ink-muted: #5B6573;
  --line: #E4E0D6;

  /* status: text and tint */
  --success: #17794E;  --success-tint: #E3F3EA;
  --warning: #9A5B00;  --warning-tint: #FDF0D8;
  --danger:  #B03225;  --danger-tint:  #FBE4E1;
  --neutral: #5B6573;  --neutral-tint: #E7E8EA;
}
```

### Tailwind (`tailwind.config`)

```ts
export default {
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#0E1A2B',
          800: '#263140', 700: '#3E4855', 600: '#565F6B', 500: '#868C95',
          300: '#B7BABF', 200: '#CFD1D5', 100: '#E7E8EA', 50: '#F3F4F4',
        },
        gold: {
          DEFAULT: '#D99A2B',
          light: '#F0B54A',
          700: '#986C1E', 600: '#AE7B22', 300: '#E8C280',
          200: '#F0D7AA', 100: '#F7EBD5', 50: '#FBF5EA',
        },
        cream: '#FAF7F0',
        line: '#E4E0D6',
        'ink-muted': '#5B6573',
        success: { DEFAULT: '#17794E', tint: '#E3F3EA' },
        warning: { DEFAULT: '#9A5B00', tint: '#FDF0D8' },
        danger:  { DEFAULT: '#B03225', tint: '#FBE4E1' },
      },
    },
  },
};
```

### Shared constants (`src/shared/brand.ts`)

```ts
export const BRAND = {
  navy: '#0E1A2B',
  gold: '#D99A2B',
  goldLight: '#F0B54A',
  white: '#FFFFFF',
  cream: '#FAF7F0',
  inkMuted: '#5B6573',
  line: '#E4E0D6',
} as const;

export const DEFAULT_THEME = {
  background: BRAND.navy,
  button: BRAND.gold,
  accent: BRAND.goldLight,
} as const;
```

The agent MUST use these tokens and never type a hex value inside a component.
