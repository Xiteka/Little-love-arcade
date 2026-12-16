<p align="center">
  <img src="src/assets/app-icon.svg" width="80" height="80" alt="Little Love Arcade pixel heart logo">
</p>

<h1 align="center">Little Love Arcade</h1>

<p align="center">A tiny arcade for a very tiny person. ♡</p>

A pixel art claw machine for collecting little moments together. Earn daily pieces,
turn them into arcade coins, and use a coin to win a personal coupon. Built with
Electron, HTML, CSS, and JavaScript, with optional Supabase sign-in and cloud saves.

<p align="center">
  <a href="docs/images/arcade.jpg">
    <img src="docs/images/arcade.jpg" width="900" alt="Little Love Arcade desktop preview with the pixel claw machine, navigation, daily pieces, and recent coupons panel">
  </a>
</p>

*A guest preview of the arcade. Click a picture to see it at full size.*

Little Love Arcade can be used as a Mac app or run from the source code. Its
guest mode works without an account; signing in adds cloud storage for coupons
and supported profile information.

## What you can do

- **Collect daily pieces:** claim one piece per local calendar day. Every four
  collected pieces become one coin. Missing a day does not reset your pieces.
- **Play the machine:** spend a coin to win a coupon picked by the machine.
- **Write a 15-minute wish:** redeem the “your choice” coupon and write what
  you’d like to do together. The request is saved on that coupon and its timer
  is set to 15 minutes.
- **Manage your coupons:** matching coupons stack together. Browse ready-to-use
  and used coupons, redeem one copy at a time, or delete a coupon after confirming.
  Used tickets have a visual tear.
- **Keep a to-do list:** add shared plans and check them off as you go. Reward
  choices stay with the arcade machine.
- **Use the timer:** redeem a timed coupon, then start or pause its countdown on
  the Time page. The coupon's message stays visible there.
- **Keep a calendar:** mark special dates and see which coupons were used on a
  selected day.
- **Personalize your profile:** choose a username and a picture from your device,
  change your password, and view coupon counts and time totals.
- **Save online:** sign in to sync supported data through Supabase, or use the
  arcade locally as a guest. The app opens on the machine page.

## Arcade rewards

The machine starts with three possible rewards: **10 min head massage**,
**5 min lap pillow**, and **15 min your choice**. Each coin selects one reward
at random. Reward definitions can be changed in `src/ArcadeStore.js`.

## Seasonal themes

Themes follow the date on the device and return automatically each year. The app
checks the date when it opens and every minute while it stays open.

| Occasion | When | Theme |
| --- | --- | --- |
| Valentine's Day | February 14 | Pink and lavender clouds, a crescent moon and stars, a blue tiled platform, pink Snorlax holding a heart, a strawberry hat for the duck, and a full pile of Valentine treats. |
| Stini Birthday <3 | November 23 | Party hats, birthday cake, presents, confetti, snowy details, and a soft dusty pink and lavender palette. |
| Christmas | December 1–31 | Santa and elf hats, a Christmas tree, presents, ornaments, snow, and a charcoal, icy blue, gold, and red palette. Christmas is marked on December 24. |

Opening the arcade on November 23 also grants **five bonus coins once per year**.
The birthday bonus leaves daily pieces and the last daily claim date unchanged.

<table>
  <tr>
    <th>Valentine's Day</th>
    <th>Stini Birthday &lt;3</th>
    <th>Christmas</th>
  </tr>
  <tr>
    <td valign="top"><a href="docs/images/valentines.jpg"><img src="docs/images/valentines.jpg" width="260" alt="Valentine theme with a moonlit pastel sky, pink Snorlax, strawberry treats, Kirby, and a blue tiled platform"></a></td>
    <td valign="top"><a href="docs/images/birthday.jpg"><img src="docs/images/birthday.jpg" width="260" alt="Snowy birthday theme with party hats, a cake, presents, and dusty pink and lavender colors"></a></td>
    <td valign="top"><a href="docs/images/christmas.jpg"><img src="docs/images/christmas.jpg" width="260" alt="Christmas theme with Santa and elf hats, a tree, wrapped gifts, snow, and a dark winter palette"></a></td>
  </tr>
</table>

## Use the finished Mac app

Unzip a packaged Mac build and open **Little Love Arcade.app**. You can move it
into Applications. People using the packaged app do not need Node.js, npm, or
Terminal.

The default build targets Apple Silicon Macs. The current packaging configuration
uses ad-hoc signing and is not notarized by Apple, so macOS may warn before
opening it. Developer ID signing and notarization are separate release steps.
Automatic app updates are not configured; install a newly built copy to update.

Source changes appear when you run the development app. An existing packaged app
must be rebuilt and replaced to include new changes.

## Run the project

Install **Node.js 22.13.0 or newer** and **npm 10.9.0 or newer**, then run:

```sh
git clone https://github.com/Xiteka/Little-love-arcade.git
cd Little-love-arcade
npm ci
npm start
```

If you already have the project on your computer, open Terminal in that folder
and use `npm start`. Run `npm ci` when installing the project or after its
locked dependencies change.

| Command | Purpose |
| --- | --- |
| `npm start` | Run the desktop app in Electron. |
| `npm test` | Run the storage, daily piece, coin, birthday bonus, redemption, and coupon stacking tests. |
| `npm run preview` | Serve a visual browser preview at `http://127.0.0.1:4173`. |
| `npm run package` | Package the app for the current platform in `out/`. |
| `npm run make:mac` | Build the Apple Silicon Mac app and ZIP archive. |

The lightweight browser preview currently does not serve `src/supabase.js`.
Use `npm start` for sign-in and cloud features. Browser storage is separate
from the desktop app's storage.

## Build a Mac app to share

On macOS, run:

```sh
npm ci
npm run make:mac
```

The app is created in `out/Little Love Arcade-darwin-arm64/`. The shareable ZIP is
created in `out/make/zip/darwin/arm64/`.

For an Intel Mac build, run:

```sh
npm run make -- --platform=darwin --arch=x64
```

Windows and Linux installers need additional maker configuration; this repository
currently configures a Mac ZIP maker.

## Where data is saved

Guest arcade data is stored locally. On macOS, development and packaged builds
use the same Electron profile:

```text
~/Library/Application Support/little-love-arcade/
```

Keep that folder when replacing the app if you want to retain its local data.
For a separate development profile, run:

```sh
npm start -- --user-data-dir=/absolute/path/to/test-profile
```

When signed in, the app uses these Supabase locations:

| Location | Saved data |
| --- | --- |
| Authentication | Sign-in account and session handling. |
| `public.coupons` | Coupon IDs, owner IDs, titles, messages, creation and redemption dates, and timer state. |
| Auth user metadata | Username, profile picture, custom calendar dates, daily pieces, coins, last claim date, and birthday bonus year. |

To-do tasks and reward definitions remain local to the current installation. The
app reads cloud data when you sign in and saves supported changes as you use it; it does not
use a live realtime subscription. A future mobile app would need its own client
connected to the same backend.

Deleting an individual signed-in coupon also deletes its database row. Deleting
arcade data clears the saved arcade progress and coupons; the sign-in account
stays active.

## Supabase configuration

The current connection is configured in `src/supabase.js`, and the allowed network
endpoint is listed in the Content Security Policy in `src/index.html`.

To connect your own Supabase project:

1. Enable email/password authentication.
2. Configure the project URL and publishable key in `src/supabase.js`.
3. Update the allowed Supabase endpoint in `src/index.html`.
4. Create a `public.coupons` table with the fields used by `saveCoupons()` in
   `src/supabase.js`, including the timer fields.
5. Enable Row Level Security and policies for select, insert, update, and delete
   so a signed-in user can access only rows where `user_id = auth.uid()`.

The publishable key is client configuration. Secret or service-role keys must
stay out of the app and repository. This repository does not currently include
database migration files. Database access depends on the actual Supabase Row
Level Security policies, which must be configured and verified in that project.

## Project files

| File | What it controls |
| --- | --- |
| `main.cjs` | Electron window, app lifecycle, and local profile location. |
| `forge.config.js` | App packaging, icon, signing, and Mac ZIP maker. |
| `src/index.html` | Pages, dialogs, navigation, and machine structure. |
| `src/style.css` | Layout, colors, pixel styling, animations, and seasonal themes. |
| `src/app.js` | Gameplay, timers, calendar, profiles, rewards, and date-based themes. |
| `src/ArcadeStore.js` | Local data validation, daily pieces, coins, rewards, redemption, and coupon grouping. |
| `src/supabase.js` | Authentication and cloud requests. |
| `src/assets/` | Pixel SVG artwork and the bundled pixel font. |
| `docs/images/` | Guest preview screenshots for this README. |
| `tests/store.cjs` | Store behavior tests. |

The bundled Press Start 2P font is covered by the
[SIL Open Font License](src/assets/OFL.txt). The project is currently marked
`UNLICENSED` in `package.json`.
