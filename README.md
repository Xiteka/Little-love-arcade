# Little Love Arcade — pixel-art desktop app

The purple, pixel-art version of the Electron claw machine. Rewards, your personal
greeting, and coupons stay on your computer. Pixel sprites, the Press Start 2P
font, and the game all load offline.

## Open the finished Mac app

Unzip the Mac archive, then double-click **Little Love Arcade.app**. You can drag
the app into your Applications folder or place it on your desktop. Node.js and
a terminal are not required to use the packaged app.

The build targets Apple Silicon Macs (M1 or newer) running macOS 13 or newer. It is
a local development build with ad-hoc signing, without an Apple Developer ID
signature or notarization. Public distribution
and automatic updates are separate release steps.

## Verification

- The packaged app opens as a native Mac window and navigates to the coupon collection.
- macOS code-signature verification passes for the app and its embedded frameworks.
- All four existing coupon tests pass, covering selection, redemption, persistence,
  corrupt data, and storage failures.
- The ZIP was checked for corruption and verified to contain the final signed build.

Automated Electron UI testing could not launch from the restricted shell. Native
app startup and navigation were checked through the Mac UI; the full play-and-relaunch
flow still needs a manual check.

## Develop and rebuild

Use Node.js 22.13 or newer (an active LTS release is recommended) and npm 10.9 or newer.

```sh
npm ci
npm start
```

Commands:

- `npm test` — verify coupon storage and redemption.
- `npm run preview` — open the web version at http://127.0.0.1:4173.
- `npm run package` — create an application for the current computer in `out/`.
- `npm run make:mac` — create the Apple Silicon Mac app and ZIP in `out/`.
- `npm run make -- --platform=darwin --arch=x64` — build for Intel Macs on macOS.

The Electron shell is cross-platform. Windows and Linux installers require their
own maker configuration and testing; they are not included in this first build.

## Files to edit

- `main.cjs`: native window, application lifecycle, and storage location.
- `forge.config.js`: app name and packaging.
- `src/index.html`: pages and claw machine structure.
- `src/style.css`: the complete visual design and claw animation.
- `src/assets/`: pixel sprites and the bundled Press Start 2P font. Font license:
  [SIL Open Font License](src/assets/OFL.txt).
- `src/app.js`: play, settings, dialogs, and collection interactions.
- `src/ArcadeStore.js`: reward selection and saved coupons.

After changing the design, run `npm start` to see it, then `npm run make:mac`
to rebuild the installable copy. Editing source files does not change an already
packaged app.

## Saved coupons

Coupons and settings are saved locally in Electron's profile. On macOS the profile
is `~/Library/Application Support/little-love-arcade/`. Keep this folder to retain
your coupons when replacing the app with a newer build. Browser-preview storage
is separate and is not automatically copied into the desktop app.

For isolated testing, launch with `--user-data-dir=/absolute/path/to/test-profile`.
Only one app instance runs for a given profile.

## Next: the pixel-art design

The current machine is built from CSS shapes. A coherent pixel style would use:

1. A small, consistent color palette and a locally bundled pixel font.
2. Stepped corners, solid outlines, and hard shadows on the machine and controls.
3. Pixel-art capsules and claw parts, drawn on a consistent low-resolution grid.
4. Matching tickets, dialogs, settings, and navigation.
5. Discrete animation steps where appropriate, preserving reduced-motion support.

For pixel image assets, use integer scale factors (2×, 3×, 4×) and
`image-rendering: pixelated`. That property controls image scaling; it does not
automatically turn the existing CSS shapes or text into pixel art.

References: [Electron packaging](https://www.electronjs.org/docs/latest/tutorial/tutorial-packaging),
[Electron Forge configuration](https://www.electronforge.io/config/configuration),
[image-rendering](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/image-rendering).
