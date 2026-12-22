# Social ad

Builds the Toddl video ad (TikTok, Reels, Facebook, Instagram) from
the real app. Nothing here ships in the app.

    node tools/ad/capture.js       # films each screen with scripted touches
    python3 tools/ad/compose.py    # cuts the ad: every size and ending

Output lands in `$AD_OUT` (default `/tmp/ad/out`):
`toddl-ad-<size>-<ending>.mp4`.

- **Sizes** (`SIZES` in compose.py): `9x16` for TikTok, Reels and
  Stories; `4x5` for the Facebook and Instagram feed.
- **Endings** (`ENDINGS`): `soon` says "Coming soon"; `now` says "Free
  on the App Store and Google Play". Use `now` only once Toddl is live
  in both stores.
- **The story** (`STORY`): one entry per shot, with its words. Change
  the copy or the order there.

Footage is the plain, non-seasonal look, with Your voice switched on
the way the tester switch does it.

The soundtrack is the Piano game itself: capture.js plays Twinkle
Twinkle in time on the real keys, and that one take runs under the
whole ad. Any piano footage is shown at the ad's own clock, so when
the piano appears, the keys on screen are the notes being heard. The
taps, pops and spoken words of the other shots sit on top.

To put a real voice on the "Dog!" moment, save a recording as
`tools/ad/voice/dog.wav` (or .mp3 / .m4a) and run compose.py again.
Any word the app speaks in a shot can be replaced the same way.

Needs Node with Playwright and Chromium, Python with Pillow, and
ffmpeg. The font is Nunito (SIL Open Font License, `fonts/OFL.txt`).
