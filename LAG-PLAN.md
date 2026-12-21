# Game plan: make the tablets responsive again

Written 21 Dec 2026 for whoever carries this out. Nothing in it has been built yet.
Cameron's words for the problem: before Car mode, the Play Store and YouTube were added
(8 Dec) the tablet "was pretty responsive"; now it is "super slow to do really anything".

## The goal, in numbers

Measured on a real kitchen tablet, with a screen recording (not on the PC):

1. Real apps switched off: a tap on our screens shows its result in 0.2 s or less, and
   Android has pushed less than 150 MB into swap.
2. Real apps switched on, Maps giving directions: Home, then back into Maps, takes under
   3 s. Cameron timed this at 12 s on 21 Dec.
3. The tablet in Michigan loses nothing its owners use, and is never left broken.

## What is known (and how)

- **Our screens are not the heavy part.** Each screen's code loads only when opened; the
  largest builds about 335 elements. On the tablet (11 Dec) taps in a row took 0.07-0.11 s.
  Cutting screens would not speed anything up.
- **Memory is.** `dumpsys meminfo` on tablet HVA0L7PA, 11 Dec, no Maps/Spotify/YouTube open:
  1.5 GB of 1.8 GB used, 507 MB in swap. Google Play services 214 MB, Play Store 104 + 85,
  Google app 114, Gmail 93, Google keyboard 76, Google text-to-speech 52, Play Protect 23.
  Our app 151 MB plus its page 80 MB.
- **Home with an app running restarts our screens.** Since 98d9091 (11 Dec) the page gives
  way behind another app (`applyRendererPriority`), so Android closes it. `onResume` then
  loads it again under a frozen picture (`showCover`) that swallows taps for up to 10 s
  (`postDelayed(dropCover, 10000)`). All in `MainActivity.java`.
- **Nothing ever closes a real app.** Since app 1.40 the kitchen screens have no lock task,
  so Home leaves Maps, YouTube, the Play Store running behind.
- **Only some tablets have the unused apps off.** `setup/setup-tablet.ps1` (`$unused`, 20
  packages) switches them off over USB since 11 Dec. App 1.46 did it for every tablet; the
  next morning Maps "wouldn't finish loading", so 89f4217 brought them all back
  (`Kiosk.bringBackHidden`). Which app, if any, was the cause was never found. Several
  hotspot bugs were fixed the same day (185a970), so the list may be innocent.

**Not known:** how the 12 s splits between our page restarting and Android/Maps; a memory
reading from before 8 Dec; which tablets have the 20 apps off today; whether Play services
can be switched off when no real app is wanted.

## Rules for this work

- One tablet is in Michigan, a gift, and will never be plugged in again. Everything must
  reach it by itself: the screens through `deploy.yml` (push to `main`, about 30 minutes),
  the tablet app through `android.yml` (push to `main` touching `android/**`; tablets ask
  GitHub for `releases/latest` every 6 hours and install at night, or charging and
  untouched for 30 minutes, never on a hotspot).
- **No app change goes to `main` before the same signed APK has run on a home tablet.**
  Work on a side branch; `gh workflow run android.yml --ref <branch>` builds and
  emulator-tests it without releasing; install that APK over USB (`adb install -r`).
- An update never takes away something a household already uses (see Decision 1).
- Every "hide" must have a tested way back that ships the same way (a new release).
- Taking a change back: screens, `git revert` and push; app, a new release with the change
  undone. `UpdateJob` keeps checking even if the screens crash.
- The usual gates before any push: `bash tools/check.sh`, `node tools/sim/smoke.mjs`,
  `node tools/sim/tap-test.mjs` (preview server "tablet" on port 5173).
- Say so before driving a real tablet; Cameron tests by hand at the same time.
- Do not cut features or redesign screens as part of this.

## Decisions for Cameron (recommended answer first)

1. **Tablets that already exist when the switch arrives:** keep real apps ON there (nothing
   disappears in Michigan), and announce the switch in "What's new". New setups start OFF.
   The other choice, OFF everywhere, would remove YouTube and Maps from the Michigan tablet
   until its owners find the switch.
2. **Which home tablet is the test tablet**, and is it the one used in the car?
3. **Hold releases first?** Optional extra safety: have `android.yml` publish each release
   as a pre-release (tablets skip those), and promote it by hand after a day on a home
   tablet (`gh release edit app-N --prerelease=false --latest`).

## The steps, in order

### Step 0. Readings on a home tablet over USB (changes nothing)

Needs Cameron at home with a tablet plugged in. adb is at
`~/Downloads/platform-tools-latest-windows/platform-tools/adb.exe`; use `MSYS_NO_PATHCONV=1`.

- `pm list packages -d`: which of the 20 are off on this tablet. If they are off and Maps
  works in the car, the list is cleared of breaking Maps.
- `dumpsys meminfo` three times: at Home after a restart; after opening and leaving the
  Play Store and YouTube; with Maps giving directions.
- The 12-second case: Maps giving directions, press Home, tap back into Maps, under
  `screenrecord` with `logcat -v time` running. Split it into: Home press to our screens
  usable; tap on the floating Maps to Maps full screen.
- Plain taps on our screens: `bash tools/sim/device-pass.sh <label>`.

Done when: these numbers are written under "Readings" at the end of this file.

### Step 1. Close real apps nobody is using (tablet app, every tablet)

- Add the `KILL_BACKGROUND_PROCESSES` permission.
- When our screens come back to the front: `killBackgroundProcesses` for the Play Store at
  once, and for every other real app once our screens have been in front for 10 minutes.
  Android only closes an app that is doing nothing with this call, so Maps giving
  directions and Spotify playing are left alone. Check that on the tablet, do not assume it.
- Check: after YouTube and the Play Store were opened and left, `dumpsys meminfo` no longer
  lists them 10 minutes later; a song keeps playing and directions keep going throughout.

### Step 2. Put the unused built-in apps away again, in two groups (tablet app)

- Group A, cannot matter to Maps: Docs, Gmail, Videos, Calendar, Photos, YouTube Music,
  Wellbeing, Restore, Feedback, the Lenovo and sinoangel apps, Bing wallpapers.
- Group B, could matter to Maps: the Google app, Assistant, the two hotword packages.
- Group A goes back to hidden on kitchen screens (new key, so 89f4217's "bring back" does
  not undo it). Group B only after a real drive with Maps on a home tablet that has Group B
  hidden. If that drive fails, Group B stays visible wherever real apps are on.
- Check: Step 0's readings repeated; Maps loads and follows the car.

### Step 3. The switch: "Real apps (experimental)" in Settings

- A feature flag in the existing mechanism (`js/services/features.js`, the app's
  `features` setting). The Menu already hides tiles by feature (`feature: 'apps'`).
- The row in Settings carries red text: these apps take most of the tablet's memory and
  make everything slower.
- OFF: the app hides the Play Store, every allowed real app (`Apps.SUGGESTED` that are
  installed, plus apps the household installed), Google text-to-speech and Group B; the
  Menu hides Apps and Car. `setApplicationHidden` keeps each app's data and sign-in.
- ON: all of them come back, and the tiles with them.
- Never hidden: Google Play services, the keyboard (Android's Wi-Fi page needs it), the
  web engine, Android's Settings.
- An older app without the new bridge call: the screens do not show the row.
- Check, both ways, on a home tablet: OFF reaches goal 1; ON brings back every app still
  signed in; flipping it ten times leaves nothing half-hidden.
- Later, home tablets only: if Play services still holds over 150 MB with the switch OFF,
  try hiding it for a week (the weather, clock and updates must keep working). Never ship
  that untested.

### Step 4. Home with an app running (the 12 seconds)

Depends on Step 0's split.

- If our page restarting is the long part: start it from the copy kept on the tablet on
  every return (today only on a hotspot), wait for nothing from the network before the
  first screen, and let the frozen picture go when the first screen is drawn, with a limit
  far below 10 s. Then check how often Android still closes the page once Steps 1-3 have
  freed memory (Car > Tablet health counts it).
- If Android and Maps are the long part: nothing in our code is; Steps 1-3 are the lever.
  Write the result down plainly.
- Check: goal 2, by screen recording, three runs.

### Step 5. Only if still wanted: how taps are handled (screens only)

Act when the finger lands for buttons outside scrolling lists, and keep Home and the Menu
built so a tap only switches to them. Measure with `device-pass.sh` before and after. Not
before Steps 0-4 are measured: it is the small part.

## Order of release

Step 1 alone first (lowest risk, helps every tablet, removes nothing). Then Step 2 group
A. Then Step 3. Step 4 when Step 0 has given its split. Each one: side branch, home
tablet, a day of real use including a drive with Maps, then `main`.

## Readings

(Step 0 fills this in.)
