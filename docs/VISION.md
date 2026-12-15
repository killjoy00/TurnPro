# Turn Pro

Turn Pro is a turn-based tactical sports RPG. Build a club of fictional athletes, develop distinct specialties, and use them together in recognizable team sports. Each match is a tactical encounter shaped by spacing, assignments, stamina, and the opponent's decisions.

The prototype is one offline game with four playable sports: basketball, soccer, ice hockey, and American football. The game should make it easy to move from a complete match in one sport to a complete match in another and see which tactical ideas carry over. The same prototype is available as an offline browser file and as Windows and Linux desktop packages.

## Prototype completion

The prototype is complete when the same packaged build meets these gates:

| Gate | Evidence |
| --- | --- |
| All four sports in one game | The sport menu opens basketball, soccer, ice hockey, and American football in the same running app. Each starts a full-sided match against the computer, accepts legal orders, reaches a final score, and can be replayed or switched to another sport. |
| One coached tactic per sport | Complete a basketball kick-out, a soccer through ball or cross, a screened hockey one-timer, and a football third-down conversion. Each turn log explains how the orders changed the play. |
| Club development and continuity | Use one roster across a four-sport season. Develop sport skills and shared awareness, manage fatigue, and reload an active fixture with its lineup, training, and committed turns. |
| Downloadable, testable builds | Automated checks complete all four sports from the same browser file. The Windows and Linux packages each expose all four sports, launch a four-sport match session, and restore a club save. Try the same builds with touch, keyboard, and a controller during playtesting. |

Use these builds for a round of four-sport human playtesting. Collect completion time, confusion about what an order will do, whether the player can explain a decisive play, and whether they choose to play another match. Ask players when they trained a specialist, rested a starter, or used the same athlete in a second sport. Use the results to prioritize tactical tuning and career pacing. [Playtest route and automated balance results](PLAYTEST.md)

## What players do

Read the court and current possession, anticipate the opponent, and give a few athletes specific instructions. Both teams commit their plans privately. The engine reveals the plans, plays out their interaction, and explains the resulting position, possession, or score. The next turn starts from that result.

The match should be worth replaying with a different plan before persistent progression is added. Between matches, recruit and train athletes, choose roles and abilities, manage recovery, and set lineups and team tactics. Players can specialize in one sport throughout a career. Multi-sport participation creates additional ways to compete and develop a club.

## Design pillars

- **A few consequential decisions.** Full teams participate while the player gives a limited number of direct orders. Off-ball instructions should be as valuable as some on-ball instructions.
- **Recognizable sports.** Preserve the sport's team size, scoring incentives, and tactical problems. Compress time and routine transitions to keep matches moving.
- **Readable counterplay.** Show possession, assignments, movement intent, and risk estimates based on public information. After a turn, show which movement, support, pressure, fatigue, and chance changed the outcome.
- **Athletes with distinct builds.** Let players solve the same tactical problem with different lineups, complementary strengths, and an opportunity cost for equipping abilities.
- **Depth across sports.** Preserve an athlete's identity, transferable strengths, and career across sports while tracking technical training separately.
- **Fair competition.** Protect private commands, equalize power in ranked competition, and keep paid content from buying an advantage.

## What each sport asks of the player

| Sport | Active athletes per side | Tactical identity |
| --- | --- | --- |
| Basketball | 5 | Space the floor, set screens, time drives and cuts, rotate on defense, and rebound. |
| Soccer | 11 | Build through lines, time runs, protect shape, press, and create chances over multiple turns. Goalkeepers handle routine saves. |
| Ice hockey | 6 including the goaltender | Manage rapid transitions, puck movement, pressure, and line changes. |
| American football | 11 | Pick formations and base plays, then spend commands adjusting assignments. A snap is the planning and resolution unit. |

Three direct commands per side, each assigned to a distinct athlete, is the starting hypothesis. Uncommanded athletes fill visible assignments such as spacing, marking, rotating, blocking, or rebounding. Movement, role, fatigue, and nearby threats influence those assignments. Future trials can compare free commands, primary/support/flexible slots, action points, and simple conditions such as a pass when double-teamed.

Resolution uses phases within one jointly planned turn. A screen can be set before movement, a defender can rotate during the drive, and a pass or shot can then resolve in the resulting space. Local pressure estimates describe the current state and can change after either side moves. Controlled, seeded randomness adds uncertainty to execution. Previews and the turn log explain the factors players can influence. All four sports reveal both plans and animate resolved events on their own surface. Basketball shows screens and rebounds, soccer shows passes and saves, hockey shows banked pucks and faceoffs, and football shows handoffs, catches, and kicks. Scoring has a sport-specific sting, a score flash, and a readable result. Players can skip the sequence, mute match sound in Controls, or use the system’s reduced-motion setting for instant results.

## Athlete and club progression

An athlete has an identity, physical profile, tendencies, strengths, fatigue, and development potential. Universal attributes such as speed, strength, endurance, awareness, and composure carry across sports. Technical skills, role proficiency, and experience are tracked for each sport. Each club athlete and prospect has a natural point in speed, strength, endurance, or composure. It applies across sports and positions alongside the athlete’s trained points. Vale brings speed to a soccer run or a football route, while Okafor’s strength helps with rebounds and contact on the ice.

Specialties establish each athlete's tradeoffs. Playmakers favor passing, Defenders favor pressure, and Finishers favor scoring. The Speedster job unlocks at two natural or trained Speed points. It adds another effective Speed point and trades away passing and finishing. A mastered Speedster picks First step for drives, carries, and football sweeps with an open edge, or Lane runner for creating space off the ball. The chosen passive can travel across sports and stays available after changing jobs. Enforcer unlocks at two natural or trained Strength points. It adds effective Strength and gives up passing. Hold Ground helps a carrier keep possession under pressure or run through a filled inside gap. Close Down adds contact on deliberate strips, presses, forechecks, and gap fills. An opponent can release the ball or puck early or run through a different gap to avoid the contest. Tactician unlocks after two film-study sessions, adds one Awareness, and trades away finishing. Combination Play improves passes to teammates given the matching support order. Cover the Press improves a committed denial, press, forecheck, or short coverage when a second defender gives it cover. A fixture appearance earns one mastery point in the active specialty, or two if the athlete took at least three orders. General sport training earns three sport XP and one mastery point. Mastery travels across sports and stays with the athlete when they change specialties.

At three mastery and three XP in a sport, an athlete can use one weekly session to learn a signature available to their current specialty in that sport. At six mastery, the athlete can carry that specialty's passive into other roles in sports where they have six XP. A learned signature stays available after switching roles. One passive and one signature slot make build choices matter before each fixture.

| Signature | How to use it | Tradeoff |
| --- | --- | --- |
| One-touch relay | Learn as a Playmaker. Order the off-ball athlete to relay to a third teammate. A first pass triggers the relay, and a receiving Finisher can add a same-turn shot. | Each pass can fail. The relay takes an order and stamina, and only one relay can trigger per turn. |
| Cut and finish | Learn as a Finisher. Queue the athlete's off-ball cut and order a teammate's pass. A reception in shooting range triggers a shot on the same turn. | Costs more stamina than a standard run or cut. The combination needs a second order and a completed pass. |
| Jump the lane | Learn as a Defender. Leave the athlete unassigned near a likely passing lane so they can step into it after the pass is committed. | The reaction spends eight stamina and replaces recovery. Lofted soccer crosses and switches bypass it. |
| Walk the point | A hockey Playmaker carrying near the offensive blue line can move left or right ahead of the shot. | Uses more stamina than a wrist shot. The preferred lane depends on pressure and the position of the screen. |
| Chip and release | A football Defender starting at tight end can slow the rush and become a short outlet. | The chip protects less than a dedicated block, and the route gives up depth. |
| Call the play | At 55 or more starting stamina, complete a pass to a moving cutter in basketball, a through ball to a runner or switch to a wide outlet in soccer, a bank pass to a moving board outlet in hockey, or a matching slant or go route in football. | The receiver recovers four stamina. Both teammates need the matching orders, and a blocked, offside, or incomplete pass earns nothing. |
| Second effort | At 60 or more starting stamina, win a contested box-out, ordered strip, press, forecheck, or short-yardage run stop to recover four stamina. | Uses the sport's signature slot. Football requires a matching gap fill, at most two yards given up, and no first down. |
| Acceleration | A Speedster at 65 stamina or higher adds reach to ordered carries and attacking routes. In football it adds yards to sweeps with an open edge and ordered receiver routes. | It uses the signature slot in that sport. Fatigue switches the bonus off even when the underlying order is available. |

Technical drills unlock at three XP in each sport. Use a weekly session to earn one XP and improve one passing, finishing, or defensive skill by one point, up to two extra points per skill. A point in basketball shooting improves shot attempts there. Football runs and catches develop independently even when the same athlete starts in both sports. Footwork drills add a separate specialization in each sport. Basketball improves cuts and rolls, soccer improves wide runs and cuts, hockey improves skates to a wing, and football improves slants and go routes. Contact drills improve basketball box-outs, soccer presses, hockey forechecks, and football gap fills. They apply only when the matching order reaches a real contest. Timing drills add completion chance to each sport’s coordinated passes. The passing athlete trains timing separately in each sport.

The shared training choices include speed for movement and routes, strength for contact, endurance for unassigned recovery, and composure for accuracy under fatigue. Spend a weekly session to raise one attribute by one point, up to two points in each. Quick step extends ordered movement at 50 stamina or higher, and Anchor improves contact. Each unlock requires one natural or trained point in its matching attribute and three XP in the sport. Both use the sport's passive slot.

Before a club fixture, choose either of the sport’s two match focuses or play without one. One focus can succeed per match. At the final whistle, the first athlete to complete it earns three additional sport XP and one point in the related technical skill if they are below the skill cap. The weekly camp budget remains available. The match shows the credited athlete, and a saved fixture verifies the credit by replaying the committed turns.

| Sport | First focus | Second focus |
| --- | --- | --- |
| Basketball | Score after a pick-and-roll pass. | Win a defensive rebound with Protect paint. |
| Soccer | Pass to a wide teammate with a switch of play. | Win a tackle with Press ball carrier. |
| Hockey | Complete a bank outlet to a teammate showing at the boards. | Score a screened one-timer. |
| American football | Convert a first down or touchdown on play-action. | Sack the quarterback with a blitzer. |

Role proficiency tracks where an athlete actually plays. Three appearances in a role earn +1 to its associated rating, and six earn +2. A basketball point guard improves passing, a hockey goalie improves keeping, and football retains proficiency for each paired role. A reserve skater earns proficiency after taking the ice. Lineup choices show any bonus for that position.

The career grows from a modest roster through recruitment, training, lineups, recovery, competitions, and rival clubs. After the first season's intake, every season produces four new prospects. Sign one. Compare a ready goalkeeper and a two-sport starter with two prospects whose best ratings come later. Each developing prospect reaches +4 skill at 12 XP and +5 at 15 XP in one sport. The other sports follow the usual +3 cap. Every recruit keeps the same identity, portrait, and potential across seasons, club exports, and positions. A match-focus reward goes to the athlete who earned it, even when two recruits share a name. Distinct opponents should invite tactical adaptation. A possession-focused soccer rival demands a different plan from a transition-heavy one. Shared training resources and scheduling make specialists and generalists valuable in different situations.

## Competitive play and pacing

Solo quick matches should aim for 5–10 minutes, standard competitive matches for 10–15 minutes, and live competitive planning windows for 15–25 seconds. These are playtest targets. Compressed halves, quarters, or periods and adjustable playback speed support different session lengths.

Career allows full progression. A future Club League can put persistent rosters under equivalent budgets or divisions. Ranked play should standardize power and give players the same roster-building budget. Online play follows a viable solo game. A future server owns game state and resolution, validates legal commands against the current rules version, reveals plans after both lock, and supports recovery from timeout or disconnect. Replay inputs include the initial state, rule version, seed, and both committed plans. Every active club fixture saves its opening match state, starting roster, rules version, opponent policy version, and both sides’ committed orders. Football saves its public formation calls, and soccer records team shapes with each committed turn. Older active saves use the previous behavior to fill in any missing opponent orders when upgraded. Ratings and opponent tuning for new fixtures must preserve the supported legacy migration and rules paths. Casual and private matches, asynchronous play, leagues, spectating, and tournaments can follow in sequence.

## Basketball prototype

New matches use a full 94 × 50 ft court with two five-player lineups and a basket at each end. Steals, interceptions, and rebounds keep all players in place and send the new offense the other way. Made baskets and stoppages set up an explicit inbound. Active legacy fixtures retain their recorded rules.

| Area | Current prototype | Next design test |
| --- | --- | --- |
| Planning | Up to three independent orders. Pass, drive, shoot, cut, screen, mark, deny the lane, and protect the paint. | Compare free commands with role-based slots. Test a safe fallback condition if pass and drive options need one. |
| Court | Continuous coordinates, three directional drive lanes, lead passes, and automatic spacing or defensive recovery. | Test where the fast break should slow down into a set attack. |
| Resolution | Two 10-turn periods and a five-turn possession clock. Offensive rebounds give three more turns. Clock expirations, out-of-bounds passes and backcourt violations set up an inbound. | Measure scoring, turnovers and match length in human play. |
| Resources | Visible stamina costs and recovery, basic speed, strength, passing, and shooting ratings. | Measure repeated use of a star. Add substitutions and position-specific skills once fatigue changes choices. |
| Feedback | Current position and holder, selectable legal commands, public-state shot estimate, revealed orders, and a plain-language turn history. | Ask players to predict a screen, coverage, or stamina effect before and explain it after. |
| AI | Rule-based selection from public state. It follows the same action budget and validation. | Compare two measurable opponent styles and check that each can be countered. |

A first playtest should include these situations:

1. Start in the backcourt and pick a drive lane. Preview a guarded lane and compare the actual gain and cost with an open lane.
2. Move into the frontcourt and use a pass or screen to create a shot. Explain the effects of coverage.
3. See a made basket restart at the baseline, recover after a live turnover, and finish the match without help.
4. Replay with a different plan and record the completion time, rule confusion, outcome explanations, and whether the player wants another match.

Measure first-turn completion, match completion time, scoring and turnover rates, command use, opening-possession bias, and how often a player can explain the last outcome. Simulation can flag likely balance problems. Human playtests determine whether choices are clear and interesting.

## Soccer prototype

The soccer prototype puts two 4-3-3 lineups on a full pitch. Each side commits up to three orders from the same public state. The attack can carry, pass, play a through ball, cross, shoot, or send a teammate into a channel. The defense can press or hold its line. Uncommanded players shift with the ball, and goalkeepers track it and attempt saves automatically. Turnovers preserve the on-field positions. Goals restart at midfield, and teams switch ends after nine turns.

Set one team shape for possession and another for defense. Wide Buildup stretches passing outlets toward the touchlines, while Central Overload brings support inward. High Press moves the line forward without tackling automatically, and Compact Defense drops and narrows the line. These choices adjust base movement, leave queued orders and the command budget intact, and never teleport players. Use Base assignments to preview the movement. A new choice is revealed with committed orders, so the opponent plans from the last revealed shape. Club saves reconstruct each choice and its movement when the fixture is reloaded.

Offside uses the positions at the start of the turn as the release snapshot. A runner who starts onside can move into space before the pass arrives. **Practice a cross** sets up a winger and striker to demonstrate this timing. Try it before a full match to learn how the turn log reports movement and ball outcomes.

| Commands per side | Matches | Goals | Shots | Scoreless |
| --- | ---: | ---: | ---: | ---: |
| 3 | 500 | 308 | 1,311 | 242 |
| 4 | 500 | 265 | 1,134 | 265 |

The seeded AI comparison uses the same 500 starting seeds for both budgets. Three commands remain the default for playtesting. In this prototype, the fourth command gave both teams more off-ball coverage and produced fewer shots. Goal creation and pacing still need human playtests. Both options are available in the browser build.

## First club season playtest

A club can play four fixtures in one sport or six fixtures over three weeks across basketball and soccer. Recruit one prospect, change starters and specialties, and book up to two camp sessions per week. Results and training add experience for the sport played. Awareness influences passing in basketball and soccer. Playing a second fixture in a week carries fatigue into the next starting lineup, so one athlete's value depends on who can cover for them. A completed season preserves results and points. The browser saves at each committed turn, and an exported file can restore the club and its current fixture. The save records plans with the rules version so the active match can be reconstructed.

Quick matches and club rivals test explicit tactical responses. High-press soccer opponents commit players forward. Compact opponents keep their shape and narrow the middle. The two soccer drills exercise a through ball with a timed run and a cross to a central runner. The pass preview uses public positions, base defensive shape, and your queued run. The turn log reports the defenders that actually closed the lane after both plans were revealed. Basketball can resolve a finish at the rim or a kick-out with a queued catch-and-shoot. The defense can switch a screen, help on a drive, or stay with a shooter.

The club season playtest succeeds when a player can change an attacking plan against a different defense, sign and develop an athlete, and finish and reload a season. Human tests can now compare whether fatigue, player specialties, and rival tactics lead to different lineup and match decisions.

## Ice hockey prototype

Two teams of five skaters and a goalie play three six-turn periods. Each team carries a second line that recovers on the bench. Build a rush with puck movement and screens, defend with a forecheck or slot coverage, and spend an order to change lines. With the puck, Puck support brings outlets closer and Stretch the rink pushes the wings toward the boards. Without it, High forecheck sends forwards up and Protect the slot keeps the skaters deeper and narrower. Base assignments previews where unassigned skaters will move while the opponent plans from the last revealed shape. **Hockey bench** shows the five skaters and current stamina for each line. Call a one-turn change or schedule it once to carry until the opponent finishes a turn with the puck or the period ends. Cancel a scheduled change with one command. **Practice a screened one-timer** coordinates a pass, a screen, and a shot. Watch for how often rushes create useful shot options and how clearly the game communicates tiring lines and turnovers.

## American football prototype

Two 11-player units take the field for each snap. The quarterback calls a handoff, sweep, quick pass, or deep pass. Use the remaining orders on blocking, protection, or a receiver's route. Defenders can blitz, fill a run gap, jump short routes, or drop deep. Four downs, yardage and field position drive the choices. On fourth down, go for the first down, punt, or try a field goal in range.

On offense, choose Balanced, Power, Spread, or Bunch right before committing the snap. Power compresses the formation and helps inside runs. Spread widens the receivers and improves pass odds. Bunch right clusters three receivers on the same side. Pair a shallow pass with a receiver crossing the field and a second Bunch receiver running deep. The go route can draw one short defender away, while a second short defender can still close the window. The cross gives up yards, and using all three commands leaves no extra pass protection. The opponent can respond to the public formation before orders reveal, so running from Spread or throwing from Power can exploit a predictable defense. The formation appears in the turn log and is saved with committed orders in club fixtures.

On defense, Stack the box brings linebackers in and forward to cut down inside runs. It concedes yards on sweeps. Two-high shell drops both safeties to lower the chance of deep completions while opening short throws and inside runs. The scheme is visible before the snap, so a rival can change its play call. Direct assignments still use the usual command budget. The last selected defensive scheme carries to the next series and survives a save.

The quick match compresses four quarters into 24 snaps. Teams swap ends at halftime and use separate offensive and defensive units. Touchdowns include the extra point and post-score drives start from a fixed spot. **Practice third and five** gives the player a pass, a receiver's slant, and protection to line up on one snap. Test whether players recognize when a route or protection changes the odds and when to trade possession for field position.

## Career and desktop playtest

A new four-sport season has 12 league games and four one-match cups over six weeks. Forge games mark the league rivalries. A cup win earns the sport’s trophy and a draw leaves it with the rival. Cup results are recorded alongside league games without entering the standings. Tuesday, Thursday, and Saturday slots show which fixtures are close together. Protect one athlete for a later fixture that week. An eligible reserve starts in the athlete’s place in any intervening lineup and earns the usual progression for playing. A protected athlete recovers 14 fatigue for each match they sit out, on top of the same-week recovery of 6. The break between weeks recovers 24 fatigue.

The club shares two camp sessions each week. Split them across athletes or give one athlete two different activities. Sport practice gives three XP and one point of active specialty mastery up to the cap. Film develops awareness, recovery removes up to 28 fatigue, and the same budget covers conditioning, sport drills, and signature lessons. At six mastery, choose one permanent passive branch for that specialty. The selected passive can be equipped in any sport immediately in the existing passive slot. Sport XP and technical drills remain specific to their sport. Shorter individual-sport and basketball-and-soccer seasons remain available.

Hockey starts five skaters and a goalie, with a named reserve line. Reserve skaters earn match XP after taking the ice. Football assigns 11 players to paired offensive and defensive roles, so a quarterback who spends stamina on a drive brings the same energy into the next defensive snap. XP, fatigue, and equipped abilities carry between seasons. Specialty passives require six sport XP and either the matching specialty or mastery of that specialty. Each sport offers its own learnable signatures. Second wind unlocks at five total XP across sports and improves in-match recovery on unassigned turns. Saves from earlier versions migrate with their existing results and in-progress fixtures.

The same solo build runs as offline HTML and as a packaged Windows or Linux desktop app. The desktop build uses a stable local origin for saves. Guided practice gives players a checklist for coordinated turns, and controller settings let players remap the game’s action buttons. The base assignment overlay explains what an uncommanded athlete will try to do and previews default movement where the engine models it.

Optional Steam Deck QA: in Gaming Mode, play a full match in each sport and resume a club save. Check controller-only navigation, instructions, readability, and suspend and resume. This internal test does not gate release or establish Valve compatibility status. Use the verified Windows and Linux executables as launch options when setting up the corresponding Steam depots. Steam’s store page and build review follow once the commercial build and store materials are ready. [Valve’s hardware review](https://partner.steamgames.com/doc/steamhardware/compat) · [SteamPipe upload](https://partner.steamgames.com/doc/sdk/uploading) · [Steam review process](https://partner.steamgames.com/doc/store/review_process)

## Club league and final

Each regular fixture advances a four-club table. The two clubs on the other side of the schedule play a deterministic AI match in the same sport, and that score is saved with the round. The top two reach the final. Play one final leg per sport in the season and combine match points. A win earns three points and a draw earns one. A tied final goes to the higher league seed. The four-sport final runs over two weeks.

Scout the opponent before choosing starters and calling plays. Forge forechecks aggressively in hockey and sends extra blitzers in football. The Breakers guard the slot and use deeper coverage. The Rovers play a more balanced defense. The career uses these tendencies for your matches and the other league fixtures.

A season records the final outcome and results against each rival. The next season starts a fresh table with a different match seed, and the club retains its roster, training, titles, and rival records. Earlier completed saves retain their original results and remain complete. Older in-progress saves keep their schedule and match. An earlier training session counts as one of the two camp slots in its week. A new four-sport season opens the cup calendar.

## Engine and delivery

Use a headless TypeScript rules module and a browser client that renders the engine's state and submits commands. Keep state serializable and avoid hidden time or platform dependencies. Given the same starting state, rules version, seed, and plans, outcomes and event logs must match. UI estimates, AI, and validation read the same state and legal action rules. AI starts from the public snapshot captured before either plan is resolved.

All four sports share command validation, plan reveal, event formatting, browser planning controls, geometry helpers, and seeded randomness. Each sport owns its legal actions, formations, default movement, resolution, AI, match timing, and playing surface. Hockey keeps line changes in its own rules. Football keeps snaps, field position, and drive progression in its rules.

Keep an original 2D sporting presentation with clear athlete labels, control focus, visible possession, outcome feedback, and readable small-screen layouts. Mouse, keyboard, and touch are appropriate for early browser playtests. Gamepad navigation, remapping, and Steam Deck verification are commercial readiness gates. Offline single-player and versioned local saves should precede desktop packaging. Choose packaging after browser playtests and Steam Deck checks justify it.

Use the [Vale build and counterplay audit](VALE-BUILDS.md) to compare the first two athlete builds under matched seeds. Use CI to compile, run tests, and produce a downloadable browser build. Start with legal-action, resolution, scoring, possession, fatigue, and reproducibility coverage. Expand scenario tests, AI simulations, responsive and input checks, and versioned replay fixtures as those features mature.

## Roadmap and release gates

| Stage | Gate |
| --- | --- |
| 1. Playable basketball | Finish a 5-on-5 match against AI. Execute and understand a coordinated offensive plan and a defensive response. Repeat a scripted match exactly in headless CI. |
| 2. Soccer architecture test | Complete an 11-on-11 match scenario with goalkeeping, spatial buildup, and shape. Verify that basketball and soccer can use the shared planning and event contract. Compare command budgets before expanding the architecture. |
| 3. Tactical refinement | Demonstrate more than one effective attack and defensive response in each sport. Use playtests and simulations to tune plans, feedback, pacing, AI, and controls. |
| 4. Athlete and club RPG | Show an athlete carrying a transferable strength between basketball and soccer while improving each sport's skills independently. Run a short career with recruitment, training, rivals, and meaningful roster choices. |
| 5. Four-sport prototype | Deliver the combined build and meet the prototype completion gates above. |
| 6. Four-sport playtest | Observe players completing coached plays and full matches. Test lineup rotation, league pacing, and whether film, recovery, and technical practice each create viable choices across a four-sport season. |
| 7. Steam release | Ship full-sided basketball, soccer, ice hockey, and American football together, with a complete solo loop, readable onboarding, local saves, gamepad support, Steam Deck verification, and a release-quality build. |
| 8. Continued development | Sequence deeper careers, online competitive play, and mobile delivery according to evidence and capacity. |

Steam and Steam Deck remain the first commercial targets. The [Steam packaging preview](STEAM-PREVIEW.md) uses the same four-sport Windows and Linux packages as the playtest. Steamworks review remains part of the commercial release stage. Physical Steam Deck testing is optional supplemental QA.

Turn Pro is planned as a premium game. Additional sports, campaigns, and cosmetics are possible later. Commercial decisions should protect the core play loop and the fairness of competitive modes.

## Tactical decisions to playtest

The new drills are available in the practice panel for each sport. They teach when to use the tactic and what the defense can do about it.

| Sport | Decision in Turn Pro | References |
| --- | --- | --- |
| Soccer | Lure the press toward the ball, show wide with the far-side receiver, then switch play. The lofted ball clears central traffic, while far-side defenders and offside can still stop it. | [FIFA Training Centre](https://www.fifatrainingcentre.com/en/game/game-analysis/in-possession/switch-of-play.php) · [Football, Tactics & Glory](https://creoteam.com/football-tactics-glory/) |
| Ice hockey | Show at the boards and bank an outlet around a forechecker. The longer route comes with a cost, and opponents can read the bounce lane and intercept it. | [Hockey Canada coaching plan](https://cdn-ca.aglty.io/bc-hockey/image-gallery/coach-page/NCCP_IS%20Developing%20Defencemen%201_On%20Ice%20Plan_2023%20EN.pdf) · [EA NHL coaching strategies guide](https://nhlguides.net/coaching-strategies/) |
| Basketball | Pick and roll with a screener who can catch near the rim. A switching defender can pick up the ball handler while the first defender covers the roller. | [FIBA coaching manual, p. 238](https://assets.fiba.basketball/image/upload/documents-corporate-wabc-coaching-manual-level-2-eng.pdf) · [NBA 2K26 pick-and-roll guide](https://www.magicgameworld.com/nba-2k26-how-to-pick-and-roll-for-easy-points-mycareer-online-tips/) |
| American football | Use play-action against a defense filling run gaps. The slower fake puts more pressure on the protection, and deeper coverage stays in position to contest the throw. | [NFL play-action teaching drill](https://static.www.nfl.com/image/upload/league/zx8d2rasyewxuusbhzae.pdf) · [Madden NFL 26 gameplay breakdown](https://www.ea.com/games/madden-nfl/madden-nfl-26/news/madden-26-gridiron-notes-gameplay-deep-dive) |

## Design references

| Reference | Design lesson for Turn Pro | What to test here |
| --- | --- | --- |
| [Final Fantasy Tactics](https://www.square-enix-games.com/en_US/news/final-fantasy-tactics-the-ivalice-chronicles) | Jobs with transferable learned abilities make team compositions expressive. Classic Final Fantasy's contextual commands are a model for choosing an action quickly. | Keep initial builds narrow, then see whether swapping one ability creates a recognizable change in tactics. |
| [Tactics Ogre: Reborn](https://www.square-enix-games.com/en_US/games/tactics-ogre-reborn) | Individual progression and restricted loadouts emphasize what each unit contributes to the group. | Test the choice between a scoring action, a relay, and a defensive reaction in the signature slot. |
| [Fire Emblem: Three Houses](https://www.nintendo.com/au/news-and-articles/fire-emblem-three-houses-101/) | Weekly tutoring lets players pursue specific skills and see the requirements for advancement. | Let players spend the club's weekly session on a focused sport skill and show their next mastery milestone. |
| [Football, Tactics & Glory](https://creoteam.com/football-tactics-glory/) | Turn-based soccer can connect tactical counter-moves to player classes and club development. The developer describes players missing important mechanics until it added teaching for them. | Put a coached buildup and crossing situation into the soccer prototype. [Creoteam's onboarding notes](https://creoteam.com/free-update-coaching-license/) |
| [Frozen Cortex](https://store.steampowered.com/app/237350/) | Simultaneous planning makes anticipation central. A review describes an initial comprehension barrier before the strategy clicked. | Reveal intent and decisive events in order. See whether a player can explain a failed plan after one replay. [PC Gamer review](https://www.pcgamer.com/frozen-cortex-review/) |
| [Hoop League Tactics](https://play.google.com/store/apps/details?id=com.koalitygame.hoopleaguetactics) | A mobile turn-based basketball game uses familiar sporting actions alongside player development and fatigue. | Test whether all ten athletes and contextual commands remain easy to read on a small screen. Treat the extra load of simultaneous plans as a Turn Pro design question. |

Use these references for design principles. Turn Pro uses original rules, fictional athletes, team identities, presentation, and assets.
