# Issue 13 gameplay follow-up

This follow-up covers the November 28 review of the four-sport career. [Issue #13](https://github.com/killjoy00/TurnPro/issues/13#issuecomment-7248499380)

## Athlete progression and the season

Signature lessons open at 3 mastery, portable passives at 6, and advanced branches at 10. Playmakers choose between Thread the pass and Read the play. Technical passives require 3 XP in a new sport, and portable conditioning passives carry over with the required athletic rank. An athlete can change each advanced branch once each offseason before the first fixture. Saves that chose Second wind get a one-time replacement and retain their learned abilities and equipped passives. New fixtures award mastery for appearing and for one contribution appropriate to the athlete’s job. Advancing deliveries, defensive stops, and scores count through structured play outcomes. Earlier in-progress fixtures keep their original mastery calculation.

Camp simulations used 12 matched starting seeds for three seasons per policy and budget, for 288 seasons. Balanced clubs protected a player for a cup each season. Results report what these policies actually chose, including unused training slots. Run `npm run simulate:career -- 12 3` to reproduce the sample.

| Camp policy | Starting stamina, 1 → 2 slots | First advanced mastery week, 1 → 2 | Athletes trained per season, 1 → 2 | League points per season, 1 → 2 | Cups per season, 1 → 2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Specialist | 61.79 → 61.92 | 2.75 → 2.75 | 1.00 → 1.00 | 21.81 → 22.81 | 1.97 → 1.94 |
| Distributed | 61.78 → 61.78 | 2.25 → 2.25 | 5.81 → 8.69 | 21.94 → 22.42 | 1.89 → 1.94 |
| Balanced with cup protection | 67.58 → 70.43 | 2.25 → 2.25 | 1.61 → 5.19 | 24.56 → 24.47 | 2.08 → 2.06 |
| Recovery | 63.98 → 66.85 | 3.00 → 3.00 | 1.75 → 4.25 | 22.89 → 23.83 | 1.97 → 1.92 |

Balanced clubs averaged 13.81–13.83 distinct starters per season. The other policies averaged 12. Specialist clubs reached two capped athlete/sport skill sets with two slots and zero with one. The extra slot increased development breadth or stamina under several policies. Fixture and trophy results varied by policy and seed. Advanced mastery still arrived in week two or three on average, depending on policy, so longer progression should be evaluated in playtesting.

Each affected fixture previews the protected athlete, suggested reserve, position, projected fitness, and what changes in the loadout. The player can set a different eligible reserve per match or lift protection. Season three onward brings a seeded prospect class with persistent IDs, different development aptitudes, and an eligible goalkeeper. Club athlete IDs identify participants through role changes, replay, and appearance and mastery credit. The schedule declares each cup’s win requirement, including what a draw means for the trophy.

## Four-sport tactics

Version 3 AI plans from public match state, with different tactics, risks, and counters by sport. New rivals use sport-specific signature loadouts and pre-match scouting. Active fixtures keep their saved rules, AI plans, and versions. Comparing the older policies and committed replays against the review’s source produced 128 exact turn and next-plan matches across four sports.

The paired full-game audit puts the previous and current home policies against the same previous-policy visitor for 64 seeds per sport and holds rules constant within each pair. Hockey uses a defensive-zone breakout in one quarter of the starts and the normal start for the others. Tactic totals report selections or resolved outcomes in the current-policy games. Run `npm run simulate:tactics -- 64`.

| Sport | Home wins, old → new | Home points or goals, old → new | Tactics observed under the new policy |
| --- | ---: | ---: | --- |
| Basketball | 31 → 36 | 290 → 368 | 251 catch-and-shoot calls and 123 baskets |
| Soccer | 8 → 7 | 12 → 12 | 2 flank switches, 5 completed relays |
| Hockey | 35 → 31 | 70 → 73 | 16 wall outlets, 9 walk-the-point calls, 28 Drive the crease and 29 Seal the boards calls |
| Football | 25 → 27 | 321 → 374 | 59 play-action calls, 3 chip-and-release calls, 52 Cutback run calls and 1 completed Hot read |

Two additional paired basketball samples used controlled opening possessions and then played out the full match. At the screen opening, the new planner used 64 screen-and-rolls and scored 38 baskets off them, winning 37 of 64 matches compared with 26. With a single Relay athlete and an opening that favors the extra pass, it called 224 relays and completed 169, winning 33 matches compared with 29. The standard basketball start produced neither tactic in these 64 matches.

The sample supports wider tactical coverage and improved football and basketball results. Soccer and hockey won fewer games, and multiple ordinary tactics remain situational. The match counts describe these scenarios and provide a starting point for further AI tuning.

## Build balance and counterplay

Run `npm run simulate:vale -- 240 1900001` for the held-out band, spaced 65,537 seeds apart. The audit compares full Finisher, Defender, and Playmaker builds at equal investment across nine basketball and soccer matchups. Each also has a control with Reed’s relay available, a baseline with neither signature available, and separate job, signature, passive, and training variants. The shot and delivery records attribute outcomes to athlete IDs. A decisive lane read changes the result of the same passing roll. Rerouting is tested by masking the lane reader from the rival planner and resolving its alternate order with the same match state and random seed. Progression is the territory gained on completed passes. Expected points count only shots during that turn and omit the future value of possession.

The audit completed 45,360 matches. The sample uses previously unused seeds and the current planner, so it measures the new build rather than isolating the effect of a single tuning change.

| Matchup | Finisher wins | Defender wins | Playmaker wins |
| --- | ---: | ---: | ---: |
| Basketball, switch with earlier AI | 153 | 109 | 56 |
| Basketball, switch with signature-aware AI | 105 | 112 | 104 |
| Basketball, pass denial with signature-aware AI | 121 | 117 | 114 |
| Basketball, pass-first with Vale at small forward | 154 | 156 | 134 |
| Soccer, high press with earlier AI | 67 | 49 | 53 |
| Soccer, high press with signature-aware AI | 75 | 47 | 53 |
| Soccer, compact with signature-aware AI | 119 | 115 | 115 |
| Soccer, high press with earlier AI, Vale central | 72 | 63 | 60 |
| Soccer, high press with signature-aware AI, Vale central | 85 | 64 | 61 |

A smaller basketball finishing window, coverage checks, and a first-time shooting penalty made ordinary catch-and-shoot plays more competitive. Defender Vale was competitive against the signature-aware switch and pass-first rivals, with approximately 28 and 47 more stamina remaining on average, respectively. In the pass-first matchup the Defender directly caused 163 turnovers. The Defender control won 117 of 240 matches and the full build won 156 of 240. The earlier-policy switch still favored Finisher by 18.3 percentage points.

In the central high-press soccer matchup, the rival redirected 390 passes away from Vale. The same-turn comparison estimates 962 meters of passing progression ceded across the sample, with zero observed change in immediate shot value. The soccer build can alter how the rival advances, but its long-term possession or goals advantage remains open.

Basketball Playmaker clubs completed 531 relays against the signature-aware switch and 631 against the pass-first rival. Neither produced a relay-to-Cut-and-finish shot in the basketball full-build simulations. Soccer did produce the three-athlete combination. Continued tuning should establish when basketball relays are the better approach and compare against human opponents.

## Presentation and playtest

Athlete portraits, on-field identifiers, and side-by-side loadout comparisons follow the athlete across teams and slots. New fixtures use intrinsic stride and power where the sport’s resolver supports them. Football displays the quarterback fake and the called routes from a snap cue. Dashed traces describe the play call. Ball movement, the score, and the subsequent alignment continue to follow the resolver.

Run the [four-sport playtest](PLAYTEST.md) with independent players and on physical Steam Deck hardware. Record the readability of the football snap, match length, build and camp preferences, whether players want another match, and whether cup draws should trigger a short sport-specific decider. Build balance and the planned six-job expansion remain open in issue #13.
