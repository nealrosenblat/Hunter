# Hammer & Delgado

**Season 1 — Episode 1: "The Polyester Connection" · Episode 2: "Death Wears Leg Warmers"**

A browser game in the style of a late-90s Nintendo 64 title. It's an affectionate parody of 1980s TV cop shows: a tough L.A. detective with a mullet and a .44 Magnum named Gerald, his much more competent partner, a captain who keeps yelling about fruit carts, and a brown sedan that's falling apart.

All of the characters, places and music are original. The music and sound effects are synthesized live in the browser, and every model and texture is generated in code. The game ships no image or audio files.

## Episode 1: "The Polyester Connection"

1. **Cold open and credits:** a TV-style opening sequence with a synth-and-sax theme.
2. **The Captain's office:** you're briefed on a counterfeit-jeans ring run by *the Disco Duke*.
3. **The L.A. River chase:** drive the Brougham down a concrete river channel (shot "day-for-night"). Ram the Duke's car and fire Gerald one-handed out the driver's window while Delgado covers you. Hubcaps, doors and bumpers fall off as the car takes damage. Fruit carts and plate glass appear for no reason.
4. **The Duke's warehouse:** a third-person shootout through three rooms. Kick doors in (Hammer) or open them politely (Delgado), dive in slow motion, eat donuts to heal, then fight the Disco Duke on his light-up dance floor.
5. **The verdict:** the Captain grades your case file, including collateral damage, the Brougham's repair bill, and how many times your partner has been taken hostage this season.
6. **Freeze frame.** Roll credits.

## Episode 2: "Death Wears Leg Warmers"

1. **The Captain's office:** Rick Vigor's accountant has been found strangled with a pink leg warmer in the sauna of the Vigor Body Temple. Accounting has returned exactly one chair.
2. **Undercover aerobics:** a rhythm game. Hit the moves on the beat in the 9 PM Power Hour without blowing your cover, while Hammer suffers in the back row with Gerald hidden in his sweatpants. In co-op, each player gets a lane.
3. **The boardwalk chase:** Vigor flees down Ocean Front Walk at night. Surfboards, beach umbrellas, hot dog stands, roller skaters and, somehow, fruit carts.
4. **The Vigor Body Temple:** a shootout through the lobby and juice bar, the weight room, and Vigor's mirrored private studio, ending in a boss fight with a man who throws dumbbells.
5. **The verdict** and the freeze frame.

Finishing Episode 1 leaves your CONTINUE pointing at Episode 2.

## Players

- **1 player:** you control one partner and the AI controls the other. Press **Tab** (or **Y** on a gamepad) to swap at any time.
- **2 players, couch co-op:** split-screen in the warehouse. In the chase, P1 drives and P2 aims Delgado's shots. Two players can share one keyboard, use one keyboard and one gamepad, or use two gamepads.

## Controls

| | Player 1 / solo | Player 2 (shared keyboard) | Gamepad |
|---|---|---|---|
| Move / drive | W A S D | ↑ ↓ | Left stick (RT gas, LT brake) |
| Turn | Mouse (click to lock), Q E or ← → | ← → | Right stick |
| Fire | Click / Space | Enter | RT / A (driving: RB) |
| Dramatic dive | Shift | Right Shift | B |
| Kick door / interact / horn | F | / | X |
| Skip cutscene | Backspace (or the SKIP button) | | Back / Select |
| Reload | R | . | LB |
| Swap partner (1P) | Tab | | Y |
| Pause | Esc / P | | Start |

Aim assist is generous. Press **M** to mute. Every dialogue scene has **SKIP ▸▸** and **☰ MENU** buttons, and the title menus all have a **BACK** option.

## Running it

It's a static site with no build step.

```bash
npm start            # serves the folder at http://localhost:8080 (needs python3)
```

You can use any static file server. Opening `index.html` straight from disk won't work, because browsers block ES modules on `file://` URLs.

### Install it on an iPhone (home-screen app)

Once the game is hosted at an `https://` address, open it in **Safari**, tap **Share → Add to Home Screen**. It launches full-screen with its own icon, works offline after the first visit, and the title screen offers **Continue** from the last scene you reached. Hold the phone sideways. On-screen touch controls appear automatically.

Hosting options: GitHub Pages (free for public repos; private repos need a paid GitHub plan), or drag the folder onto Netlify Drop or Cloudflare Pages. Everything is relative-pathed, so it works from any sub-folder.

### iPhone and iPad app (App Store)

The `ios/` folder is a native app made with [Capacitor](https://capacitorjs.com). It ships the single-file build (`www/index.html`), so it plays fully offline. Build it on a Mac with `npm install`, `npm run build`, `npx cap sync ios`, `npx cap open ios`. [`docs/app-store/CHECKLIST.md`](docs/app-store/CHECKLIST.md) walks through running it on a device, uploading to TestFlight and submitting, and [`docs/app-store/`](docs/app-store/) also has the listing text and ready-sized screenshots. The privacy policy is `privacy.html`.

### Single-file build

```bash
npm install
npm run build        # -> dist/hammer-and-delgado.html (one self-contained file, ~700 KB)
```

That file can be double-clicked, emailed or hosted anywhere.

### GitHub Pages

Point Pages at the repository root on the default branch. `index.html`, `vendor/` and `src/` are everything the game needs.

### Debug URL parameters

- `?scene=title|credits|briefing|chase|warehouse|verdict|ending` jumps to an Episode 1 scene; `credits2|briefing2|aerobics|chase2|gym|verdict2|ending2` jumps to an Episode 2 scene.
- `&players=2` starts in co-op.
- `&auto` auto-advances dialogue.
- `&god` makes the cops invulnerable.
- `&fast` runs the game at 3× speed.
- `&res=480` forces the Retro renderer at that many lines.
- `&noadapt` keeps HD at full resolution even if frames are slow.

## Graphics: HD and Retro

The title and pause menus have a **GRAPHICS** switch.

- **HD (default):** renders at the screen's real resolution (device pixel ratio capped at 2, with a pixel budget and automatic resolution scaling if the frame rate drops), 4× MSAA, soft real-time shadows from each scene's main light, a subtle bloom on neon, headlights and muzzle flashes, and a film pass (highlight roll-off, gentle grade, vignette, fine grain). Procedural textures are drawn at 4× resolution and round parts get more sides. The post-processing chain follows the approach in Michael Heina's MIT-licensed [threejs-cinematic-skill-for-agents](https://github.com/michaelheina/threejs-cinematic-skill-for-agents), scaled down for phones.
- **Retro (N64):** the original look: 240 lines upscaled with blur, no post-processing.

In HD, the Episode 1 river chase has its own photoreal look (`src/river.js`, `hdcars.js`, `hdprops.js`, `hdlook.js`): real reflections on wet concrete and water, street-lamp lighting worked out from the track position instead of real lights, and city blocks, lamps and palms merged or instanced to keep draw calls low. The three cars were made with Runway and Tripo, then cut into parts so doors, hubcaps and bumpers still fall off (`assets/chase/`). Retro mode, or a missing file, uses the original chase.

The Episode 2 boardwalk chase (`src/boardwalk.js`) extends the river scenery with a beach, surf, neon shop fronts and wet boards. The indoor scenes share `src/hdroom.js`: photo textures laid out in real metres, one live reflection per room (a polished floor or a mirror wall), still mirrors that cost nothing per frame, and skipping rooms behind closed doors. `hdwarehouse.js`, `hdgym.js` and `hdstudio.js` (aerobics and the Captain's office) dress the same floor plans as the classic sets, with the same cover and colliders, and `hdstreet.js` is the sunset boulevard in the title, credits and endings. Their pictures and props were made with Runway and Tripo (`assets/hd/`, loaded by `src/hdassets.js`). As with the river, Retro mode or a missing file uses the original scenes.

In HD, the main cast (Hammer and Delgado, including their aerobics outfits, Captain Brannigan, the Disco Duke, Rick Vigor and Candi Kane), six henchmen (three for the warehouse, three for the gym) and three aerobics class members are AI-generated 3D characters. Each one is an original portrait plus a full-body A-pose image made with Runway, turned into textured 3D models with Tripo and trimmed to about 1 MB per file (`assets/heads/`, `assets/figures/`). The bodies come without skeletons, so `src/figures.js` auto-rigs them when the game loads: it measures the joints on a front silhouette, cuts off the generated head (the more detailed sculpted head goes on instead; henchmen and class members keep theirs), finds the thumb and fingers of each hand, and writes blended skin weights. Hands close around guns, point and make fists depending on the pose (`HANDS` in `models.js`). `models.js` then drives a SkinnedMesh from the existing joint system, so every pose and animation works unchanged. If a file can't load, that character falls back to a code-built body or head.

Switching changes resolution and post-processing straight away; textures and shadows follow on the next launch. `&noadapt` turns off the automatic resolution scaling and `&res=N` forces the old renderer at N lines.

## How it's built

- **Three.js** (vendored in `vendor/`, MIT, with its post-processing add-ons in `vendor/addons/`) renders the 3D. `src/gfx.js` handles resolution, shadows and the post chain (HD) or the original 240-line look (Retro).
- `src/models.js`: low-poly character rigs with posable arms and textured faces, the cars and the props.
- `src/textures.js`: every texture is drawn at runtime on small canvases.
- `src/audio.js`: a Web Audio sequencer and synths (drum machine, bass, "sax" lead, brass stabs, FM e-piano) playing the score, plus synthesized sound effects.
- `src/scenes/`: one file per scene. `chase.js` runs the car in track-relative coordinates along a spline. `warehouse.js` has the combat, enemy AI, the AI partner, revives and the boss fight.

## Disclaimer

This is a parody inspired by the general style of 1980s American TV police dramas. All characters, names, places and dialogue are fictional. No real persons, police departments or roller rinks are depicted. No fruit carts were harmed. (Several were.)
