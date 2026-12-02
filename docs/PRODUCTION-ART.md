# Turn Pro production art

The first asset pass uses the Modern Tactical Broadcast direction in issue #13. Reed, Vale and Okafor have consistent costume accents, faces and builds across the four sports. Comets use deep teal and cream. Forge, Breakers and Rovers have their own broadcast crests.

| Runtime atlas | Contents |
| --- | --- |
| ready.webp | The three featured athletes in basketball, soccer, hockey and football equipment |
| basketball.webp | Two running key poses, chest pass and shot for the same three athletes |
| soccer.webp | Two running key poses, pass and shot for the same three athletes |
| portraits.webp | A matching portrait for each featured athlete |

OpenAI ImageGen generated the original fictional character artwork specifically for Turn Pro. No team logos, real athlete likenesses or third-party sprite packs are sourced. The runtime atlases use a color-keyed alpha channel and WebP. The pose grid uses 144 px cells and a foot anchor at row 131. The athlete row order is Reed, Vale, Okafor. The portrait atlas uses 128 px square cells. The remaining roster and additional hockey and football poses use the existing original canvas artwork. Club crests and venues are drawn in code.

The build embeds the art as data URLs to preserve offline play in the single HTML and desktop packages. The renderer uses existing match events and ground anchors, including compact view and reduced motion. When authoring replacement frames, align the feet at the same anchor and keep the silhouettes inside their cells. Assess the artwork at match scale and during a real replay.
