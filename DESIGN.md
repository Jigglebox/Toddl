# Toddl — Design Document

Calm, Montessori-inspired games for toddlers (roughly ages 1–3), built as a
mobile-first web app.

## Design philosophy: low stimulation, high engagement

Most toddler apps compete for attention with saturation, speed, and noise.
Toddl goes the other way. Engagement comes from *agency* — the child causes
every single thing that happens on screen — not from spectacle.

**The rules everything follows:**

1. **The child drives.** Nothing important happens without a touch. There are
   no autoplaying sequences, no characters demanding attention, no cut-scenes.
2. **Slow, trackable motion.** Bubbles rise at ~20 px/second. Animations use
   long, gentle easing. A two-year-old's visual tracking gets time to work.
3. **Muted palette.** A warm cream ground (`#faf6ef`) with desaturated sage,
   dusty blue, blush, butter, and lilac. No pure primaries, no flashing, no
   rapid color changes.
4. **Quiet audio.** All sound effects are synthesized soft sine/triangle
   tones on a pentatonic scale (so overlapping notes always harmonize),
   played at low gain. Instead of a looping music track, a generative
   music-box lullaby plays single soft bell notes that wander the
   pentatonic scale every few seconds — never a beat, never a repeat,
   always consonant (toggleable in the grown-ups panel). Every spoken
   word ships as a pre-recorded natural voice clip (calm neural TTS,
   loudness-normalized, slightly slowed) so the voice is warm and
   identical on every device — system speech synthesis is only a
   fallback, with the most natural available voice auto-selected.
5. **No fail states, ever.** A shape dropped in the wrong place drifts calmly
   back — a soft downward tone, never a buzzer. Montessori materials are
   self-correcting; the material itself shows the answer.
6. **No scores, timers, streaks, levels, ads, or purchases.** Nothing that
   manufactures urgency or compulsion. Rounds simply and quietly renew.
7. **One skill per activity** (Montessori "isolation of difficulty"): each
   game isolates a single property — object names, shape, color, or number.
8. **Big and forgiving.** Minimum ~96 px touch targets, generous snap radii
   (~55% of piece size), whole-element hit areas.
9. **A living world, softly.** Every scene has layered scenery — a
   breathing sun-glow, clouds that take minutes to cross the sky, rolling
   hills — and every touchable thing idles with a slow bob or sway. Alive
   enough to be mesmerizing, never fast enough to distract from the
   child's own actions.
10. **Two ways to play, no menus mid-play.** A big **Shuffle Play**
    pill on the home screen wanders from game to game by itself: when
    an activity reaches a natural resting point (eight bubbles popped,
    two puzzles done, two sorts done, all five garden beds watered, a
    song played) the next one gently crossfades in — chosen at random
    from the games the grown-ups left switched on, never the one just
    played — and a 70-second visit timer rotates play anyway if a child
    just pokes around. Picking a **single game** from the home screen
    stays on that game: a finished round lingers for 10 seconds to be
    enjoyed, then the stage dips out and comes back with a fresh round,
    and a long visit (two minutes) resets it too. The grown-ups panel's
    per-game toggles govern Shuffle Play, so any game the child isn't
    enjoying can be dropped from it (with a safe fallback if everything
    is switched off).
11. **Landscape, on a lap.** Toddlers don't hold phones; they set them
    down. The native apps lock to landscape, the PWA manifest requests
    it, and in a portrait browser a calm "turn me sideways" screen shows
    instead of a broken layout.

## The activities

### 1. Bubbles — vocabulary & cause-and-effect
Iridescent soap bubbles in a mix of sizes and soft pastel tints (rose, sky
blue, mint, gold, violet, aqua, clear — up to 7 at a time, replenished
within half a second of every pop) drift slowly up the screen, each
carrying a familiar object: dog, cat, apple, moon, boat… Tap one and it
POPS — a real burst of filtered noise over an air-thump, tactile but never
harsh — leaving a ripple ring while a dozen tiny bubbles scatter and
tumble all the way down to the ground. The object springs free with its
written and spoken name.

During the galaxy night, every bubble passenger wears a tiny astronaut
helmet (a glass dome with a visor shine and an antenna bead), and the
music-box lullaby gives way to a vast slow score: organ-like chords in
open fifths — C, A minor, F, G — swelling over five seconds and
dissolving over eight, voices detuned a hair so they shimmer.
Interstellar awe at lullaby volume; the music-box returns at dawn.

**The moon secret:** popping the moon bubble opens a full **360° window
into space** built from real astrophotography, graded to the violet base
of a classic galaxy wallpaper — stars stay white-hot while the gas goes
deep purple, blue, and magenta with golden rims.

**Real 3D depth, one designed scene.** The whole sky is a single
continuous piece of real astrophotography (the North America / Pelican
Nebula, ~5300px source), graded to a violet base and mirror-tiled into a
seamless 360° — every pixel of the sphere is nebula, no gaps and no
collaged fragments. Depth comes from the scene itself: its own brightest
gas is extracted (luminance→alpha) and floats in front, larger and
half-a-sky offset, at a faster parallax rate — identical material at two
depths, so it reads as one dimensional place. Three fields of glowing
star dust drift closer still (rates 1.45/1.7/2.0), the nearest as soft
out-of-focus bokeh, and the whole stack breathes on a 46-second cycle
like a slow dolly through the dust. The Orion Nebula hangs somewhere in
the sphere as a single magenta heart — a landmark to discover by turning
around. Only twinkle sparkles and shooting stars are runtime-generated.

**Turning the phone actually looks around the sphere.** Device orientation
is converted to a true view direction (rotation matrix → azimuth +
elevation), so the sky pans exactly opposite the phone's motion, wraps
seamlessly through full 360° turns, and tilts up and down — like holding a
window into space. iOS motion permission is requested from the very pop
gesture that opens the night; without a gyroscope, dragging a finger pans
the view, and after four idle seconds the sky slowly revolves on its own
(a full turn in about four minutes). The bubbles keep drifting in front of
it all. It's the one deliberately awe-scaled moment in the app —
otherworldly, but still slow and quiet. The visit timer resets when it
triggers so the night gets a full stretch of play, and the next visit to
Bubbles dawns back to day.

- *Teaches:* object vocabulary, pointing/tapping precision, visual tracking,
  cause-and-effect.
- *Details:* themes are dealt from a shuffled bag so words rotate evenly;
  unpopped bubbles quietly recycle off the top; pop sound is a randomized
  pentatonic slide so repeated popping stays pleasant.

### 2. Shapes — form recognition (a digital form puzzle)
Three chunky pastel shapes sit at the bottom; matching dashed outlines wait
above. The child drags each shape into its outline. On pickup and placement
the shape's name is spoken.

- *Teaches:* shape recognition and names, drag control, visual matching.
- *Self-correction:* a miss drifts gently back to its start; a match snaps in
  with a two-note rising cue. Completing a round drifts a few soft stars up
  and lays out a new set of three (from circle, square, triangle, star, heart).

### 3. Colors — first sorting work
Two bowls in different muted colors, six matching balls scattered above.
The child drags each ball into the same-colored bowl, where it settles in
with the color spoken aloud. Like the shape puzzle, the right bowl is
magnetic: it glows and beckons as the ball nears, sucks it in mid-drag
once it's close enough (no precise drop required), and celebrates with
the same bright golden flash.

- *Teaches:* color matching and names, categorization (the classic first
  Montessori sorting exercise: two categories, one isolated property —
  every item is the same ball shape, only color varies).
- *Colors used:* muted red, blue, yellow, green — a rotating random pair
  each round.

### 4. Garden — a seasonal vegetable patch and a watering can
Five beds across the bottom, each with a seedling and a little droplet
gauge beside it. A watering can floats at the left, glowing softly: the
invitation. Touch anywhere and the can flies to the finger and tips to
pour; drag it over a bed and the water lands on the **soil** (the gauge
only shows how much the bed has drunk — the stream never aims at it).
The crop grows *while* the water is landing — its character scales
smoothly from small to big as the bed drinks, wiggling happily the whole
time water is hitting it (soft bell notes mark the way). The pour
itself sounds like a trickle: a thin hiss under a patter of tiny droplet
ticks and rising plinks. When a bed's droplet is full the crop ripens
with a bounce and a sparkle, Toddl says
its number — the first bed finished is "one", the next "two" — and then
its name ("tomato"), and the number stays above it. Water on the path
between beds simply soaks in.

**Every bed is a different thirst.** Each needs a different amount of
water (about 1.5–4 seconds of pouring), and the thirstier the bed, the
bigger its crop grows — patience makes bigger things.

**One art style.** The can and every crop are characters from the
approved sprite set in `resources/garden-characters/` (flat pastel kawaii
with little dot faces, shipped as WebP in `www/img/garden/`): watering
can, strawberry, pea, lettuce, carrot, tomato, blueberry, pumpkin, apple,
broccoli, cabbage, orange. Nothing hand-drawn is mixed in; crops without
an approved sprite simply aren't in the game yet. Display size follows
the pack's rule (0.30 × stage height × per-crop scale), times the bed's
thirst.

**The sky follows the seasons**, and each season draws its five crops
from the approved set: spring (strawberry, pea, lettuce, carrot,
blueberry) under drifting blossom petals; summer (tomato, blueberry,
strawberry, pea, carrot) under a big warm sun; autumn (pumpkin, apple,
broccoli, carrot, cabbage) with leaves tumbling down; winter (cabbage,
orange, broccoli, apple, lettuce) with snow falling on white hills. The
first visit shows the real season; each visit after moves one season
along, and Toddl names the season as it opens.

Once all five are ripe the garden bounces in a chime, the child can tap
any crop to hear its name, and the next activity drifts in after a
short stretch of play or a quiet pause.

- *Teaches:* counting 1–5 by completion (the numbers arrive in order no
  matter which bed is watered first), real cause-and-effect (growth
  happens only while water is actually landing), patience, and the
  vocabulary of fruits, vegetables, and seasons.
- *Calm by design:* one can, one stream, one thing growing at a time
  under the finger; one character per crop in one art style; the drifting
  season particles are few and slow.

### 5. Piano — letters & pitch
Eight big white keys, C to C, each wearing its letter on a Boomwhacker-
style pastel color band (C rose, D amber, E butter, F sage, G blue,
A lilac, B pink). Press a key: it dips, a warm synthesized piano note
sounds, and a little "♪ C" floats up from the key in its color — the
letter and the pitch arrive together, with no voice talking over the
music. (A pitch-shifted singing voice was tried and retired: shifting
a speech voice to each note warps its formants into something deeply
uncanny, so the piano keeps its human silence and lets the tones sing.)

- *Teaches:* letter names paired with pitch, cause-and-effect, early
  musical exploration.
- *Details:* full multi-touch (chords welcome — every finger plays) and
  sliding a finger across the keys plays a glissando; free play with no
  sequence and no wrong keys; flows onward after ~26 notes or the
  visit timer.
- *Chords:* when several fingers land together (within a 90 ms window),
  every tone sounds — but instead of a pile of letters, one larger
  "♪ C Chord" floats up spanning the pressed keys (the chord is named
  from its lowest note). One finger sliding across keys stays a
  glissando with per-note floats. The piano tones are fully polyphonic
  and always ring out their full natural decay.
- *Follow the shimmer:* each visit picks a random song the child will
  recognize — Twinkle Twinkle, Mary Had a Little Lamb, Row Row Row
  Your Boat, the ABC song, Hot Cross Buns, London Bridge, Old
  MacDonald — and the next note's key shimmers like scales under
  sunlit water (a wandering caustic glow plus a scatter of twinkling
  glints, rebuilt fresh for every note)
  (a quiet title pill tells grown-ups which tune it is). Press the
  shimmering key and the shimmer hops onward; press anything else and
  the piano just plays, the hint waiting without comment. No
  instruction and no failure — the shimmer is simply the most
  interesting thing to poke, and poking it in order happens to play a
  real song. Following the song keeps the visit alive (only free-play
  poking counts toward flowing on). Finishing one earns a chime and a
  scatter of dancing notes, then play moves to the *next* song in the
  list (wrapping around), so playing through gives a tour of the whole
  songbook — and since Twinkle and the ABC song share a melody, they
  sit far apart in the running order.

### 6. ABC — letter shapes through the hand

One big capital letter stands in the middle of the screen, built from
two to four chunky lines (A is two legs and a crossbar). Every line
waits pale and empty with a dotted guide down its middle and a warm
halo breathing around it: *touch me*. Touch a line and color runs
along it from the end that was touched, with a bell note that climbs
with each line. Nothing needs lifting: one finger dragged anywhere
across the screen fills every line it crosses, and fast swipes are
walked in small steps so none is skipped.

When the last line fills, the letter cheers, stars burst outward, and
Toddl says the letter's name. Then it shrinks away toward the top-left
corner and the next letter grows in from the top-right. Two small
chips make that concrete: the letter just finished sits top-left
(beside the home button), the letter coming next top-right. They are
display only, so a stray tap can't skip the alphabet about.

- The alphabet runs A to Z, wraps, and **carries on from where the
  child left off**, across visits and across app launches.
- **The whole alphabet turns on a wheel down the right edge.** The
  current letter sits in a window in the middle of the drum, its
  neighbors shrinking away above and below. Only a drag turns it: the
  letters follow the finger, each one rolling into the window rings a
  soft piano note (low at A, high at Z) with a light buzz, and letting
  go goes to the letter in the window. A tap, or a palm resting on it,
  changes nothing, so stray touches can't skip the alphabet, yet A is
  always one drag away. Touches that begin on the wheel never color
  the big letter.
- A single game of ABC simply keeps walking the alphabet; Shuffle Play
  moves on after three letters.
- No order to the lines, no wrong touch, no timer — a digital cousin of
  Montessori sandpaper letters.

### 7. Blocks — a 3D building sandbox

A soft rug in a calm room, seen from above at an angle. Four shape
buttons down the left edge (square, rectangle, circle, triangle) drop
a cube, a brick, a cylinder or a roof onto clear rug near the middle
of the view. No voice here, only the sounds of the blocks. There is no goal:
just building.

- **Drag empty space to walk around the build.** One finger turns the
  camera and tilts it (never below the floor). No pinch. The camera
  frames the whole pile on its own and eases further out as the build
  spreads and grows, within limits.
- **Drag a block to carry it.** It lifts a little off the ground and
  follows the finger. Over another block, it rises and rides on top of
  it, so a flat touch can still stack in 3D. In the hand a block is a
  ghost to the others: however fast it comes in, it can never shove or
  topple a tower.
- **Magnets.** While a block is carried, a pulsing gold patch the size
  of its own face shows exactly where it will cling (a cube's square on
  the side of a brick, say), both blocks warm up, and a pale ghost shows
  where it will land. Point at the side of a block and the carried one
  sticks to that face at that height, even with nothing underneath.
  Along a longer face it settles into a slot: centered, or flush with
  either end. Let go and it pulls in with a soft two-note click, then
  welds to every block it touches.
- **Towers move as one, or come apart like jelly.** Grab a welded block
  with a firm, fast drag and the whole tower comes along. Pull it
  slowly and the tower stays put while the block stretches toward the
  finger, thinning and glowing, with a soft stretching sound,
  until it POPs free and wobbles back into shape. A second finger on
  the tower holds it still, so two hands can pull a block off too.
- **Gentle physics.** Gravity is about 70% of real, so things fall
  slowly enough to watch, and speeds are capped so nothing is flung.
  Welds are strong. A tower falls only when a block it stands on is
  popped out from under it.
  A fallen tower stays magnetic: a cube or brick lying on its side or
  end takes new blocks on its top and sides like an upright one (a
  lying cylinder's round side and a tipped roof's slopes don't).
- **Wooden ABC blocks.** Natural grain, a painted frame and an embossed
  letter (A, B, C… in the order they are spawned) on cubes and bricks,
  painted bands on cylinders, painted roofs. All drawn once onto small
  canvases, so no image downloads.
- **Real recorded sounds, no voice.** Wood knocking on wood when blocks
  land (louder for harder hits, throttled so a falling tower clatters
  rather than roars), a wooden clunk for a magnet snap, a soft leathery stretch
  while a block is pulled, and a pop. All free for commercial use,
  listed with their sources in `www/audio/sfx/README.md`.
- **Take one away.** A round minus button sits alone in the bottom
  right corner, clear of the adding buttons. Each press shrinks away
  the newest block (never one in the hand); anything standing on it
  falls. It dims when the rug is empty.
- **Christmas.** With the Christmas theme on, the same wooden blocks
  are painted in reds, greens and gold, every other letter becomes a
  little picture (star, tree, snowflake, present), cylinders wear
  candy-cane stripes, and the rug turns red on a snowy floor ringed by
  small fir trees in Santa hats and twinkling lights, under the
  theme's falling snow and string of lights.
- Up to 40 blocks; past that the oldest gently shrinks away.
- In single-game mode, building keeps the round alive. The rug only
  resets after two quiet minutes, never mid-build.
- The 3D engine (three.js + cannon-es, ~180 KB gzipped, built by
  `resources/vendor-3d/build.sh`) loads only when Blocks first opens,
  so the other games start no slower.

## Themes: Christmas

One switch in the grown-ups panel (Themes → Christmas theme) gives the
whole app a winter coat. It is on by itself through December until a
grown-up makes their own choice, which is then remembered. The theme
is free and complete; nothing in it is held back.

- **Everywhere:** pale winter skies, snow-covered hills, small lit
  Christmas trees at the edges, slow falling snow and a string of
  softly breathing lights across the top. The home screen gets the
  same lights and snow, snow caps on the cards and a hat on the title.
- **Santa hats** on the bubbles and the characters: every bubble, every
  garden crop and the watering can, the piano lid, the ABC letter.
- **Music:** the wandering lullaby gives way to a music box of carols —
  Jingle Bells, Deck the Halls, We Wish You a Merry Christmas, O
  Christmas Tree, Joy to the World, Away in a Manger, Jolly Old Saint
  Nicholas, The First Noel — one soft bell note at a time with a long
  breath between songs. All are public-domain melodies.
- **Bubbles** carry Christmas things (Santa, snowman, present,
  reindeer…), and a popped bubble's hat tumbles down to the snow. The
  moon is replaced by a **Christmas tree bubble: pop it and the day
  turns into a night at the North Pole** — aurora, far mountains, and
  Santa's workshop glowing in the snow, with Santa waving, elves
  hammering and carrying presents, the great tree, the candy-striped
  pole, a loaded sleigh with two reindeer and a row of elf cottages. It
  is the same turn-the-phone 360° parallax world as the galaxy, drawn
  in flat soft SVG (`northpole.js`), and the music becomes Silent Night
  over slow chords.
- **Shapes** become a tree, star, bell, ornament, present, stocking and
  snowman. **Colors** sorts baubles into snow-rimmed bowls with holly.
  **Garden** is always winter, drawing its crops from the whole year.
  **Piano** leads through carols that fit its eight keys. **ABC** fills
  in holly red, pine green, gold and frost blue.

**The one thing for sale.** Below the switch is a thank-you pack,
*Green Santa hats* ($2.99, one-time): the only difference is that green
hats take turns with the red ones. The panel says exactly that, shows
both hats, and carries a short personal note. It can only be bought
inside the App Store / Google Play builds; once owned it becomes a
switch, and it restores itself on a new device.

## For grown-ups

A parent gate ("grown-ups — hold", press-and-hold 2 seconds — a gesture
toddlers don't sustain) opens a small panel with sound/voice/lullaby
toggles, the per-game Shuffle Play toggles, an **Update** row, and a note
encouraging co-play. Settings persist in `localStorage`.

**Updates without reinstalling.** Every build is stamped with its git sha
(`resources/stamp-version.sh`, run by CI). The panel compares the running
stamp with the server's `version.json` and says either "You have the
latest version" or "Update available", and the Update button throws away
the offline copy (caches + service worker) and reloads straight from the
network. The store apps (Play AAB, iOS) bundle `www/` (no `server.url`), so
they work offline from first launch and update through the stores; there
the row shows the version and the button is hidden. The sideloaded test
APK is built with `server.url` pointing at the live site (CI only), so its
Update button works like the web app's.

## Languages

English is built in. Every other language is free and is two things:

- **Text** (`www/lang/<code>.js`, a few KB, inside the app): the words
  Toddl shows, what the voice says for each line, the alphabet (Spanish
  adds Ñ to the ABC game), note names for the piano (Do Re Mi), and the
  grown-ups menu. The English text in the markup and code is the lookup
  key, so a missing translation just shows English.
- **A voice pack** (`packs/<code>/*.mp3`, built into one
  `packs/<code>.pack` file on the website at deploy time, under 1 MB):
  every spoken line in that language. Packs are **never inside the store
  apps** and are downloaded only when a grown-up picks the language, on
  the first-launch card or in Grown-ups > Settings > Language. After that
  the pack is a file on the device and the language works offline.

Rules:

- Nothing is downloaded until a grown-up picks a language. The download
  is one plain file request to Toddl's own website and sends nothing.
- A language only switches on once its voices are safely on the device;
  a failed download leaves everything as it was and says so.
- A grown-up's own recordings (Your voice) are kept per language, so
  "dog" recorded in English never answers for "perro". The birthday
  message is the same in every language.
- Changing the language reloads the page, so nothing has to re-render.

Adding a language: write `www/lang/<code>.js` (copy `es.js`), list it in
`index.html` and `sw.js`, put `<code>: all` in `tools/voice/redo.txt` on
a branch to render its voices (one line per language; they render side by
side), and check `tools/voice/report-<code>.json`. Toddl has Spanish,
French, German, Portuguese (Brazil) and Italian.

### Voice line review (testers)

`review.html` on the website lists every spoken line of each language
with a play button, an approve / reject mark and a note, so a native
speaker can check a voice pack; `?lang=es` opens it on one language.
It reads the same line list, language files and `.pack` files as the
app. Every mark, note and the tester's name is kept in their browser
and saved as they go to Toddl's review storage (a Supabase project of
its own; tables and functions in `tools/review/schema.sql`), so a
half-finished review is still seen. Testers can write but not read.
`review.results.html` shows all reviews live to whoever holds the
results key (`#key=...` once, then kept in that browser). Its source is
`tools/review/`; only the Pages deploy copies it into the site, so the
store apps never contain it and never talk to the storage. To try it
locally: `node tools/packs/build.js www/packs && cp tools/review/review.* www/`.

Fixing what a tester rejects: put the lines in `tools/voice/redo.txt`
(`de: dog cake`). A redo renders fresh takes in the usual excited style
and two calmer ones, and keeps the take that sounds most native on its
own (`score()` in `tools/voice/generate.py`; the numbers are in the
report). Where the voice reads a word the wrong way, give it spellings
to try in the language file's `tts.say` (German "Rentier" came out
French until it was spelled "Renntier"); `tts.slow` lists lines that
were rushed. Then raise the language's `packVersion`, so devices that
already have the pack fetch the new one at their next launch, and list
the lines in `tools/review/review.redone.js`: the review page then puts
them first for a tester who has already been through, asking for a new
mark, and the results view shows them as waiting for a recheck. The
checker passing a take does not make it right; only a listener does.

**Welcome.** On first launch, once the language is settled, one card
tells the grown-up three things (pick a game or Shuffle play, hold the
grown-ups button for settings, how to lock the screen). *Start playing*
closes it for good (`toddl-welcomed` in `localStorage`). There is no
tutorial for the child: the games explain themselves.

**Rate and Share.** Support Toddl ends with *Rate Toddl* and *Share
Toddl*. Rate opens the app's own store page (Google Play on Android, the
App Store's review sheet on iOS; hidden on the website). Share opens the
system share sheet (`@capacitor/share`) with one line about Toddl and the
store link. Both sit behind the gate like every other way out of the app,
and Toddl never prompts for a rating by itself.

## Toddler-proofing

- Android Back (`@capacitor/app`) steps out one layer at a time: the
  recorder, then a game or the grown-ups menu back to the home screen.
  On the home screen it asks "Leave Toddl?" with a big *Keep playing* and
  a small *Leave*; the question closes itself after 8 seconds, so a stray
  swipe never closes the app.

- Pinch-zoom, double-tap zoom, long-press menus, scrolling and text
  selection are all suppressed, and every raw touch gesture is swallowed
  at the document level so a resting palm can't scroll or rubber-band.
- Drags listen only to the *first* finger down (`isPrimary`) — extra
  fingers brushing the screen can't hijack a shape or ball mid-drag.
- OS edge gestures are blunted natively: iOS defers all screen-edge
  system gestures (an edge swipe shows only a grabber and needs a second
  deliberate swipe — enough to stop Notification Center pulls and
  accidental app exits), and Android runs sticky-immersive with system
  bars hidden. For a fully locked session, the grown-ups panel points
  parents to Guided Access (iOS) / app pinning (Android).
- `display: fullscreen` PWA manifest; parents can add to home screen and use
  the OS's Guided Access / app pinning for full lockdown.
- The home button on game screens is small and corner-placed so accidental
  exits are rare (deliberately not parent-gated so an older toddler can
  switch activities themselves).
- `prefers-reduced-motion` collapses all animation.

## Technical shape

- **Zero dependencies, no build step.** Plain HTML/CSS/JS with classic
  scripts. Serve the folder (or open over any static host) and it runs.
- **Art is inline SVG / CSS** (plus the garden's approved sprite set and
  the galaxy photography) and all sound effects are
  WebAudio-synthesized. The only binary assets are the ~42 spoken-word
  clips in `www/audio/words/` (≈0.3 MB total), generated offline with
  Piper neural TTS (`en-us-lessac-medium`, slowed ~15%, silence-trimmed,
  loudness-normalized to −20 LUFS). Regenerate or re-record them freely —
  the app just plays `<slug>.mp3` for each word, so a parent's own
  recorded voice works too.
- **Offline-first PWA:** a cache-first service worker precaches everything on
  first visit — important for the "toddler on a plane" use case. The cache
  is named after the build stamp and precached straight from the network,
  so each deploy is picked up cleanly; the grown-ups' Update button forces
  it immediately.
- Each game is a self-contained module exposing `start(stageEl)` / `stop()`;
  the shell (`js/main.js`) owns navigation, the parent gate, audio unlock,
  and re-layout on rotation.

## Ideas for later

- Sound-matching game (tap the animal that made the sound) — Montessori
  sensorial/auditory work.
- Size grading (nesting circles, big-to-small) — the digital pink tower.
- A daily "quiet mode" schedule for parents (dimmer palette, no speech).
- Localization of the spoken/written vocabulary.
