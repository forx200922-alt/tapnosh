# Tapnosh Design Guide

Written by your UI/UX designer. This document explains what the product looks like, and just as important, why. If you are an AI agent building from this file, treat every rule as a decision already made, and read the reasons so that when a situation is not covered, you can decide the way I would.

If this guide disagrees with `SPEC.md` about a measurement, this guide wins for appearance, and you must say so in your report so the spec can be corrected.

---

## 1. The design in one paragraph

Tapnosh is a small, quick, friendly thing that sits on a restaurant table. Nobody opens it to admire it. They open it with one hand, in a noisy room, while waiting for food, and they will leave within seconds if it is slow or confusing. So the design is calm, warm and fast: deep navy and gold from the logo, large touch targets, plain words, and almost no decoration. The one memorable thing is a ripple of rings, taken from the logo's "o", that plays when the card is tapped. Everything else stays quiet so the restaurant's own food and brand are the stars.

## 2. Who we design for

**The diner.** Phone in one hand, often a drink in the other. Bright or dim light. Weak restaurant Wi-Fi. Attention of 20 to 90 seconds at a time, repeated. They are not loyal to us; they just want the menu, the Wi-Fi password, something to do while waiting. Design consequence: big targets, thumb-reachable actions, instant response, no sign-ups, nothing that needs reading.

**The restaurant owner.** Not technical, often older, busy, using a phone between other tasks. They fear breaking something. Design consequence: plain words, one task per screen, big buttons, confirmation before anything destructive, and always a way back.

**You (the business owner).** Desktop or laptop, many accounts, wants to see the whole picture quickly. Design consequence: dense tables, clear status colors, fast search.

## 3. Personality

Warm, quick, quietly premium. Like a good waiter: attentive, never pushy. We are not a tech startup, so no neon, no gradients as decoration, no jargon. We are not a cheap flyer either, so no clutter and no clip-art.

The brand metaphor is **the tap**. A tap makes ripples. The logo already contains this: the NFC waves above the fork and the ring in the wordmark's "o". We use the ripple once, on purpose.

## 4. The signature moment: the ripple

A designer spends boldness in one place. Ours is this:

- **When:** the first time the diner page opens in a session.
- **What:** three thin rings in the accent color expand outward from the center of the logo circle and fade, over 900 ms, then the page content settles in. It plays once per session.
- **Also used as:** the loading indicator (rings pulsing slowly) when a screen needs more than 400 ms.
- **Reduced motion:** if the phone asks for reduced motion, show a single static ring around the logo instead.
- **Nowhere else.** No ripple on buttons, no ripple on every card. Repetition would turn a signature into noise.

Why: it ties the physical action (tapping the card) to the screen the diner sees next, and it repeats the logo's shape without printing the logo bigger.

## 5. Color

### 5.1 Tapnosh brand colors (Admin, Panel, footer)

| Token | Value | Role |
|---|---|---|
| navy | `#0E1A2B` | Sidebar, dark surfaces, strong text on light backgrounds |
| gold | `#D99A2B` | Actions and emphasis |
| gold-light | `#F0B54A` | Highlights, icon accents, selected states |
| cream | `#FAF7F0` | Panel page background (warm, to sit well with gold) |
| white | `#FFFFFF` | Cards and fields |
| ink-muted | `#5B6573` | Secondary text |
| line | `#E4E0D6` | Borders and dividers |
| success | `#17794E` | Paid, open, correct (text on a `#E3F3EA` tint) |
| warning | `#9A5B00` | Unpaid, attention (text on a `#FDF0D8` tint) |
| danger | `#B03225` | Paused, delete, wrong (text on a `#FBE4E1` tint) |

Navy, gold and gold-light are sampled from the logo file; the full palette, scales, contrast table and code are in `COLOURS.md`, which wins if the two files disagree.

### 5.2 How to use them

- **Proportion:** about 60 percent calm background, 30 percent surfaces and text, 10 percent accent. If gold is on more than about a tenth of a screen, it has stopped meaning "do this".
- **Gold is for action and emphasis only:** the main button, the selected pill, the active sidebar item, the key number. Never for body text.
- **Gold text on a light background fails contrast.** On white or cream, gold is used only as a fill, a line or an icon, with navy text on top of it. Gold text is allowed only on navy or other dark backgrounds, where it reads well.
- **Status never relies on color alone.** Every status chip has a word, and where useful an icon: Active, Unpaid, Paused. About one in twelve men cannot tell some of these colors apart, and phones are used in sunlight.
- **Right answer, wrong answer:** green and red are always paired with a check or cross icon and a word.

### 5.3 Restaurant themes (Diner Page)

Each restaurant gets three colors set in the Admin: background, button, accent. The system derives the rest, so a restaurant can never produce an unreadable page:

- surface = background lightened or darkened by 6 percent
- text = black or white, whichever has more contrast on the background
- button text = black or white, whichever has more contrast on the button color
- muted text = text at 70 percent opacity
- border = text at 12 percent opacity

Saving is blocked if text on the background, or text on the button, has contrast below 3:1; a warning shows below 4.5:1.

| Example | Background | Button | Accent |
|---|---|---|---|
| Tapnosh default | `#0E1A2B` | `#D99A2B` | `#F0B54A` |
| Light cafe | `#FFFFFF` | `#B03225` | `#F0B54A` |
| Deep green grill | `#0E3B2E` | `#F2C14E` | `#8FD3B6` |

Why derived and not free: restaurant owners choose colors that match their sign, not their readability. The rules protect them and us.

## 6. Typography

- **Poppins** for the restaurant name, block titles, headings and buttons. It matches the logo's wordmark, so the product feels like one family.
- **Inter** for everything else. It stays legible at small sizes on cheap screens.
- Both are **self-hosted** as Latin subsets in WOFF2. No font is loaded from another server, because that is a slow request in a restaurant.
- **Sentence case everywhere.** No ALL CAPS labels. Capitals are for names and for the first word.
- **Numbers (prices, the clock, scores) use tabular figures** so digits line up and do not jump.

| Style | Size / line height | Weight | Use |
|---|---|---|---|
| Display | 28 / 34 | Poppins 600 | Big result numbers |
| Title | 22 / 28 | Poppins 600 | Restaurant name, screen titles |
| Heading | 18 / 24 | Poppins 600 | Block titles, deal titles |
| Body | 16 / 22 | Inter 400 | Paragraphs on the diner page |
| Body small | 14 / 20 | Inter 400 | Admin tables, secondary text |
| Caption | 12 / 16 | Inter 500 | Subtitles, chips, helper text |

Rules: line length under 40 characters on a phone is fine and under 80 on a desktop; never go below 12 px; do not truncate a restaurant's name to a single line, allow two. Roman Urdu text runs about 20 to 30 percent longer than English, so every container must grow in height, never clip.

## 7. Layout and spacing

- **4-point grid.** Spacing steps: 4, 8, 12, 16, 24, 32. Do not invent other numbers.
- **Page margin 16 px.** Content width at most 480 px, centered on larger screens.
- **Thumb zone.** The top third of a phone is hard to reach with one hand. Primary actions (Spin, Start game, Show N dishes) sit in the bottom half. Back is top-left because that is where people look for it.
- **Safe areas.** Respect the notch and the home bar with safe-area padding.
- **Sticky elements:** only the menu's category and search header, and bottom sheet action bars. Nothing else sticks.
- **One primary action per screen.** If two buttons compete, one of them is secondary.

## 8. Shape and depth

The generic "app kit" look is a pile of identical rounded cards with the same soft shadow. We avoid it by giving each kind of thing its own shape:

| Thing | Shape | Why |
|---|---|---|
| Feature blocks on Home | Wide rows, radius 16, 1 px border, no shadow | They are a list of choices, so they read as rows |
| Dish cards | Photo tiles, radius 16, photo full bleed, no border | The photo is the card |
| Pills and chips | Fully round (999) | They are small controls to tap or toggle |
| Inputs | Radius 8 (search field is a pill, 22) | Forms feel precise |
| Bottom sheets | Top corners 24 | They slide over the page and must feel different from it |
| Buttons | Radius 12, height 44 or 56 | Friendly but firm |

**Depth:** flat by default. Use a shadow (`0 2px 8px rgba(15,27,43,0.08)`) only for bottom sheets, the sticky menu header and toasts. Everything else is separated by a 1 px border or by space. A shadow means "this floats above the page", so it must not appear on things that do not.

## 9. Components

### Buttons

| Type | Look | Use |
|---|---|---|
| Primary | Button color fill, button text | The one main action on a screen |
| Secondary | 1 px border in text color, no fill | Alternative action |
| Ghost | Text only, accent underline on focus | Low-priority actions (Hint, Skip) |
| Destructive | Danger red fill | Delete, void. Always followed by a confirmation |

Height 44 px, or 56 px for the main action of a screen (Spin, Start game). Minimum width 88 px. States: default, pressed (darkened 10 percent, scales to 0.98 for 80 ms), disabled (40 percent opacity with a visible reason nearby), loading (label replaced by the ripple rings, button keeps its width). A button label says what happens: Save changes, Spin the wheel, Start game, never Submit or OK.

### Feature block (Home row)

Icon in a 44 px circle filled with the accent color, title (Heading, 18), subtitle (Caption, muted), chevron right. Minimum height 64, padding 16. The Google review block is the one exception: it is filled with the button color, because leaving a review is the action the restaurant most wants. Icons are from the lucide set, 24 px, 1.75 stroke, drawn outline only.

### Pills and chips

Category pills: height 40, padding 0 16, selected = button fill, unselected = surface with a border. Tag chips (in detail sheets and forms): height 32. Both show a check icon when selected, so selection is not color alone.

### Search field

Height 44, pill shape, search icon at left, clear button at right once there is text, placeholder says Search. A Filter button (44 by 44) sits beside it, with a small count badge when filters are on.

### Dish card

Aspect ratio 3:4. Photo full bleed, object-fit cover. A gradient covers the bottom 50 percent from transparent to 75 percent black, so white text is readable on any photo. Text: name (16, 600, one line), description (12, two lines, with a small chevron), price (15, 700, shown as Rs 450). The heart chip sits top right: 32 px high, white at 90 percent, outline heart that fills red, and the count. Badges sit top left: Best seller (accent fill) and Most loved (heart icon). Sold out: photo goes 60 percent grey and a centered Sold out pill appears.

Dish photos are cropped to **3:4 when uploaded**, the same shape as the card, so what the owner sees in the crop tool is what the diner sees. In the detail sheet the photo is shown at 3:4, at most half the screen high.

### Bottom sheet

Slides up in 200 ms, top corners 24, a 4 by 36 drag handle, dimmed page behind it, closes on drag down, tap outside or the Close button. Used for dish detail, filters and confirmations.

### Full-screen view

Slides in from the right in 200 ms. Top bar: back arrow (44), title, language pill. Used for every feature block.

### Toast

Bottom of the screen above the safe area (bottom right on desktop), 3 seconds, one line, an icon, no button except Undo where undo exists.

### Skeletons, empty and error states

Skeletons match the shape of the real content, with a slow shimmer. Empty states have an icon, one line saying what is missing, and one action. Errors say what went wrong and what to do next, and never apologize (see section 14).

### Switches, steppers, fields

Switch: 52 by 32. Stepper: minus and plus buttons at 44 by 44 with the number between them. Form field: label above, helper text below at 12 px, error text replaces the helper text in danger red with an icon.

### The wheel (Daily Spin)

SVG, 300 px, 8 segments alternating the accent color and the surface color, labels along the radius, a fixed pointer at the top. The spin lasts 4 seconds with an ease-out that slows near the end, so there is a moment of suspense before the result. The server decides the result first; the animation only lands on it. Reduced motion: no spin animation, the result appears immediately.

### Voucher and redeem screen

Voucher card: prize name, expiry (Expires in 1 d 4 h), Redeem button. Redeem screen: full-screen navy, prize name (Display, white), a live clock with seconds (tabular figures, 40 px), a slowly moving gold band, the 6 character code, a countdown ring and the line Show this screen to the staff. The live clock and the moving band exist for one reason: a screenshot cannot show them moving, so staff can see at a glance that the screen is live.

### Timer bar (Trivia)

A full-width 8 px bar that shrinks over 20 seconds, gold, turning danger red in the last 5 seconds. It is accompanied by the number of seconds left as text.

### Game tiles

Large (at least 140 px tall) rounded tiles, an illustration or icon, the game name, the local best score. Kids' tiles use brighter tints of the accent. Adult tiles are quieter.

### Admin table

Row height 48, sticky header, 14 px text, a status chip in the first or last column, search above, filters as pills. Click a row to open the detail page. Actions per row are in a menu, not inline.

## 10. Imagery

- **Cover photo:** displayed 2:1 and cropped from the center. The Website tab shows a focus point picker so a face or a dish is never cut off.
- **Logo:** shown in a circle. Upload as square or transparent PNG. The system adds the 4 px border in the background color.
- **Dish photos:** natural light, close, top-down or 45 degrees. The upload screen shows tips: Take the photo near a window. Fill the frame with the dish.
- **Never** use stock photos, clip-art or emoji as decoration in the product.
- **Alt text:** every photo has alt text from its name.

## 11. Motion

Motion is used to show what changed, never to decorate.

| Where | Motion | Duration |
|---|---|---|
| First open of a session | Ripple rings (signature) | 900 ms, once |
| Screen change | Slide from the right | 200 ms |
| Bottom sheet | Slide up | 200 ms |
| Button press | Scale to 0.98 | 80 ms |
| Heart | Quick pop, fill turns red | 200 ms |
| Spin | Ease-out rotation | 4 s |
| Toasts | Fade and rise | 150 ms |

There are no automatic entrance animations on sections, no hover transitions on every card, no parallax. Everything honors reduced motion by replacing movement with an instant change.

## 12. Iconography

Lucide icons, outline style, 24 px grid, 1.75 stroke. Filled icons only to show state (a filled heart, a filled star). Actions always carry a text label next to the icon; an icon alone is allowed only for universally known ones (back, close, search, heart). Social icons use each platform's recognisable shape in a single color, not their brand colors, so the bar stays calm.

## 13. Roman Urdu on screen

- Roman Urdu is Urdu in Latin letters. Pick one spelling for each word and stay with it (a short glossary lives in `src/shared/i18n`). Inconsistent spelling looks careless.
- Words are longer. Test every screen with Roman Urdu on, and make sure nothing clips or overlaps.
- Same sentence case as English. No forced capitals.
- A native Roman Urdu reader reviews all strings before launch.

## 14. Copy and voice

The voice is friendly, short and plain: like a good waiter, not a brochure.

- **Say what happens.** Buttons name the action: Save changes, Start game, Redeem. Keep the same word through a whole flow: the button says Redeem, the confirmation says Redeemed.
- **Plain words.** Say Menu, not Catalogue. Say Sold out, not Unavailable.
- **Errors explain and direct, they do not apologize.** Say Location is too far from the restaurant. Move closer and try again. Do not say Oops, something went wrong.
- **Empty is an invitation.** No deals today. Check back soon.
- **No filler,** no exclamation marks except for a prize win, no marketing slogans inside the product.
- **Avoid** all-caps labels, strings joined with middle dots, arrows added to link text, and eyebrow labels above headings.

## 15. Why each screen is the way it is

- **Home** follows the owner's wireframe: cover, logo, name, contact, then features. The logo overlapping the cover gives the restaurant a face and makes the page feel like theirs, not ours. Contact comes before features because Call and Directions are the most common tasks after the menu.
- **Digital menu:** two columns of photo tiles because food sells by sight and two columns show about six dishes per screen. Category pills and search are sticky because a menu can be long and the diner must never scroll back up to change category.
- **Hearts:** a public count gives social proof (people trust what other diners love) and powers the Most loved label without anyone maintaining it.
- **Find Your Taste:** four questions, one per screen, big answer cards. Indecision is the real problem, so we reduce choices to a tap each, and always end with three dishes, never a list of twenty.
- **Daily Spin:** the pre-permission card explains location before the system prompt appears, because people refuse prompts they do not understand. The wheel is slow to land on purpose, because anticipation is the feature.
- **Redeem screen:** built for the staff member, not the diner. Big, high contrast, live clock, so the check takes a second.
- **Daily Challenge:** one question, four buttons, instant color feedback, and a reason to return (Yesterday's answer).
- **Table Trivia:** the timer bar and the large answer buttons are designed so four people can play on four phones at once without reading instructions.
- **Kids' Corner:** bigger targets (56 px), brighter tints, no text needed to start, no links out, no ads. Parents decide quickly whether a place is family-friendly, so the line No ads. No sign-ups. Safe for kids. is part of the design.
- **Restaurant Panel:** mobile-first, bottom tab bar, one task per screen, big Save buttons, an undo toast after delete. The owner should never wonder whether something saved.
- **Admin:** dense tables and a dashboard of six numbers. You scan, then drill down.

## 16. Responsive behavior

| Width | Diner Page | Panel | Admin |
|---|---|---|---|
| 360 to 430 phones | Designed first. One column | Designed first. Bottom tab bar | Usable, tables scroll sideways |
| 431 to 767 large phones | Same, content max 480 px centered | Same | Table with fewer columns |
| 768 and up | Content 480 px centered on the theme background | Sidebar appears | Full sidebar layout |

Landscape: the diner page stays one column; games lock to portrait with a Rotate your phone hint if needed.

## 17. Accessibility summary

Contrast 4.5:1 for text (3:1 for large text and icons). Touch targets at least 44 by 44 px. Visible focus ring (2 px gold, or the text color on gold backgrounds). Every control reachable and named for screen readers. Color never carries meaning alone. Reduced motion honored. Text can scale to 130 percent without breaking.

## 18. Do and don't

| Do | Don't |
|---|---|
| Use the tokens and the spacing scale | Add new colors, new shadows or new radii |
| Give each kind of thing its own shape | Make every element a rounded card |
| Keep gold for actions | Use gold for body text or decoration |
| Let the ripple play once | Add ripples, glows or sparkles elsewhere |
| Write sentence case, active voice | Use ALL CAPS, slogans or filler |
| Test with Roman Urdu and long names | Assume English lengths |
| Show a word with every status color | Rely on color alone |

## 19. Design check before any screen is done

1. Does it work with one thumb on a 360 px phone?
2. Can someone understand it in three seconds?
3. Is there one clear primary action?
4. Are all colors, sizes, radii and spacing from this guide?
5. Does it still read with Roman Urdu on and a very long restaurant name?
6. Does it pass 4.5:1 contrast, 44 px targets, visible focus and reduced motion?
7. Are loading, empty, error, offline and paused states designed?
8. Does every word follow the voice rules?
