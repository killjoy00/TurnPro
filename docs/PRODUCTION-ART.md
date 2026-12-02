# Turn Pro production art

The first asset pass uses the Modern Tactical Broadcast direction in issue #13. Reed, Vale and Okafor have consistent costume accents, faces and builds across the four sports. Comets use deep teal and cream. Forge, Breakers and Rovers have their own broadcast crests.

| Runtime atlas | Contents |
| --- | --- |
| ready.webp | The three featured athletes in basketball, soccer, hockey and football equipment |
| basketball.webp | Two running key poses, chest pass and shot for the same three athletes |
| soccer.webp | Two running key poses, pass and shot for the same three athletes |
| hockey.webp | Skate push, glide, sweep pass and shot finish for the same three athletes |
| football.webp | Two sprint strides, throw, catch and pass protection for the same three athletes |
| portraits.webp | A matching portrait for each featured athlete |

OpenAI ImageGen generated the original fictional character artwork specifically for Turn Pro. No team logos, real athlete likenesses or third-party sprite packs are sourced. The runtime atlases use WebP with alpha. The first atlases use 144 px square cells. The hockey action cells are 240 × 144 to keep the entire stick visible during a shot. The new hockey and football sprites started with generated alpha. Packing removes disconnected edge artifacts and aligns the playable frames to a baseline at row 132. The athlete row order is Reed, Vale, Okafor. The portrait atlas uses 128 px square cells. Canvas artwork covers the rest of the roster, goaltenders, football handoffs and kicks. The action sprites face east or west using the same foot anchor as their idle pose.

The rink uses pale ice, skate marks, rounded boards and glass, bench boxes, seating and shaded goal nets. The football venue includes Comets end-zone paint, sideline benches, pylons, goalpost shadows and end stands. The renderer caches the static venue for each projection and draws the current football down markers on top. Replay uses recorded orders and ball cues for protection, throws, receptions, passes and shots. A football handoff or kick uses a distinct pose and the recorded ball path.

The build embeds the art as data URLs to preserve offline play in the single HTML and desktop packages. The renderer uses existing match events and ground anchors, including compact view and reduced motion. When authoring replacement frames, align the feet at the same anchor and keep the silhouettes inside their cells. Assess the artwork at match scale and during a real replay.

## Match camera

**Focus view** enlarges the area around the selected athlete in all four broadcast sports. When a selected order or football receiver has an explicit target, the frame makes room for that target. The inset shows all player positions and the current camera window. The lineup and **Find athlete** remain available when a player is outside the close-up.

A focused turn can use a close-up for its replay. The camera frames a recorded shot, pass, carry or drive, widening for long plays. Athletes, field markings, route previews, and hit targets share one projection. The next turn starts in full view after a replay, a skip, or an instant resolve with reduced motion.
