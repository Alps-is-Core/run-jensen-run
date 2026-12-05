# Run Jensen Run

An endless runner in your browser. Jensen sprints through data centers grabbing GPUs. Trump, Elon and Ace run beside him. **Liz** (sheriff hat, tutu, giant gavel) and **The Boss** (whistle, stopwatch) chase him. If they catch him, Liz bonks him with the gavel.

**Play: https://alps-is-core.github.io/run-jensen-run/**

> Unofficial fan parody. Not affiliated with or endorsed by NVIDIA or anyone depicted.

## How to play

| | Keyboard | Phone |
|---|---|---|
| Turn at a junction / change lane | ← → or A D | swipe left / right |
| Jump (barriers, gaps) | ↑, W or Space | swipe up or tap |
| Fire ability (meter full) | E | double-tap |
| Slide (banners) | ↓ or S | swipe down |
| Pause / sound | P, M | buttons |

- Hit one obstacle and you stumble, and the chaser closes in. Hit another before they fall back and you're caught.
- Bumping a wall (a swipe with no turn there) never ends the run: it just brings the chaser closer.
- Miss a turn or fall into a gap and the run is over.
- Power-ups: 🧥 leather jacket (smash through everything), 🚀 Elon's rocket (fly), 🤝 Trump's deal (2x GPUs), 🧲 CUDA magnet, 🎁 mystery chip.

## What keeps you running

- **12 levels**, from Garage Startup to The Trillion Club. Each has its own look, a distance goal, and 3 stars (finish, hit the GPU target, finish without stumbling). Liz chases you in levels 1 to 3, The Boss in 4 to 6, and both from level 7. **Endless mode** is there too.
- **Mystery chips** roll common, rare, epic or legendary rewards.
- **Golden GPUs** are rare and worth 25.
- **Combo**: grab GPUs without a miss to climb from x1 to x5.
- **Missions**: three at a time, random rewards, and some pay 3x jackpots.
- **Ziplines**: the whole team grabs the cables and flies over a chasm; lean to grab GPUs.
- **Power meter**: GPUs fill it; double-tap (or E) to fire your chosen ability.
- **Score multiplier**: every objective you finish adds +1, forever.
- **Gems**: Save Me after a crash for 1, 2, 4, 8 gems.
- **Head Start / Mega Head Start**: blast 1,000 or 2,500 m at the start of a run.
- **Red and blue GPUs** (worth 2 and 3) with the GPU Value upgrade.
- **Upgrades**: spend banked GPUs to make power-ups last longer and luck better.
- **Cutscenes**: Liz winds up and bonks you (stars circle your head), everyone cheers and confetti flies when you clear a level.

## Why it's fast

- No framework. The ES modules in `js/` and [three.js](https://threejs.org) (r170) are bundled by esbuild into one minified file, `game.min.js` (about 150 KB gzipped), so the page needs one script request.
- Only one running frame per character blocks loading. Every other frame streams in during play.
- Each track segment is merged into three meshes (floor, solids, glowing lights), so a whole corridor is a handful of draw calls.
- GPUs are one instanced mesh per segment. Characters are sprites. Particles come from one fixed pool. All sounds are synthesized with WebAudio, so there are no audio files.
- Resolution drops on its own if the frame rate dips.

## Run it locally

```bash
npm install
npm run build
python3 -m http.server 8744
```

Run `npm run build` again after any change in `js/`; it rewrites `game.min.js` and the cache stamps in `index.html`.

Then open http://localhost:8744. Add `?mute` for silence and `?bot` for autopilot.

## Files

- `js/world.js`: track generation (segments, junctions, obstacles, GPUs, power-ups)
- `js/main.js`: game loop, physics, input, HUD, the chase, cutscenes, menus
- `js/meta.js`: levels, missions, upgrades, chips, abilities, utilities, save data
- `js/cast.js`: the characters and their animation frames
- `js/fx.js`: particles (sparks, stars, confetti)
- `js/audio.js`: synthesized sound effects and music
- `art/`: original character art made with ChatGPT; `tools/build-assets.py` shrinks it into `assets/`

## License

MIT. three.js is MIT (see `vendor/THREE-LICENSE`).
