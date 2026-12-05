# True SBL

A phone-first web app (PWA) for science-based lifting (SBL): workouts with sets, reps, weight and RIR,
SBL routines, pause/resume, rest timer, PRs, cardio with pausable stopwatch, and an AI food scanner
(photo or video) tuned for Indian food, built on the Claude API (claude-opus-5-5).

## Native iPhone app
A native SwiftUI version with a lock-screen Live Activity and Dynamic Island for workouts lives in [`ios/`](ios/README.md).
Build it with Xcode on a Mac; the steps are in `ios/README.md`.

## Run it yourself
Any static host works (Netlify, Vercel, GitHub Pages, Cloudflare Pages), or locally:

    python3 -m http.server 8000   # then open http://localhost:8000 on your phone (same Wi-Fi) or desktop

On a phone, use "Add to Home Screen" to install it like an app. It works offline except for AI scans.

## AI food scan
Outside claude.ai the scanner needs a Claude API key: open Settings and paste it (get one at console.anthropic.com).
The key stays in that browser's local storage and is sent only to api.anthropic.com. Inside claude.ai, no key is needed.
A key in a browser is visible to anyone using that device, so do not ship this publicly with your own key baked in.

## Tests
    npm install
    node --test tests/unit.test.js
    node --test --test-concurrency=1 tests/e2e.test.js   # needs Chrome at /usr/bin/google-chrome
