# Turn Pro production art

The first asset pass uses the Modern Tactical Broadcast direction in issue #13. Reed, Vale and Okafor have consistent costume accents, faces and builds across the four sports. Comets use deep teal and cream. Forge, Breakers and Rovers have their own broadcast crests.

| Runtime atlas | Contents |
| --- | --- |
| ready.webp | The three featured athletes in basketball, soccer, hockey and football equipment |
| basketball.webp | Two running key poses, chest pass and shot for the same three athletes |
| soccer.webp | Two running key poses, pass and shot for the same three athletes |
| hockey.webp | Skate push, glide, sweep pass and shot finish for the same three athletes |
| football.webp | Two sprint strides, throw, catch and pass protection for the same three athletes |
| portraits.webp | The original portraits of Reed, Vale and Okafor |
| roster-portraits.webp | Nine additional illustrated portraits with distinct hairstyles and facial features |
| career-portraits.webp | Twelve additional portraits for named returning opponents and later prospect classes |
| backs.webp | Rear stance across the four sports for each of the three silhouettes |
| keepers.webp | Soccer and hockey ready, save, distribution, and rear poses |
| keeper-stance.webp | Separate long-reach and compact keeper physiques, from the front and behind, for soccer and hockey |
| football-contact.webp | Low handoff and kick follow-through for the three silhouettes |
| basketball-motion.webp, soccer-motion.webp, hockey-motion.webp, football-motion.webp | Twelve stride phases for each identity in side, front and rear views |
| keepers-motion.webp | Separate soccer and hockey goalkeeper shuffles in front and rear views |

OpenAI ImageGen generated the original fictional character artwork specifically for Turn Pro. No team logos, real athlete likenesses or third-party sprite packs are sourced. The runtime atlases use WebP with alpha. The first atlases use 144 px square cells. The hockey action cells are 240 × 144 to keep the entire stick visible during a shot. The new hockey and football sprites started with generated alpha. Packing removes disconnected edge artifacts and aligns the playable frames to a baseline at row 132. The athlete row order is Reed, Vale, Okafor. The portrait atlas uses 128 px square cells. The illustration family now covers both active lineups and reserves. The three original body rigs support reusable appearance layers. The three featured home athletes keep their original portraits. Other portraits are cast by athlete ID, and each recurring prospect class has four different faces. Procedural artwork serves as a loading and unsupported-asset fallback.

## Roster portraits and equipment

The new portrait sheet follows the original sports illustration style. It adds nine fictional adult athletes, including a twist-and-band style, undercut, auburn crop, braided ponytail, bob, blonde ponytail, shaved head, a short beard and an angular crewcut. The three rows correspond to the existing body rigs. Shoulder shape, stature, complexion and hair accents carry the portrait style into the match art. The football shells keep their highlights and carry the club's helmet paint and stripe. Hockey has matching helmet accents and colored keeper pad panels. The cutouts, motion and ball anchors still use the original match assets.

The [portrait source sheet](art/roster-portrait-source.webp) is the source for the runtime atlas. Rebuild it with `python scripts/pack-athlete-art.py portraits docs/art/roster-portrait-source.webp src/art/roster-portraits.webp`. The runtime portrait sheet is a 3 × 3 grid of 128 px cells. Keep the existing order when adding future faces so established prospect IDs retain their assignments. `sprite-equipment.ts` registers the head centers on the source frames. Update those registrations when editing the underlying poses. Gear and body details share the existing bounded frame cache and work offline.

The separate [career portrait source](art/career-portrait-source.webp) adds twelve original illustrations. Eight named opponents have individual assignments, including the four Forge figures introduced in the rivalry scenarios. Later prospect classes use the other four designs with a stable ID rotation. Silhouette, skin, hair and kit settings use the same identity on the roster, in broadcast cards and on the playing surface. The runtime file adds about 62 KiB and can be rebuilt with `python scripts/pack-athlete-art.py career-portraits docs/art/career-portrait-source.webp src/art/career-portraits.webp`.

The [keeper stance source](art/keeper-stance-source.webp) gives soccer and hockey separate long-reach and compact bodies, each drawn from the front and back. Soccer keepers have a deeper cleated crouch and articulated gloves. Hockey keepers use distinct pad profiles, cage masks, blocker and catch glove, with the stick blade resting on the ice. An athlete's stable appearance selects the same body on either team and after reload. Existing stride, save and distribution drawings use that athlete's colors and silhouette. Pack the 40 KiB atlas with `python scripts/pack-athlete-art.py keeper-stance docs/art/keeper-stance-source.webp src/art/keeper-stance.webp`.

The source prompt used the original keeper grid as a style reference and requested a transparent 4 × 2 atlas. Each row is one sport, with a tall keeper front and rear followed by a compact keeper front and rear. The brief specified distinct anatomies, clean gutters, a common ground anchor, neutral fictional kit, sport-correct equipment and no logos or ball.

<details>
<summary>Original portrait generation prompt</summary>

The supplied style reference was the original three-character portrait atlas.

> Create a production sprite atlas of NINE entirely fictional adult athlete bust portraits for Turn Pro, an illustrated pro sports tactics game. The attached image is a style guide only. Use its detailed 2D sports-comic rendering, crisp contours, hard soft-edged face shadow planes, clean teal jersey and warm cream edge trim. Nobody from the reference sheet should be reproduced. Nine busts in a STRICT even 3 by 3 grid, each centered in its own square of the square canvas, each with fully transparent clear gutters on every side and air above their hair. Render head, both shoulders and upper chest, crop bottom of jersey naturally, every other contour completely visible. Each fills approximately 77% of its own cell. Same scale and slight three-quarter turn toward viewer-right, purposeful competitive neutral expressions. Match color material intent across busts, jersey dark blue-green and cream, transparent background. Top row left to right: light brown skin short black twists with a cream headband, olive skin slick dark brushed-back undercut and trimmed stubble, pale skin short auburn crop with freckles. Middle row: deep brown skin woman with dark braids tied high and white hair tie, tan woman with a black straight short bob and long bangs, light-skinned athletic woman with blonde raised ponytail and dark teal fabric headband. Bottom row: dark brown skin stocky clean-shaven man with shaved head, warm brown skin stocky man with neat short beard and buzzcut, lighter olive skin man with dark crewcut and broad angular jaw. Make all nine clearly different in jaw, brow, nose, eye shape and hair. Strong illustrated likeness at a 120px thumbnail. Keep clothes purely generic and original. Zero words, numbers, logos, grid lines, panels, badges, props, equipment or background. Do not soften contours like a photo. Transparent RGBA, square canvas.

</details>

## Motion and release timing

Run `python scripts/animate-athlete-art.py` with Pillow, NumPy and SciPy to regenerate the five motion atlases from the tracked illustration textures. Each stride frame bends the legs, hips and arms around a shared floor origin. Hockey uses a lower free-foot lift and a separate deformation for the stick. The front and rear cycles start with their corresponding illustrations. Stride frames are compressed with alpha at 108 px high and are selected by travel direction. The new atlases add about 1.4 MiB before embedding.

The replay times each stride against the displayed travel distance. Basketball drives follow the complete recorded path in one continuous move. Passing, shooting, kicking and handoffs begin with a load before the ball leaves, then settle after release. A bank pass releases once and follows the recorded board point. Saves and catches pose at the arrival. A focused replay includes contact participants and the first rebound when those cues are present.

Longer side-on drives, handoffs and the longest eligible move on each side start with two separately drawn push-off poses and end with two braking poses. Travel follows the recorded path and retains its timing. A brief recovery pose settles at the endpoint before the next action. Short movements, front and rear views and keeper motion use their dedicated stride cycles. Pack the original 192 × 144 movement cells with `python scripts/pack-athlete-art.py movement-sequences source.png src/art/movement-sequences.webp`. Actual 1× browser replays verify all four drawings in each sport.

The release artwork adds a basketball jump and land, a soccer first touch and kicking swing, a hockey pad flare with ice spray, and a football catch that gathers the ball. The joint curves in `src/sport-action-art.ts` share the existing illustration frames and keep their contact anchor. Each play still uses the engine's recorded ball path and positions.

Run `TURN_PRO_REPLAY_DIR=/tmp/turn-pro-replays node scripts/motion-replay-smoke.mjs` after building to capture 1× browser footage. The hosted `turn-pro-motion-replays` artifact includes a basketball drive/kick-out, a soccer cutback, a hockey bank and goalkeeper save, a protected football throw and an away handoff. The run checks the resolved outcomes as well as animation and camera restoration.

The rink uses pale ice, skate marks, rounded boards and glass, bench boxes, seating and shaded goal nets. The football venue includes Comets end-zone paint, sideline benches, pylons, goalpost shadows and end stands. The renderer caches the static venue for each projection and draws the current football down markers on top. Replay uses recorded orders and ball cues for protection, throws, receptions, passes and shots. A football handoff or kick uses a distinct pose and the recorded ball path.

The new source sheets were generated for this project with the existing ready and action illustrations as references. The rear sheet uses four sport columns and three body rows. The keeper sheet uses two sport rows, with ready, lateral save, distribution, and rear stances. The football contact sheet uses handoff and placekick columns with the same three body rows. Rebuild a WebP with `python scripts/pack-athlete-art.py backs source.png src/art/backs.webp` using Pillow, NumPy and SciPy, or substitute the `keepers` or `football-contact` atlas name. Packing needs the original transparent sheet and fails on overlapping or out-of-cell silhouettes. The runtime maintains a bounded cache for color variants.

The build embeds the art as data URLs to preserve offline play in the single HTML and desktop packages. The renderer uses existing match events and ground anchors, including compact view and reduced motion. When authoring replacement frames, align the feet at the same anchor and keep the silhouettes inside their cells. Assess the artwork at match scale and during a real replay.

## Match camera

**Focus view** enlarges the area around the selected athlete in all four broadcast sports. When a selected order or football receiver has an explicit target, the frame makes room for that target. The inset shows all player positions and the current camera window. The lineup and **Find athlete** remain available when a player is outside the close-up.

A focused turn can use a close-up for its replay. The camera frames the recorded play from the earlier pass or drive through the decisive action, including bank points and receiver route starts. It widens for long plays. Athletes, field markings, route previews, and hit targets share one projection. The next turn starts in full view after a replay, a skip, or an instant resolve with reduced motion.

## Match broadcasts

Fixture introductions use the frozen opening unit and actual opponent roster. A named rival receives the featured portrait when their recorded role puts them on the opening surface. Match impacts use the event-time athlete after substitutions and line changes. A cup or championship callout requires an earned result in the season ledger.

Introductions and intervals are brief. The dismiss button and normal planning interactions clear the card. Reduced motion skips the entrance animation. The venue smoke captures the four introductions and the earned cup screen from a resolved match.

The outer surfaces use a basketball scorer's table, soccer dugouts and technical areas, hockey bench equipment, and football staff and equipment bays. They draw from each club's palette and clip to the sideline apron. Small seat motions use the same projection as the stands, tick at 5 Hz, and pause during the play animation and when the page is hidden. Reduced motion leaves the illustrated sidelines and crowd still.

The four venues share a lighting direction. Their lamps tint the court or pitch in two broad bands and the sideline structures shade the outer edge. Maple and ice pick up more reflected light than grass and football turf. Paint the lighting below field markings, jerseys and play forecasts. Keep it in the cached venue art so it stays still in reduced motion and when planning. The venue check samples lit and shaded parts of the playing surface across all sixteen host and sport combinations and verifies that athlete positions, orders and the clock stay fixed when the venue selection changes.

## Illustrated release sequences

The four rows in `src/art/action-sequences.webp` contain independently illustrated load, preparation, contact and follow-through drawings for a basketball jump shot, soccer strike, hockey stick release and quarterback throw. Every pose is registered to the floor. The basketball jump keeps the same floor origin while the athlete clears it. Gear tint and team colors are applied per frame. The third drawing appears at the beginning of the ball flight. The ball still follows the recorded event path. Existing catch, save, block and handoff sprites run at their own timing.

The 192 × 144 WebP cells were packed from original generated illustrations. The four `releaseHead` rows in `src/sprite-equipment.ts` register the head centers for each drawing. Replay smoke checks that the new drawings reach the release frame and play back in sequence at 1× in all four sports.

## Illustrated receptions and saves

The four rows in `src/art/reception-sequences.webp` show a basketball rebound, a lateral soccer keeper dive, an ice hockey butterfly save, and a football catch and tuck. Each row contains separately drawn ready, reach, contact and recovery poses. The ball's recorded destination stays on the playing surface. The replay starts the athlete's preparation during flight and draws the ball at hand height on the contact frame. A loose puck can rebound from the pads without briefly giving possession to the goalie.

The source prompt used the original release atlas as a style reference and requested a transparent 4 × 4 sheet at the same three-quarter angle, with empty hands, full silhouettes and consistent equipment per row. To pack the source into 192 × 144 cells, use `python scripts/pack-athlete-art.py reception-sequences source.png src/art/reception-sequences.webp`. The replay tests check the contact drawing in all four sports and verify glove and receiver contact at 1×.

## Broadcast sound

Match cues, arena ambience and career music have separate controls. The ambience uses an original synthesized crowd bed for each sport and responds to actual scores. Career music uses an original four-bar plucked-synth cue. Both are generated by `src/sound-beds.ts` and embedded through the offline build. The venue beds and career cue share the same level limiter, with brief fades on screen changes. Master mute includes every channel.

Original equipment sounds use short filtered transients and low resonances. A basketball bounce follows the drive's visible cadence. A soccer tackle and a hockey puck recovery use different boot and blade contacts at the possession change. Gloves and pads respond to actual saves. Goals use each sport's net, and a football handoff or sack cues the sound at the exchange or contact point. The audio engine keeps these cues on the effects channel and cancels them when replay ends early.

`TURN_PRO_REPLAY_DIR=/tmp/turn-pro-replays node scripts/audio-scene-smoke.mjs` captures the actual mix for the four arenas, the career screen and one 1× live sequence in each sport.

## Illustrated screens and equipment contact

`src/art/contact-sequences.webp` contains separately illustrated preparation, contact and recovery for four common plays. Each row is four 192 × 144 cells with a shared floor origin.

| Sport | Drawings in playback order |
| --- | --- |
| Basketball | Step into position, lower the hips, absorb the screen contact, recover |
| Soccer | Approach, open the receiving ankle, cushion the ball with the inside of the boot, step out |
| Hockey | Glide, present the blade, draw it back to cushion the puck, recover the stick |
| Football | Approach, open the handoff pocket, secure the ball, accelerate |

The ball arrives on the third drawing. The receiving foot, blade or running back's arm position offsets only the drawn ball.

Rebuild with `python scripts/pack-athlete-art.py contact-sequences source.png src/art/contact-sequences.webp`. The source was generated for Turn Pro using the reception atlas as a style reference with transparent gutters, consistent fictional uniforms and independent full-body poses. The same color, equipment and silhouette passes apply to both teams. Review the kick-out, cross, bank breakout and away handoff in the 1× browser clips after changing registrations.

## Illustrated defensive actions

`src/art/defense-sequences.webp` contains independent full-body drawings around four defensive or contact beats.

| Sport | Drawings in playback order |
| --- | --- |
| Basketball | Approach, shift weight back, absorb contact with bent knees, regain balance |
| Soccer | Close down, plant the support foot, poke the ball away, recover into a run |
| Hockey | Narrow the skating stance, lower the hips, reach through the puck with the blade, recover the edge |
| Football | Set the feet, load the hips, extend both hands, anchor under the rush |

Basketball runs both athletes off the same contact beat. Soccer and hockey take the ball or puck on the third drawing from a resolved turnover cue. Football uses the hand strike for pass protection orders and keeps the brace for other assignments. Turn endpoints and credited players follow the match resolver.

Pack the original generated Turn Pro sheet with `python scripts/pack-athlete-art.py defense-sequences source.png src/art/defense-sequences.webp`. The sheet uses the contact atlas as its art reference and is packed at 192 × 144 per pose. Review the kick-out, standing tackle, puck recovery and third-and-five clips at 1× when changing registration.
