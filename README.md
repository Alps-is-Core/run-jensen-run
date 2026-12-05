# Run Jensen Run

An endless runner in your browser. Jensen sprints through an endless data center grabbing GPUs, with Trump and Elon running beside him, while **Liz**, the boss in a sheriff hat, chases him with a gavel.

**Play: https://ralpberry-labs.github.io/run-jensen-run/**

> Unofficial fan parody. Not affiliated with or endorsed by NVIDIA or anyone depicted.

## How to play

| | Keyboard | Phone |
|---|---|---|
| Turn at a junction / change lane | ← → or A D | swipe left / right |
| Jump (barriers, gaps) | ↑, W or Space | swipe up |
| Slide (banners) | ↓ or S | swipe down |
| Pause / sound | P, M | buttons |

- Hit one obstacle and you stumble. Liz catches up. Hit another before she falls back and she catches you.
- Miss a turn or fall into a gap and the run is over.
- Power-ups: 🧥 leather jacket (smash through everything), 🚀 Elon's rocket (fly), 🤝 Trump's deal (2x GPUs), 🧲 CUDA magnet.

## Why it's fast

- No build step, no framework. Plain ES modules and one vendored copy of [three.js](https://threejs.org) (r170).
- Each track segment is merged into three meshes (floor, solids, glowing lights), so a whole corridor is a handful of draw calls.
- GPUs are one instanced mesh per segment. Characters are sprites. All sounds are synthesized with WebAudio, so there are no audio files.
- Everything the game downloads is about 1 MB.

## Run it locally

```bash
python3 -m http.server 8744
```

Then open http://localhost:8744. Add `?mute` for silence, `?bot` for autopilot, `?blocky` for the low-poly box characters.

## Files

- `js/world.js`: track generation (segments, junctions, obstacles, GPUs, power-ups)
- `js/main.js`: game loop, physics, input, HUD, the chase
- `js/cast.js`: the characters (sprites, with blocky 3D models as a fallback in `js/characters.js`)
- `js/audio.js`: synthesized sound effects and music
- `art/`: original character art made with ChatGPT; `tools/build-assets.py` shrinks it into `assets/`

## License

MIT. three.js is MIT (see `vendor/THREE-LICENSE`).
