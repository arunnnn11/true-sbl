# True SBL for iPhone (native SwiftUI)

The native iOS version of True SBL. Same features as the web app, plus a **lock-screen Live Activity and
Dynamic Island** during workouts: elapsed time, the current exercise, "Set 2 of 3", weight x reps, and a
check button that ticks the set and starts your rest timer without unlocking the phone.

- Workouts with sets, reps, weight, RIR, warm-ups, pause/resume, rest timer (with a rest-over alert), PRs
- SBL exercise library and routines, including SBL Bench Day; custom exercises and routines
- Cardio with a pausable stopwatch, distance, pace and MET-based calories
- Bench rank ladder (Sub5, LTN, MTN, HTN, Chadlite, Chad, Gigachad, True Adam) plus a tier for every lift, with heavy bench references
- AI food scan from photos or a video, tuned for Indian food, on the Claude API (`claude-opus-5-5`)
- Body weight log, charts, macro targets from your profile
- Apple Health / Fitness link: imports workouts, steps, energy, heart rate and weight; saves your sessions back
- Two dark themes, Monochrome and Navy & Ice
- Offline-first: everything is stored on the phone. Export and import a JSON backup in Settings.

Needs iOS 17 or later (interactive Live Activity buttons arrived in iOS 17) and a Mac with Xcode 16 or later.

## Install it on your iPhone

You need a Mac. Apple only lets you put your own apps on an iPhone through Xcode.

1. **Install Xcode** from the Mac App Store (free, about 10 GB). Open it once and let it install components.
2. **Get the code.** In Terminal:
   ```
   git clone https://github.com/arunnnn11/true-sbl.git
   cd true-sbl
   git checkout ios-app      # until this branch is merged into main
   open ios/TrueSBL.xcodeproj
   ```
3. **Sign in to Xcode** with your Apple ID: Xcode > Settings > Accounts > + > Apple ID.
4. **Set signing for both targets.** Click the blue **TrueSBL** project at the top of the left sidebar. For the
   **TrueSBL** target and then the **TrueSBLWidgetsExtension** target, open **Signing & Capabilities**, keep
   "Automatically manage signing" on, and pick your team ("Your Name (Personal Team)" for a free Apple ID).
5. If Xcode says the bundle identifier is not available, open `ios/Config/Signing.xcconfig` and change
   `com.arunnnn11.truesbl` to something unique, such as `com.yourname.truesbl`. Both targets pick it up.
6. **Plug in your iPhone** with a cable (or same Wi-Fi after the first time) and unlock it. Pick it in the device
   menu at the top of Xcode.
7. On the iPhone, turn on **Developer Mode**: Settings > Privacy & Security > Developer Mode, then restart.
8. Press **Run** (the play button, or Cmd+R). The first time, the phone may block the app: go to
   Settings > General > VPN & Device Management, tap your Apple ID and tap **Trust**. Run again.

### Free Apple ID vs the $99 developer account

| | Free Apple ID (Personal Team) | Apple Developer Program ($99/year) |
|---|---|---|
| Install on your own iPhone | Yes | Yes |
| How long the app keeps opening | **7 days**, then it stops launching until you press Run in Xcode again (your data stays) | 1 year per build |
| Live Activity, lock-screen check button, Dynamic Island | Yes | Yes |
| Rest-over notifications | Yes | Yes |
| Apple Health / Fitness link | No | Yes |
| Number of devices | 3 | 100 |
| TestFlight / share with friends / App Store | No | Yes |

With a free account, plug in the phone and press Run in Xcode about once a week to re-sign it. Nothing is lost:
your workouts live on the phone, not in the build. Export a backup in Settings now and then anyway.

## Using the lock-screen card

1. Start a workout (a routine or an empty one). The card appears on the lock screen and in the Dynamic Island.
2. It shows the first unticked set. Tap the check to tick it; the rest timer starts and the card moves to the next set.
   Weight and reps come from what you typed, or from last session if you left them empty.
3. Long-press the Dynamic Island for pause/resume and the check button.
4. Finish the workout in the app to save it and see PRs and rank-ups.

If no card shows: iOS Settings > True SBL > Live Activities must be on, and in True SBL Settings,
"Lock-screen workout card" must be on.

## Apple Health and Fitness

On first launch True SBL offers to link Apple Health (also in Settings > Apple Health & Fitness). Once linked,
every time you open the app it:

- pulls Apple Watch / Fitness workouts into your cardio log (runs, walks, rides, swims, HIIT, sports) with time,
  distance, calories and heart rate. Strength workouts from other apps are skipped so nothing is double counted.
- pulls body-weight readings (smart scales) and keeps your body weight current
- shows today's steps, active energy, exercise minutes and heart rate on Home
- saves your finished True SBL lifting sessions, cardio and weigh-ins to Health, so they count toward your rings
  (switch this off with "Save True SBL sessions to Health")

**HealthKit needs the paid Apple Developer Program** ($99/year). A free Apple ID's Personal Team cannot sign an
app with the HealthKit capability, so it is off in the default build and the app works fine without it.
With a paid account, open `ios/Config/Signing.xcconfig`, remove the `//` in front of
`TRUESBL_APP_ENTITLEMENTS = TrueSBL/TrueSBL-Health.entitlements`, and press Run again.

## AI food scan

Open Settings in the app (gear icon on Home), paste a Claude API key and tap Save key. Get a key at
https://console.anthropic.com/settings/keys. The key is stored in the iPhone Keychain and only sent to
api.anthropic.com. Scans are billed to your Anthropic account. Quick add from the Indian food list works offline
without a key.

## Project layout

```
ios/
  TrueSBL.xcodeproj         open this in Xcode
  Config/Signing.xcconfig   bundle id (and optionally your team id)
  TrueSBL/                  the app: models, logic, store, AI scan, views
  TrueSBLWidgets/           the Live Activity + Dynamic Island extension
  Shared/                   compiled into both: activity attributes, the check-button intent, colours
  scripts/gen_xcodeproj.py  regenerates the project file (only needed if you add files outside Xcode)
```

The check button is a `LiveActivityIntent`: iOS runs it inside the app's process (waking the app in the
background if needed), so it updates the same workout you see in the app.
