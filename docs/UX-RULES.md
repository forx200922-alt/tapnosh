# Tapnosh UX Rules

These rules describe how Tapnosh behaves and what it says. `DESIGN.md` describes how it looks. When a rule here is not enough, decide the way a patient restaurant host would: make it easy, never make the guest feel stupid, never waste their time.

Roman Urdu strings in this file are drafts and must be reviewed by a native reader before launch.

---

## 1. The twelve principles

1. **One hand, one thumb.** Everything a diner needs can be done with one hand on a 360 px phone. Main actions sit in the lower half.
2. **Three seconds.** A new diner must understand what a screen is for within three seconds, without reading a paragraph.
3. **Two taps to anything.** Every feature is at most two taps from the Home screen.
4. **No sign-ups, ever, for diners.** No accounts, no emails, no phone numbers, no "create a profile". The device token is invisible.
5. **Ask only when you need to, and explain first.** The phone's permission prompt appears only after our own short explanation, and only when the diner has chosen a feature that needs it.
6. **Answer instantly.** Every tap shows a response within 100 ms, even if the real work takes longer (a pressed state, a spinner inside the button, a skeleton).
7. **Never lose where the person was.** The phone's back button works. A refresh returns to the same screen. Scroll position is restored when going back.
8. **Fail softly.** Slow or missing Wi-Fi never produces a blank screen. Show what we have, say what is missing, offer a retry.
9. **One main action per screen.** If two buttons compete, one becomes secondary.
10. **Plain words.** Use the words a guest uses: menu, Wi-Fi, bill, deals. Never system words: endpoint, token, error 500.
11. **Never pressure.** No fake countdowns, no guilt wording, no pop-ups on load, no sound without a tap, no forced ratings.
12. **Kids are guests too.** Anything a child can reach has no ads, no outside links, no data collection and no way to spend money.

## 2. Navigation rules

- Home is a single scrolling page. Each feature block opens a **full-screen view** that slides in from the right. There is no bottom navigation and no hamburger menu on the diner page.
- Every view has a top bar: back arrow (left), title, language pill (right).
- Views use plain hash names (`#menu`, `#deals`, `#taste`, `#spin`, `#riddle`, `#trivia`, `#games`, `#kids`, `#reviews`, `#split`, `#pay`, `#wifi`). Browser back closes the view. Opening a view never reloads the page.
- Opening the page again within a session returns to Home, not to the last game.
- Bottom sheets (dish detail, filters) close with drag down, tap outside, the Close button or the browser back button.
- The Google review block opens in a new tab. All other blocks stay inside the page. Phone, WhatsApp and Maps buttons hand over to the phone's own app.
- In the Restaurant Panel, a bottom tab bar with at most five items. In the Admin, a sidebar.

## 3. Touch and gesture rules

- Touch targets at least 44 by 44 px, 56 px for the main action of a screen, with at least 8 px between neighbours.
- Every gesture has a button alternative. Swipe controls in games also have on-screen arrows.
- No hover-only information. Everything is reachable by tap.
- No double-tap or long-press for essential actions.
- Prevent accidental zoom and double-tap zoom in games; allow pinch zoom on menu photos and the pic menu viewer.

## 4. State rules

Every screen has designed states. None may be left to the default browser behavior.

| State | Rule |
|---|---|
| Loading under 400 ms | Show nothing extra |
| Loading over 400 ms | Skeleton in the shape of the content; the ripple indicator for full-screen waits |
| Success | Short toast, or the screen itself changes. Same verb as the button |
| Empty | Icon, one line, one action |
| Error | What happened, what to do, a Retry button. Never apologize, never blame the person |
| Offline | A banner on top: You are offline. Games still work. Pages already loaded stay usable |
| Paused page | This page is taking a short break. Please ask a team member for the menu. |
| Slow connection | Load text first, images later. Photos fade in |

### Message catalog

Use these exact strings (as i18n keys) so the wording stays consistent.

| Key | English | Roman Urdu (draft) |
|---|---|---|
| copied | Copied | Copy ho gaya |
| search | Search | Talash karein |
| no_dishes | No dishes found | Koi dish nahi mili |
| reset_filters | Reset filters | Filters hatayein |
| sold_out | Sold out | Khatam |
| open_now | Open now until {time} | Abhi khula hai, {time} tak |
| closed_now | Closed. Opens at {time} | Band hai. {time} par khulega |
| offline | You are offline. Games still work. | Aap offline hain. Games phir bhi chalengi. |
| retry | Try again | Dobara koshish karein |
| paused | This page is taking a short break. Please ask a team member for the menu. | Yeh page thori der ke liye band hai. Menu ke liye staff se poochein. |
| allow_location | Allow location | Location ki ijazat dein |
| location_why | We use your location only to check you are at the restaurant. We do not store it. | Hum aap ki location sirf yeh dekhne ke liye istemal karte hain ke aap restaurant mein hain. Hum isay save nahi karte. |
| location_denied | Location is off. Turn it on in your browser settings to play. | Location band hai. Khelne ke liye browser settings mein isay on karein. |
| location_imprecise | We need your exact location. Turn on Precise location and try again. | Hamein aap ki durust location chahiye. Precise location on karein aur dobara koshish karein. |
| too_far | You are too far from the restaurant. Move closer and try again. | Aap restaurant se bohat door hain. Qareeb aa kar dobara koshish karein. |
| spin_limit | No spins left today. Come back tomorrow. | Aaj ke spins khatam. Kal dobara aayein. |
| spins_left | Spins left today: {n} | Aaj ke baqi spins: {n} |
| spin_closed | The wheel is available during opening hours. | Wheel sirf khulne ke auqaat mein chalta hai. |
| try_again_result | Not this time. Try again later. | Is baar nahi. Baad mein dobara koshish karein. |
| win | You won {prize}! | Aap ne {prize} jeet liya! |
| voucher_expires | Expires in {time} | {time} mein khatam |
| redeem_confirm | Only tap Redeem when you are with the staff. | Redeem sirf staff ke saamne dabayein. |
| redeem_show | Show this screen to the staff. | Yeh screen staff ko dikhayein. |
| voucher_used | Used | Istemal ho chuka |
| voucher_expired | Expired | Muddat khatam |
| riddle_done | Come back tomorrow for a new riddle. | Naye paheli ke liye kal aayein. |
| riddle_anywhere | Play anywhere. Your streak counts when you play at the restaurant. | Kahin bhi khelein. Streak tab shumar hoti hai jab aap restaurant mein khelein. |
| room_full | This table is full. | Yeh table bhar chuka hai. |
| join_hint | Others at your table can tap the card or scan the QR code to join. | Table par baqi log card tap karein ya QR scan kar ke shamil hon. |
| generic_error | We could not load this. Check your connection and try again. | Yeh load nahi ho saka. Connection check karein aur dobara koshish karein. |

## 5. Permission rules

- **Location** is requested only when the diner taps a feature that needs it (Spin, or the Allow location button in the Daily Challenge). Never on page load.
- Before the system prompt, our own card explains why (message `location_why`) with one button, Allow location. If the diner does not press it, nothing else happens.
- If permission is denied, show `location_denied` plus the right steps for the diner's browser (a short image or 3 steps: Safari, Chrome). Do not ask again until they tap the button again.
- If the location is imprecise, say so and say how to fix it.
- Never ask for notifications, camera, microphone, contacts or anything else.
- Clipboard is used only for the Copy buttons, on tap.

## 6. Language rules

- The language pill on every screen toggles English and Roman Urdu instantly, without reloading or losing the screen.
- The choice is remembered on the phone. The default is the restaurant's default language.
- Dish and category names use the Roman Urdu text if the restaurant provided it, otherwise the English one. Never show an empty name.
- Dates, times and numbers use the same format in both languages: `Rs 450`, `11:00 PM`, `30 Nov`.

## 7. Feature rules

### Menu
- The menu opens already scrolled to the top with All selected. Categories and search stay visible while scrolling.
- Search filters as you type, with no Search button. Clearing it restores the full list.
- A filter that returns nothing shows the empty state with Reset filters.
- Sold-out dishes stay visible and clearly marked; they are never hidden, because guests want to see the full menu.
- Hearting is instant: the heart fills and the count updates immediately, and corrects itself if the server disagrees.

### Find Your Taste
- Four questions, one per screen, tap to answer, automatic advance after 250 ms, a back arrow to change an answer.
- Skip any question that cannot change the result.
- Always end with exactly three dishes (or fewer if the menu is small) and two buttons: Try again and Surprise me.
- If answers had to be relaxed, say so: Closest matches for you.

### Daily Spin and vouchers
- Show Spins left today before the first spin.
- The permission card comes first, then the wheel.
- The wheel always lands on the server's result. Never display a result before the server has answered.
- Each error has its own clear message (see the catalog), never a generic failure.
- Winning shows the prize and a Save voucher button. Vouchers live in a list with their expiry.
- **Redeem asks for confirmation** (`redeem_confirm`), because it cannot be undone. After confirming, show the redeem screen at once.
- The redeem screen stays awake (screen wake lock, where the browser allows it) for its 10 minutes.

### Daily Challenge
- One question, four buttons, one attempt. After answering, show correct or wrong with a check or cross, the explanation, and the streak.
- Hint is optional and costs nothing.
- The streak chip is shown only once the diner has a streak.

### Table Trivia
- Joining takes one tap. A nickname is assigned automatically; the diner may change it.
- Anyone can start. Show who has joined in real time.
- A diner who loses connection mid-game rejoins in place and sees the current question.
- Solo mode is offered right next to Start game.
- No prizes are attached, and nothing is announced as winning anything but the game.

### Games
- Each game opens with a one-line instruction and a Start button. The game never starts by itself.
- Pause automatically when the page is hidden. A Pause button is always visible.
- Sound is off by default and a toggle is visible.
- Best scores are kept on the phone only.
- Kids' games have no text-heavy instructions and no scores that compare children with each other.

### Wi-Fi, split bill, payment details
- Copy buttons confirm with the Copied toast.
- Split bill recalculates on every keystroke; no Calculate button.
- Payment details are shown exactly as the owner typed them, with the line Please check the account name before you send money.

## 8. Restaurant owner rules (Panel)

- Plain words only. Say Dishes, not Menu items; Prizes, not Spin configuration.
- One task per screen. Each screen has one primary button, labelled with what it does (Save dish).
- **Explicit save with clear feedback.** A Save button, a Saved toast, and a visible indicator when there are unsaved changes. Leaving with unsaved changes asks first.
- **Undo for deletes:** deleting a dish, deal or testimonial shows a toast with Undo for 10 seconds before it is permanent.
- Destructive actions with lasting effect ask for confirmation in plain words: Delete this category? Its dishes will be moved to Uncategorised.
- Photos: upload from the phone camera or gallery, crop to 3:4 with a simple frame, show tips (Take the photo near a window).
- **First-run checklist** on the Panel Home: Add your first 5 dishes, Set your Wi-Fi, Check your opening hours, and (Advanced) Add your spin prizes. Each item ticks itself when done.
- Locked features show Available in Premium. Contact Tapnosh. with a contact button. They never show a price or a purchase button.
- Stats are simple: numbers for 7 or 30 days and the top 5 most loved dishes. No charts that need explaining.
- The spin prize screen shows each prize's chance as a plain percentage, and warns if too many real prizes are likely (This wheel gives a prize on most spins).

## 9. Admin rules

- Dashboard first: six numbers, then Due in the next 7 days.
- Every table has search and a status filter. Filters stay set when the person comes back.
- Status chips always carry a word.
- Destructive actions (delete account, void payment) need confirmation; deleting an account needs the business name typed.
- Recording a payment shows the new paid-until date before saving, so mistakes are caught.
- Copying a card address or the programming sheet is one click. Revealing a chip password needs the password again.

## 10. Accessibility rules

- Contrast 4.5:1 for text and 3:1 for large text and icons.
- Visible focus ring on every control; logical tab order.
- All controls have accessible names, in the active language.
- Never rely on color alone: status, correct and wrong, selected.
- Text scales to 130 percent without losing content.
- Respect reduced motion: no ripple, no spin animation, no sliding views; changes appear instantly.
- Games can be paused and have on-screen controls.

## 11. Anti-patterns (never)

- Fake urgency (countdowns that reset, Only 2 left).
- Pop-ups, banners or sounds on page load.
- Asking for a rating, a share or a follow before the person has done anything.
- Showing the review button only to happy guests. The review button and private feedback are always shown side by side.
- Hiding the cancel or close button, or making it tiny.
- Dark patterns around prizes: no hidden terms. The prize, the expiry and how to claim it are on the voucher.
- Any text that blames the diner (You entered the wrong...).

## 12. Usability tests (before the first pilot, and again after Phase 5)

**Diner test (5 people, phone in hand, no help):**
1. Find the Wi-Fi password and copy it.
2. Find a vegetarian dish under Rs 500.
3. Heart two dishes and find them again.
4. Use Find Your Taste and open the first dish.
5. Spin the wheel and redeem the prize with a staff member nearby.

Success: at least 4 of 5 finish each task in under 60 seconds with no help.

**Owner test (3 owners, their own phone):**
1. Add a dish with a photo.
2. Mark a dish sold out.
3. Change the Wi-Fi password.
4. Add a deal for today.
5. Find how many people tapped a card last week.

Success: all finish each task without asking how.

## 13. What to watch after launch

From the events table: card taps, page opens per tap, menu opens, quiz completions, spins and vouchers redeemed, riddle plays, trivia games. If many people open the page but few open any block, the Home screen is failing. If many spin but few redeem, the prize wording or the redeem step is failing. Fix these before adding features.
