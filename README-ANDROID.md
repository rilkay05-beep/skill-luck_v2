# Wordle Skill & Luck – Android install guide

This is an installable web app (PWA). Once it is hosted over HTTPS, Chrome on Android adds it to the home screen
and it runs full-screen, with its own icon, offline.

## Host it (pick one, ~2 minutes)
- **Netlify Drop**: go to app.netlify.com/drop and drag the `dist/` folder onto it. You get an https:// link at once.
- **GitHub Pages**: push this folder to a GitHub repo's `main` branch. `.github/workflows/deploy.yml` builds and publishes it.
  (Settings -> Pages -> Source: GitHub Actions.)
- Any static host works (Cloudflare Pages, Vercel, your own server) as long as it serves over HTTPS.

## Install on the phone
1. Open the link in Chrome on Android.
2. Tap the **Install app** button in the app header (or Chrome menu -> *Install app* / *Add to Home screen*).
3. Launch from the home screen. After the first load it works with no connection; your saved games stay on the device.

## Develop
    npm ci && npm run dev      # local dev server
    npm test                   # engine tests
    npm run build              # outputs dist/ (also writes the offline file list into dist/sw.js)

## What changed for mobile
- "Install app" button (native Android install prompt).
- Whole app, including the analysis worker, is precached, so it works fully offline after the first visit.
- Manifest: stable id, portrait orientation, categories; light/dark browser-bar colours.
- Touch polish: 44px tap targets, 16px inputs, no double-tap-zoom delay, no pull-to-refresh bounce, safe-area padding.

## Scoring notes
- Skill compares your guess with every guess the bot would consider, ranked by information (bits + chance to win).
  The best guess scores 99 and the score falls steadily down the ranking; it is also capped by (your value / best value)^2.
- Only answer-list words count as possible solutions while any remain, so with one such word left any other guess scores 0.
