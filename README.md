# 🌸 Puffling Party — Sweet Isles Adventure

A cute, mobile-first 3D adventure for the browser. Free-roam floating cake islands, collect ⭐ stars from minigames and puzzles, and open candy gates to new areas. No build step, so it runs on GitHub Pages as is.

## Play / deploy
1. Push the folder contents to the root of a GitHub repo.
2. **Settings → Pages → Deploy from branch → `main` / root**.
3. Open `https://<you>.github.io/<repo>/` on your iPhone. Use **Share → Add to Home Screen** to play full-screen.

Three.js (r160) and the Fredoka font come from CDNs, so the first load needs internet.

## World: Sugarplum Meadow
| Island | Gate | Inside |
|---|---|---|
| Sugarplum Meadow (hub) | — | Mayor Puffington (hints), **Flower Lock** puzzle ⭐ |
| Puzzle Garden (NE) | open | **Block Battle** with Blockbun ⭐ |
| Sprinkle Speedway (W) | ⭐ 1 | **Speedway** with Zoomi ⭐ |
| Bumper Bowl (SE) | ⭐ 2 | **Bumper Bowl** with Bumbo ⭐ |
| Star Castle (N) | ⭐ 4 | Ending (for now) |

There are also 24 coins to find. Progress saves to `localStorage`.

## Minigames
- **Block Battle**: falling-block puzzle combat. Clearing 2/3/4 lines sends 1/2/4 junk rows to your rival, and combos add more. Tap the board to rotate, swipe to slide, flick down to hard drop. On-screen buttons work too.
- **Sprinkle Speedway**: a 3-lap kart race against 3 CPUs. The kart auto-accelerates and the stick steers. Drive through `?` gift boxes for 🍬 Sugar Rush (boost), 🍮 Jelly Blob (trap), or ⭐ Star Puff (homing). Boost pads give a free burst.
- **Bumper Bowl**: last puff standing on a crumbling floor. Ⓐ dashes. Flashing tiles are about to fall. A 🍓 Big Berry makes you heavy for a few seconds.

## Controls
- **Touch:** floating joystick (left half of the screen), Ⓐ = jump/talk/action, Ⓑ = run.
- **Keyboard:** WASD/arrows, Space/Z = Ⓐ, Shift/X = Ⓑ. In Block Battle: arrows, ↑ rotates, Space hard-drops.

## Code map
```
index.html            UI shell + import map (three from jsDelivr)
css/style.css         pastel UI, touch controls, overlays
js/main.js            boot, state machine (title → world ⇄ minigame), loop, minigame registry
js/engine/input.js    joystick/buttons/keyboard → Input.move / down / pressed / snapshot()
js/engine/audio.js    WebAudio synth SFX + chiptune loops (no audio files)
js/engine/toon.js     palette, cel-shaded materials, makePuffling() character builder, props
js/engine/ui.js       dialog typewriter, toasts, wipe transitions, countdown, results
js/engine/save.js     localStorage save
js/world/overworld.js islands, bridges, star gates, NPCs, coins, Flower Lock puzzle
js/games/blockCore.js pure deterministic block rules + CPU brain (no DOM)
js/games/blockBattle.js / speedway.js / bumperBowl.js
```

### Adding a minigame
Create a class with `start()`, `update(dt)`, `render(renderer)`, `resize(w,h)`, `dispose()`, `uses3D` and `paused`. When the match ends, call `this.game.finish({ win, title, sub })`. Register it in `MINIGAMES` in `main.js`, then give an NPC `fn: () => this.talkGame('<id>')` in the overworld.

## Roadmap: P2P Co-op and Versus
The code is already set up for this:
- Every player is driven by an input snapshot (`Input.snapshot()` → `{x, y, a, b, ap, bp}`). A remote peer just supplies the same shape.
- Block Battle's rules (`blockCore.js`) are DOM-free and seeded, so both peers can simulate identical boards from the same seed and exchange only inputs.
- Racers and fighters are lists of `{human | cpu}` entries, so a `remote` kind can slot in.

Plan:
1. **Lobby:** PeerJS room code (same approach as N6PhO). The host is authoritative.
2. **Versus:** start with Block Battle (input-only lockstep), then Bumper Bowl and Speedway (host simulates, clients send inputs, host broadcasts state at 20 Hz with interpolation).
3. **Co-op:** a second Puffling in the overworld, shared progress, plus co-op puzzles (two-player pressure pads) and team minigames.
4. **Party mode:** a playlist of minigames with a score tally.
