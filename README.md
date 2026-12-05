# Run Jensen Run

An endless runner in your browser. Jensen sprints through data centers grabbing GPUs. Trump, Elon and Ace run beside him. **Liz** (sheriff hat, tutu, giant gavel) and **The Boss** (whistle, stopwatch) chase him. If they catch him, Liz bonks him with the gavel.

**Play: https://ralpberry-labs.github.io/run-jensen-run/**

> Unofficial fan parody. Not affiliated with or endorsed by NVIDIA or anyone depicted.

## How to play

| | Keyboard | Phone |
|---|---|---|
| Turn at a junction / change lane | ← → or A D | swipe left / right |
| Jump (barriers, gaps) | ↑, W or Space | swipe up or tap |
| Slide (banners) | ↓ or S | swipe down |
| Pause / sound | P, M | buttons |

- Hit one obstacle and you stumble, and the chaser closes in. Hit another before they fall back and you're caught.
- Miss a turn or fall into a gap and the run is over.
- Power-ups: 🧥 leather jacket (smash through everything), 🚀 Elon's rocket (fly), 🤝 Trump's deal (2x GPUs), 🧲 CUDA magnet, 🎁 mystery chip.

## What keeps you running

- **12 levels**, from Garage Startup to The Trillion Club. Each has its own look, a distance goal, and 3 stars (finish, hit the GPU target, finish without stumbling). Liz chases you in levels 1 to 3, The Boss in 4 to 6, and both from level 7. **Endless mode** is there too.
- **Mystery chips** roll common, rare, epic or legendary rewards.
- **Golden GPUs** are rare and worth 25.
- **Combo**: grab GPUs without a miss to climb from x1 to x5.
- **Missions**: three at a time, random rewards, and some pay 3x jackpots.
- **Daily streak**: a bigger bonus each day in a row, plus a free chip.
- **Upgrades**: spend banked GPUs to make power-ups last longer and luck better.
- **Revive**: pay GPUs to keep a run going (the price doubles each time).
- **Cutscenes**: Liz winds up and bonks you (stars circle your head), everyone cheers and confetti flies when you clear a level.

## Why it's fast

- No build step, no framework. Plain ES modules and one vendored copy of [three.js](https://threejs.org) (r170).
- Each track segment is merged into three meshes (floor, solids, glowing lights), so a whole corridor is a handful of draw calls.
- GPUs are one instanced mesh per segment. Characters are sprites. Particles come from one fixed pool. All sounds are synthesized with WebAudio, so there are no audio files.
- Resolution drops on its own if the frame rate dips.

## Run it locally

```bash
python3 -m http.server 8744
```

Then open http://localhost:8744. Add `?mute` for silence and `?bot` for autopilot.

## Files

- `js/world.js`: track generation (segments, junctions, obstacles, GPUs, power-ups)
- `js/main.js`: game loop, physics, input, HUD, the chase, cutscenes, menus
- `js/meta.js`: levels, missions, upgrades, chips, daily streak, save data
- `js/cast.js`: the characters and their animation frames
- `js/fx.js`: particles (sparks, stars, confetti)
- `js/audio.js`: synthesized sound effects and music
- `art/`: original character art made with ChatGPT; `tools/build-assets.py` shrinks it into `assets/`

## License

MIT. three.js is MIT (see `vendor/THREE-LICENSE`).
