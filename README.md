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
| Sugarplum Meadow (hub) | — | Mayor Puffington (hints), **Flower Lock** puzzle ⭐, **Bea's Boutique** |
| Puzzle Garden (NE) | open | **Block Battle** with Blockbun ⭐ |
| Sprinkle Speedway (W) | ⭐ 1 | **Speedway** with Zoomi ⭐ |
| Bumper Bowl (SE) | ⭐ 2 | **Bumper Bowl** with Bumbo ⭐ |
| Cupcake Cove (SW) | ⭐ 3 | **Cupcake Catch** with Sprinkles ⭐ |
| Sky Hop Hills (S) | ⭐ 4 | **Sky Hop** with Hoppy ⭐ |
| Star Castle (N) | ⭐ 6 | Ending (for now) |

There are 32 coins to find, a minimap in the corner, butterflies, dust puffs and sparkles. Coins buy hats and fur colors at the Boutique, and your outfit shows up in every minigame. Progress saves to `localStorage`.

## Minigames
- **Block Battle**: falling-block puzzle combat. Clearing 2/3/4 lines sends 1/2/4 junk rows to your rival, and combos add more. Tap to rotate, swipe to slide, flick down to hard drop.
- **Sprinkle Speedway**: 3-lap kart race vs 3 CPUs. The stick steers, `?` boxes give 🍬 boost / 🍮 jelly trap / ⭐ homing puff.
- **Bumper Bowl**: last puff standing on a crumbling floor. Ⓐ dashes, 🍓 makes you heavy.
- **Cupcake Catch**: drag the basket for 45 s, catch treats, dodge 🥦 and 🍋, chain catches for x2/x3 combos. Beat Sprinkles' score.
- **Sky Hop**: lane runner. Swipe left/right for lanes, swipe up or tap to jump, 3 hearts, ❤️ pickups, coins. Reach the finish line.
- **Party Mode** (title screen): 3 random minigames in a row, 3 points for a win (2 for 2nd and 1 for 3rd in race and bowl), coins at the end. Best score is saved.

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
js/engine/save.js     localStorage save (stars, coins, outfits, best scores)
js/engine/shop.js     boutique items + outfit options used by every game
sw.js                 offline cache (game files network-first so pushes always win)
js/world/overworld.js islands, bridges, star gates, NPCs, coins, Flower Lock puzzle
js/games/blockCore.js pure deterministic block rules + CPU brain (no DOM)
js/games/blockBattle.js / speedway.js / bumperBowl.js / cupcakeCatch.js / skyHop.js
```

### Adding a minigame
Create a class with `start()`, `update(dt)`, `render(renderer)`, `resize(w,h)`, `dispose()`, `uses3D` and `paused`. When the match ends, call `this.game.finish({ win, title, sub })`. A result can include `stat` (best-score tracking) and `bonusCoins`. Register it in `MINIGAMES` in `main.js` (Party Mode picks it up automatically), then add an island and give an NPC `fn: () => this.talkGame('<id>')` in the overworld.

## Online Co-op and Versus (P2P)
Two players, any two devices. From the title screen tap **Co-op** or **Versus**:
1. One player taps **Create room**, then **Text invite** to send the code plus a game link by Messages (or reads out the 4-letter code). Opening the link joins the room automatically.
2. The other taps **Join room** and types it in.
3. The host's game picks a 3-round playlist and both phones play it together. Win a round = 3 pts, tie = 1 (Versus), loss = 0. Points turn into coins at the end.

Rules per game:
- **Block Battle (VS):** both sides play from the same piece seed; boards are mirrored live and line clears send junk.
- **Cupcake Catch:** same seeded drops. VS: higher score wins. Co-op: combined score must reach the goal.
- **Sky Hop:** same seeded course with a ghost of your friend. VS: finish first / fastest. Co-op: 5 shared hearts, both must finish.
- **Speedway:** your friend's kart replaces Taffy. VS: best time wins. Co-op: your two places must sum to 4 or less.
- **Bumper Bowl:** host simulates, guest sends input. VS: last human standing. Co-op: knock out all the CPUs.

**Play a Game** on the title screen lets you jump straight into any single minigame (vs the CPUs). In a Versus room the host can **Pick a game** instead of the random set.

The session keeps going on its own. After each set both players **vote** for what's next (random set, any single game, or Co-op: roam the world); ties pick randomly and it auto-picks after 15 seconds. Pausing in an online game freezes it for both players and either can resume.

Co-op (from the title or the world HUD) drops you straight into a shared adventure: your stars are pooled, so a star either of you has opens the gates for both, and co-op wins give ⭐ to both of you.

Co-op from the adventure: tap the 🤝 button in the world HUD, create or join a room, and you both roam together. Leaving returns you to your own world. Every Leave button asks first, since it closes the session for both players.

Roaming: both Pufflings appear in the overworld. Either of you can talk to a game host (Blockbun is VS-only, so the four co-op games) and the match starts for both. A co-op win earns the team ⭐ on each phone, which opens gates as normal. Tap the emote buttons (❤️ 👋 🎉 📍) to wave at each other. Your friend shows as a blue dot on the minimap and wears a "Friend" tag. Pause > Leave Session ends it.

Notes and limits:
- Uses PeerJS (public broker) with STUN only, no TURN. Strict or carrier NATs can fail to connect; try Wi-Fi on one side.
- Online matches don't pause. The pause menu only offers Leave Match.
- Online games are all open from the start; only the overworld gates use each player's own stars.

Code map: `js/net/net.js` (PeerJS wrapper), `js/net/lobby.js` (lobby UI), `main.js` (`mp*` flow), and each game's `onNet(msg)`.

## Roadmap
1. **Shared save progress** and two-player pressure-pad puzzles in the overworld.
2. **3-4 player rooms** and a TURN server option for strict NATs.

## Icons
`js/engine/icons.js` holds a small set of hand-drawn SVG icons. A MutationObserver swaps the matching emoji in any DOM text (HUD, menus, results, shop) for them. Emoji drawn inside minigame canvases and some in-world labels are still system emoji.

## Names
In a room (or the invite screen) tap **Name** to type the name your friend sees. It is saved on your device and shown on their screen: the tag over your Puffling, scoreboards, vote and pause screens.

## Quality of life
Screen stays awake while playing (`js/engine/wake.js`). Settings (title screen or pause menu): music and sound volume, left-handed layout. First-time tips appear once. On iPhone Safari a one-time hint suggests Add to Home Screen. If an online connection drops, both players see a Reconnect screen and the session resumes at the vote (or back in the shared world). After any online game the vote screen offers a one-tap Rematch.

## World 2: Frosty Flurry Isles
Open the Star Castle (all 6 stars) and follow the new bridge behind it north to **Flurry Landing**. Five snowy islands, each a frosty remix of a World 1 game, unlock in order with ⭐ 6 through 10 (11 stars total): Icy Raceway (steering slides), Snowball Smash (ice floor, faster crumble), Cocoa Cove (faster treats, tougher rival), Icicle Hop (faster road, 2 hearts), Crystal Garden (sharper CPU, faster blocks). The sky turns frosty and snow falls as you walk north, and the minimap switches to the north view. Frost rules live behind `game.frost` in each game file; the islands and gates are plain data (`ISLANDS`/`BRIDGES` in `js/world/overworld.js`), so World 3 is the same recipe. Co-op roaming and pooled stars work here too, and the frosty games show up in Play a Game once the castle is open.

## v0.5 – Co-op social + more style
- **Roam bar (co-op):** 💬 chat, 🎁 gifts, 🎮 games sit next to the emotes.
  - **Chat:** 12 quick phrases or type up to 28 characters. Shows as a speech bubble over the Puffling in the world, and as a toast during minigames and votes. Text is cleaned and rate-limited.
  - **Gifts:** share any hat, fur color or trail you own (you keep yours), or send 5/10/25 coins.
  - **Games:** start any unlocked minigame together from anywhere in the world (frost games unlock with the castle stars).
- **New hats:** Daisy, Headphones, Antenna, Frost Beanie, Halo, Top Hat, Wizard Hat.
- **New fur colors:** Snowball, Coral, Lime, Cocoa, Midnight.
- **Trails:** Sparkles, Hearts, Snowflakes, Stars, Bubbles (Boutique → Trails). Your friend sees yours.
- Friends see outfit changes live.
- **Polish:** "Now entering…" island banners, bigger landing dust from high jumps, coin sparkles, gate-opening bursts, animated halo and antenna.

## v0.6
- **Joystick fix:** the stick can no longer get stuck. It releases on any touch cancel, app switch, call, rotation or resize, and a new touch always takes over a stale one.
- **Rename anytime:** in the 💬 panel (world) or the "Chat & name" button on the vote screen. Your friend's tag updates live.
- **New arcade minigames:** 🫧 Bubble Pop (reflex tapping) and 🃏 Memory Match (pairs, streaks, time bonus). They appear in free play, party mode, the co-op/VS vote and the roam game picker. They give coins but no stars.
- **Twists:** every round of Bubble Pop, Memory Match and Cupcake Catch gets a random twist (Rainbow Rush, Bomb Squad, Tiny Bubbles, Big Board, Shuffle!, Golden Hour, Veggie Patch, Sugar Rush). In co-op/VS both players get the same twist.
