# Modern Tactical Broadcast

Turn Pro presents basketball as an illustrated tactics game with a compact broadcast HUD. The player should read who is open and where a drive can go at a glance. The match references are the readable teams and positions in [Football, Tactics & Glory](https://creoteam.com/football-tactics-glory/) and the clear movement paths and contested space in [Frozen Cortex](https://store.steampowered.com/app/237350/Frozen_Cortex/). An orthographic overhead camera keeps both baskets and all ten players visible. The 94 × 50 ft surface uses the same scale in both directions so the player can read spacing and passing lanes.

| Element | Design rule |
| --- | --- |
| Fieldhouse | Use broad honey-colored strips for hardwood, cool blue keys, simple silhouettes for both backboards and nets, and a small Comets mark. Draw seating with subdued geometric shapes past the boundary. Keep the floor flat and quiet enough for routes and players to stand out. |
| Athletes | Draw angular, outlined athletes with one flat shadow color per material. Use eight facings and distinct stances for attack, defense, contact, and release. The Comets wear cyan and navy. The Forge wear cream and burgundy. Keep different builds, complexions, hair silhouettes and legible number plates. Anchor selection and possession rings at the feet, where the engine measures position. |
| Broadcast HUD | Put score, phase, clock, and possession in a compact strip above the court. Put the player portrait, stamina, three order slots and Resolve Turn in one dock beneath it. Keep practice drills, opponent settings, and base assignments in Match tools. |
| Planning | Draw the intended route as a broken line and the reachable path as a solid line. Put a light edge around both so they work over the paint and the hardwood. Circular targets and lane initials give touch/controller users an on-court choice. A broken outline and the command text call out traffic. Use public match state and queued friendly orders when projecting a play. |
| Resolution | Give running, dribbling, passing, shooting, catching and contact their own poses. Move athletes and the ball along the paths reported by the engine. Anchor a stopped drive or screen to its contact point, flash the basket when a shot scores, and mark the receiver at a rebound or steal. Fold the planning dock into a replay indicator while events resolve. Keep skip, playback speed and reduced motion available. |

Test at desktop size and 1280×800. Check that the court and Resolve Turn fit at the same time, that the two teams remain distinguishable without relying on jersey color alone, and that the result is clear before a player opens the detailed history.

## The illustrated look across sports

The scoreboard and planning dock use the same layout across modes. Keep helmet, stick, kit, and line shapes specific to each sport. Field and rink proportions stay fixed when resizing. The three long surfaces rotate on phones.

| Mode | Play surface | Athlete and route cues |
| --- | --- | --- |
| Soccer | Alternating grass bands, goal and penalty areas, two nets | Contrasting keeper kits and a labeled offside line when previewing a pass. The line uses the current ball and defender positions. |
| Hockey | Quiet ice, shaded attack zones, rounded boards and painted creases | Sticks, angled skating, extra pads on goalies, and a distinct puck. Bank outlet previews show the board contact and arrival at the projected outlet. |
| American football | Five-yard stripes, hashes, patterned end zones, and separate snap and first-down markers | Padded silhouettes, broad helmets and a smaller on-field scale to keep lineups legible at the snap. Pass and kick replays use an aerial arc. |

Check each mode in open play and a guided drill. Check the order budget, player labels, held possession, and the path to the next action at both desktop and Steam Deck dimensions. Match tools holds drills and quick-match settings. Saved games use their original rules.

## Athlete identity and crowded play

Build and hair follow the same authored character across games. The club card and every match dock use the same original portrait. Football and hockey put a helmet on the match sprite. The character's complexion, body shape, and club portrait still follow the athlete. Legacy saves and generated opponents resolve to a stable appearance from their stored identity.

Scale sprites to the fitted play area. Sort bodies by their feet and render numbers on a separate layer above the illustrations. The selected athlete and current carrier get a name plate. Feet and number plates can select the athlete. The lineup and Find athlete in Match tools provide an independent path to crowded players. Compact view reduces the size of unselected sprites and keeps the full playing area in view.

Use sport-specific action categories to get to targets, and retain the equivalent order in the dock. Cards show their queue slot and stamina cost. Preview the selected route and its relevant teammates, using the public match state and queued friendly actions. Feedback after a basketball drive compares the shown projection with the resolved distance and stamina. Football labels the snap replay as illustrated. It shows only movement and ball locations supplied by the game, plus poses for the revealed assignments.
