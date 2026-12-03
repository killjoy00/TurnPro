# Turn Pro production art

The first asset pass uses the Modern Tactical Broadcast direction in issue #13. Reed, Vale and Okafor have consistent costume accents, faces and builds across the four sports. Comets use deep teal and cream. Forge, Breakers and Rovers have their own broadcast crests.

| Runtime atlas | Contents |
| --- | --- |
| ready.webp | The three featured athletes in basketball, soccer, hockey and football equipment |
| basketball.webp | Two running key poses, chest pass and shot for the same three athletes |
| soccer.webp | Two running key poses, pass and shot for the same three athletes |
| hockey.webp | Skate push, glide, sweep pass and shot finish for the same three athletes |
| football.webp | Two sprint strides, throw, catch and pass protection for the same three athletes |
| portraits.webp | Three reusable illustrated portrait and hair archetypes |
| backs.webp | Rear stance across the four sports for each of the three silhouettes |
| keepers.webp | Soccer and hockey ready, save, distribution, and rear poses |
| football-contact.webp | Low handoff and kick follow-through for the three silhouettes |
| basketball-motion.webp, soccer-motion.webp, hockey-motion.webp, football-motion.webp | Twelve stride phases for each identity in side, front and rear views |
| keepers-motion.webp | Separate soccer and hockey goalkeeper shuffles in front and rear views |

OpenAI ImageGen generated the original fictional character artwork specifically for Turn Pro. No team logos, real athlete likenesses or third-party sprite packs are sourced. The runtime atlases use WebP with alpha. The first atlases use 144 px square cells. The hockey action cells are 240 × 144 to keep the entire stick visible during a shot. The new hockey and football sprites started with generated alpha. Packing removes disconnected edge artifacts and aligns the playable frames to a baseline at row 132. The athlete row order is Reed, Vale, Okafor. The portrait atlas uses 128 px square cells. The illustration family now covers both active lineups and reserves. Three underlying silhouettes and hairstyles are reused with stable recruit ID, body scale, skin palette and kit palette. The three featured athletes retain their original faces and colors at home. Procedural artwork serves as a loading and unsupported-asset fallback.

## Motion and release timing

Run `python scripts/animate-athlete-art.py` with Pillow, NumPy and SciPy to regenerate the five motion atlases from the tracked illustration textures. Each stride frame bends the legs, hips and arms around a shared floor origin. Hockey uses a lower free-foot lift and a separate deformation for the stick. The front and rear cycles start with their corresponding illustrations. Stride frames are compressed with alpha at 108 px high and are selected by travel direction. The new atlases add about 1.4 MiB before embedding.

The replay times each stride against the displayed travel distance. Basketball drives follow the complete recorded path in one continuous move. Passing, shooting, kicking and handoffs begin with a load before the ball leaves, then settle after release. A bank pass releases once and follows the recorded board point. Saves and catches pose at the arrival. A focused replay includes contact participants and the first rebound when those cues are present.

Run `TURN_PRO_REPLAY_DIR=/tmp/turn-pro-replays node scripts/motion-replay-smoke.mjs` after building to capture 1× browser footage. The hosted `turn-pro-motion-replays` artifact includes a basketball drive/kick-out, a soccer cutback, a hockey bank and goalkeeper save, a protected football throw and an away handoff. The run checks the resolved outcomes as well as animation and camera restoration.

The rink uses pale ice, skate marks, rounded boards and glass, bench boxes, seating and shaded goal nets. The football venue includes Comets end-zone paint, sideline benches, pylons, goalpost shadows and end stands. The renderer caches the static venue for each projection and draws the current football down markers on top. Replay uses recorded orders and ball cues for protection, throws, receptions, passes and shots. A football handoff or kick uses a distinct pose and the recorded ball path.

The new source sheets were generated for this project with the existing ready and action illustrations as references. The rear sheet uses four sport columns and three body rows. The keeper sheet uses two sport rows, with ready, lateral save, distribution, and rear stances. The football contact sheet uses handoff and placekick columns with the same three body rows. Rebuild a WebP with `python scripts/pack-athlete-art.py backs source.png src/art/backs.webp` using Pillow, NumPy and SciPy, or substitute the `keepers` or `football-contact` atlas name. Packing needs the original transparent sheet and fails on overlapping or out-of-cell silhouettes. The runtime maintains a bounded cache for color variants.

The build embeds the art as data URLs to preserve offline play in the single HTML and desktop packages. The renderer uses existing match events and ground anchors, including compact view and reduced motion. When authoring replacement frames, align the feet at the same anchor and keep the silhouettes inside their cells. Assess the artwork at match scale and during a real replay.

## Match camera

**Focus view** enlarges the area around the selected athlete in all four broadcast sports. When a selected order or football receiver has an explicit target, the frame makes room for that target. The inset shows all player positions and the current camera window. The lineup and **Find athlete** remain available when a player is outside the close-up.

A focused turn can use a close-up for its replay. The camera frames the recorded play from the earlier pass or drive through the decisive action, including bank points and receiver route starts. It widens for long plays. Athletes, field markings, route previews, and hit targets share one projection. The next turn starts in full view after a replay, a skip, or an instant resolve with reduced motion.
