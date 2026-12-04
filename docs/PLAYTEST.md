# Four-sport playtest

Use one [four-sport build](https://github.com/killjoy00/TurnPro/actions/workflows/prototype.yml) per round so matches, controls, and career choices can be compared. Download the `turn-pro-playtest` artifact and open `turn-pro.html`, or use the Windows or Linux package. For the built-in report, open **How to play → Playtest feedback → Start recording**. The report records elapsed time, turns committed, and scores in the current tab. Download it to share. Include your build, device, and input method in the notes.

## Basketball first possession

1. Start a fresh basketball quick match at desktop or Steam Deck landscape size. Ask the player to identify Reed as the ball carrier, preview the left and middle lanes and queue one before committing.
2. Use Drive middle on the opening possession against Balanced. Observe Quinn stopping Reed and the displayed distance and stamina cost. Ask what changed and what the player would try next. Use Drive right or a pass to change the approach. Watch the phase change after crossing midcourt.
3. Reach the frontcourt, set a screen and use a pass or shot. Follow a made basket into the inbound. Then follow a steal or defensive rebound into a fast break and check that the players keep their positions.
4. Repeat with touch, a controller, and reduced motion. On a fresh match, run three default Drive orders and check that each travels a visible distance.
5. Record time to the first meaningful order, match duration, any confusing result, the player’s explanation of the block, and whether they want another match.

The browser regression uses seeds 2026 and 2 in the engine and verifies the opening drive, blocked contact, lane picking, skipping, touch, and reduced motion. Test player comprehension and hardware input in person.

## Field-sport replay continuity

- **Soccer** Queue a through ball to a runner. Watch the ball meet the runner at the resolved reception. After a goal, watch the score update before kickoff. A goal kick and an offside restart show different labels.
- **Hockey** Use **Call line 2** beside the lineup. It uses one order and can be canceled during planning. A fresh line takes the ice if the opponent holds the puck at the end of the turn. Check the jersey changes in the replay and after save and resume. Follow a loose puck from the shot impact to the rebound and recovery.
- **American football** On a handoff, watch the ball reach the runner before the illustrated run. After a turnover or score, check the new offense, snap line, first-down line and ball spot. The re-spot replaces the formation in one transition.

`node --test test/field-replay.test.mjs` reconstructs athlete locations and identities, the live ball, possession and score from resolved events in 120 seeded field-sport matches. Browser checks cover a scoring snap, the bench control and roster changes during replay.

## Playtest route

Try the first coached play without hints beyond the game. Rotate the starting sport across testers to spread the learning effect. Take a break between sports if needed and mention breaks in your report.

| Activity | What to play | What to capture |
| --- | --- | --- |
| Basketball | Practice a kick-out, then play a quick match. | Watch the revealed plans, screen, ball flight, and result. Can you explain why the shooter got open? Try **Skip playback** during another turn and check that you can identify the outcome in the log. |
| Soccer | Beat the press or practice a cross, then play a quick match. | Can you tell how the receiver's run changes the pass, and why a pass went through or got intercepted? |
| Ice hockey | Practice a screened one-timer, then play a quick match. | Try the one-timer preview before and after queuing the screen. Explain what the screen adds and when to change lines. |
| American football | Practice third and five, then play a quick match. | Compare the queued pass with and without protection. Explain a fourth-down choice. |
| Club season | Start an **All four sports** season, book both camp sessions, protect an athlete for Saturday, and complete the first cup week. Open a fixture and reload partway through. | Who played in place of the athlete you protected, and who earned the appearance? Which camp sessions were worth giving up? Did the next lineup's stamina and replayed turn match what you expected? |

For each sport, note the first time you had to guess what to do, one result you can explain, and whether you would play another match. Reopen **Playtest feedback** and select **Download feedback** when done. If you already have a club, export its save before using a fresh test profile.

## Tactical counters

| Drill | Compare |
| --- | --- |
| Practice guarding the pop | Send Vale out to Park on the wing. Compare the planned route to where Vale actually arrives. In a full match, try guarding the paint against a shooter who pops and see whether they still get a three. |
| Practice tagging the roll | Send Okafor into the paint to meet Grant. Look for the completed pass and the denied shot. In a full match, try giving the order to a defender who starts farther away. |
| Practice switching play | Switch to an open far flank. Later, try switching into a marked receiver and compare the projected landing. |
| Practice a cross | Send Adeyemi to the near post. Try the far post in a full match and compare which defender can reach the delivery. |
| Practice a byline cutback | Send Adeyemi back into the cutback lane. Compare with a run past the passer and check where the ball ends up. |
| Practice marking a box runner | Get goal-side of Duarte before the cross arrives. Compare with a late defender and look for the first-time shot or the held ball. |
| Practice a bank breakout | Compare a straight pass through the forecheck with a route off the boards. Queue the receiver’s outlet movement and look for how the estimate changes. |
| Practice play-action | Compare the catch and sack estimates to a quick pass. See how a slant and protection change the play, then look for an opponent who stays deep. |

## Athlete builds

Give a basketball or soccer athlete three XP in that sport and three Finisher mastery through fixtures or general training. Use the available weekly session to learn **Cut and finish**. In a fixture, queue the cut and a teammate's pass. Check whether the order preview and the play-by-play explain why a shot happened or why the move stalled.

In a later week, switch the same athlete to Defender, build three Defender mastery, and learn **Jump the lane**. Equip it in place of Cut and finish. Leave the defender unassigned near the corridor to a likely receiver, then try another turn with an explicit defensive order. Check whether the reaction, stamina cost, and recovery tradeoff are clear. Compare the same athlete in both builds and record when you would choose each.

For a three-athlete combination, teach a Playmaker **One-touch relay** and pair a first pass with a relay to a trained Finisher. Compare this with a direct pass using the same lineup. Watch which lane the second pass opens and whether its extra turnover risk is clear.

Before the following fixture, compare a targeted skill drill with general training or recovery. Reach six mastery in a specialty, switch the athlete's active specialty, and try their former passive in a sport where they have six XP.

Choose a match focus before kickoff and try the other focus against a rival with a different strategy. Note whether the added aim changes who you start and which orders you queue. Reload after earning it, then check the field lesson on the final screen and the skill rank in the roster. Try Walk the point from a guarded lane and Chip and release against a blitz. Compare each with a wrist shot or full pass protection.

## Automated baseline and tuning

Run `npm run simulate:playtest -- 500 20` for 500 seeded computer matches per sport and 20 seeded four-sport regular seasons per lineup policy. The club policies use the same recruit, fixtures, and seeds. Rotation swaps in the freshest available athlete when a slot permits it. The third policy also spends the weekly session on recovery when an upcoming starter can use it. An AI result can expose a balance issue. Human playtests establish whether the choices are clear, fair, and worth repeating.

| Measure | Before | After |
| --- | ---: | ---: |
| Soccer 0–0 matches out of 500 | 233 | 213 |
| Soccer goals | 323 | 365 |
| Soccer turnover events | 2,300 | 2,111 |
| Default lineup starts at the fatigue cap | 26.0% | 9.7% |
| Mean starting stamina with the default lineup | 59.2 | 63.5 |
| Mean starting stamina with lineup rotation | 65.1 | 72.6 |
| Mean starting stamina with rotation and weekly recovery | 68.2 | 76.4 |

Soccer's opponent uses projected lanes and takes more viable shots. Football's opponent considers a late field goal when three points can tie the game or take the lead. Active saves keep the tactics that produced their earlier turns. A four-sport club now sheds 24 fatigue between weeks instead of 18. Fatigue still carries between fixtures in the same week.

Current match feedback updates queued estimates when a teammate adds support. Hockey previews the screen and pass required for a one-timer. Football reports sack risk and names the route, protection, and coverage involved after the snap. The club screen shows the next lineup's fitness before kickoff. Compare these details with tester explanations before further tuning.
