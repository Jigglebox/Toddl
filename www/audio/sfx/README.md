# Blocks sound effects

Recorded sound effects for the Blocks game. All come from Kenney's
audio packs (https://kenney.nl), released under Creative Commons Zero
(CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/): free
for personal and commercial use, no attribution required.

| File | Used for | Source file | Pack |
|---|---|---|---|
| `wood-light-1..5.mp3` | a block landing; picking a block up | `impactWood_light_000..004.ogg` | Impact Sounds 1.0 (https://kenney.nl/assets/impact-sounds) |
| `wood-heavy-1..3.mp3` | a brick or a hard landing; a magnet snap | `impactWood_medium_000..002.ogg` | Impact Sounds 1.0 |
| `stretch-1.mp3` | a block stretching before it pops free (soft, quiet, nudged up in pitch as it stretches) | `bong_001.ogg` | Interface Sounds (https://kenney.nl/assets/interface-sounds) |
| `pop-1.mp3`, `pop-2.mp3` | the pop when a block comes free; a new block appearing | `drop_002.ogg`, `drop_003.ogg` | Interface Sounds |

The stretch clip is also low-passed at 1.8 kHz with a 15 ms fade-in
to take the edge off its attack.

Changes from the originals: leading and trailing silence trimmed, a
short fade-out, loudness normalized, converted to mono 80 kbps MP3
(so they decode on every iOS version). About 30 KB in total.
