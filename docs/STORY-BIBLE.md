# Turn Pro — story bible

**Working campaign subtitle: The Common Ground**

**Version 0.1 · December 11, 2026 · Creative draft for owner review**

Related: [story campaign #109](https://github.com/killjoy00/TurnPro/issues/109), [existing solo foundation #13](https://github.com/killjoy00/TurnPro/issues/13), [Vision](VISION.md). Baseline: main `b37222643073f57fd5b7e08330af3c6c706f1b55`.

This is the starting narrative bible, not final canon and not implemented gameplay. Names, locations, family histories, exact chapter sequencing, encounter length and choice outcomes are proposed. Existing athlete IDs, appearances, roles, abilities, and saved simulation-mode behavior remain authoritative until a separately reviewed implementation deliberately extends them.

## 1. Creative north star

**A tactical RPG in which sports are the battles.** The player follows an authored party through a complete adventure, develops favorite athletes into different jobs, and uses them together in basketball, soccer, ice hockey and American football encounters. Characters join, leave, change loyalties and return. What happened in a battle changes what is true in the story.

The selling point is not another simulation of a professional club. It is an ensemble story told through a sporting tactical RPG. Take structural inspiration from Final Fantasy's ensemble and emotional arc, Fire Emblem's chapter-based encounters, recruitment and character conversations, and Final Fantasy Tactics' faction conflicts and flexible jobs. The setting, cast, dialogue and story are original.

**Player promise:** I know these people. I know why this battle matters. I have a plan for how these particular athletes can win it.

- Character before spreadsheet. A person's choices, vulnerabilities and aspirations establish why they are worth recruiting; their statistics establish how they contribute.
- Encounters before calendar. The story, not the obligation to play every weekly fixture, determines the next location, opponent and sporting challenge.
- Loss is sometimes a chapter outcome, not a game over. Earned wins remain wins; earned losses can create real antagonists and change the path.
- Party change is drama, not punishment. Telegraph departures when possible, preserve investment, and give alternatives. Joining another club need not make a character a villain.
- Preserve recognizably different sports and tactical rules. The existing battle engine is a strength; do not disguise a generic fantasy combat system as sport.
- The campaign is proposed as the primary new-game experience. Quick Match and the existing Club Season remain separate, supported modes. Do not force a campaign onto old career saves.

## 2. Premise, theme and tone

The Reach is a connected group of cities with a shared multi-sport circuit. A circuit club trains across all four disciplines, and its athletes become known in different roles. Club halls and academies are places for ordinary people to train, meet and find a future. The great arenas are their biggest stages.

The Comets once helped establish the circuit. Three years ago, a financial crisis fractured the club. Its senior athletes scattered; its public training hall is deteriorating; and its academy is facing closure. The remaining young athletes have no interest in becoming a memorial to someone else's glory.

Jace Reed, a gifted distributor and reluctant new captain, gathers the Comets for the last open qualifying circuit before their hall's use agreement expires. Their immediate goal is modest: qualify, attract enough support to keep training, and prove they belong. When a new centralization plan threatens to replace independent halls with a handful of elite academies, the Comets' campaign becomes a question of what the circuit should be.

**The secret:** their mentor, Mara Keene, signed the earlier temporary consolidation agreement to keep the club alive. The agreement is not a forged document and Mara did not throw matches. It gave the circuit authority to reconsider the hall's independent status at renewal. Her choice saved a generation of athletes at the cost of placing the next one in danger. She has allowed Reed to believe the club was simply betrayed by outsiders. The revelation destroys the easy story that one victory will make everything right.

**The opposing view:** Director Sera Calder genuinely believes an elite central academy gives athletes safer facilities, reliable coaching and a sustainable future. She has evidence that some local programs cannot deliver those things. Her plan nevertheless concentrates access and power; independent clubs would become feeder programs. Her mistake is treating measurable sporting success as the only definition of value. She must be a formidable negotiator, not a cartoon tyrant.

**The resolution:** the Comets' real results, relationships with the other clubs and willingness to reveal the old agreement create the case for a renewed shared-use charter. The final competition gives them leverage, public attention and a chance at a championship, but a scoreboard does not magically decide public policy. The board's actual decision is an epilogue consequence of the coalition, testimony and results. A loss can cost the title without automatically destroying the hall. A win alone cannot solve the relationship conflict.

### Themes

- **Greatness is shared.** Reed must learn to enable others rather than assume every decisive order belongs to him.
- **Loyalty is not ownership.** Athletes are people who may choose another path. Good leadership respects that choice.
- **Winning and belonging are not identical.** Competitive excellence matters, but so do the people who never make a starting lineup.
- **Rivals can make us better.** An opponent who beats the party may become its most memorable character or later ally.
- **A legacy is something you build, not inherit.** The next generation may reject the old Comets' methods while preserving its purpose.

Tone: earnest, adventurous, competitive, funny in quiet moments, occasionally painful. The world is larger than one season, but the drama remains human and sporting. No literal warfare, magical combat, conspiracy to fix every match, mandatory romance, or murder as a substitute for emotional stakes. The imagined setting is near-modern rather than historical or futuristic. Use original illustrated sports-comic portraits and the established Modern Tactical Broadcast presentation.

## 3. World and factions

The four existing clubs are the principal factions. Use their existing kits, venues, tactical identities and roster names. Place names below are draft story labels; do not silently rename existing arena identifiers.

| Faction | Home / identity | What it believes | Conflict and internal tension | Tactical language |
| --- | --- | --- | --- | --- |
| **Comets** | Meridian; teal and cream; the Commons training hall | Opportunity and development across disciplines should belong to more than the elite. | Idealism versus the reality of keeping a hall open. Reed's loyalty to the old club versus others' right to leave. | Adaptable teamwork; the player's chosen builds and combinations. |
| **Forge** | Ironhaven; copper; a proud industrial academy | Excellence is earned through discipline, endurance and honest competition. | Its coaches provide structure and opportunity, but some athletes feel their identity disappears into the institution. | Switching, pressing, forecheck and football pressure; challenging the player's preparation. |
| **Breakers** | Port Azure; blue; a successful coastal club | Elite facilities, specialist training and individual ambition produce the best careers. | Ambition can empower athletes or reduce them to marketable prospects. It offers something the Comets genuinely cannot. | Help defense, compact soccer, protected hockey slot, deep football coverage and explosive finishing. |
| **Rovers** | Greenway; ochre and green; a traveling, community-backed club | The game belongs everywhere, not just the great arenas. | Independence creates freedom but unreliable support. They need allies rather than romanticizing hardship. | Flexible positioning, anticipation, selective pressure and opportunities in transitions. |
| **Circuit Council** | A neutral governing body | Keep the circuit credible, safe and sustainable. | Calder's consolidation program versus local clubs' shared charter; the Council contains people with differing views. | Not a fifth combat team. Appears through hearings, venue rules, invitations, and public decisions. |

The world map is a simple chapter selection / travel map with these locations and later neutral grounds. It is not an open-world simulation. Early hub: the Commons, locker room, training court and a small board of notices. Later travel shows each club's environment and people outside the stadium. Contrast venues through existing palettes, architecture and music. A club's moral position should never be reduced to its color or defensive scheme.

## 4. Principal cast

Use the current 12 founding `ClubAthlete` identities as the named starting squad. Not every person needs a long introduction in the first chapter. Reed, Vale, Okafor, Blake and Diaz are the opening basketball group; the other seven are already part of the wider Comets team, gradually featured when their sports enter the story. This avoids beginning a soccer/football chapter with only five people. Given names, pronouns, relationships and biographies are creative proposals; runtime IDs and surname display remain unchanged for now. All playable athletes are adults. Job recommendations below build on actual current profiles; advanced jobs require existing prerequisites and are never granted just because a story calls someone a specialist.

### Main dramatic cast

**Jace Reed — the reluctant captain** (`reed`; Playmaker; basketball distributor, football quarterback, multi-sport organizer)

- Want: restore the Comets and prove that a captain can bring everyone home. Need: recognize that leading does not mean deciding everybody's future.
- Strength: sees relationships between moves that other athletes miss. Flaw: plans everyone else's life when afraid of losing them.
- Opening: carries an old captain's notebook full of diagrams and the names of absent teammates. Reads a tactics board more easily than a room.
- Arc: rebuilds trust, loses faith in Mara after the agreement is revealed, tries too hard to keep Vale, and ultimately learns to offer people a place rather than demand loyalty. The player commands the whole party, not just Reed; his story never overrides a lawful player lineup.
- Suggested development: Thread the pass versus Tempo control; existing relay and timing plays. Natural bond with Chen's spatial reading and Vale's running. Growth is visible when his strongest play is enabling another person.
- Voice: analytical, quiet, sincere; short sentences when upset. “I had three plays drawn up. None of them started with you leaving.”

**Nia Vale — the star who wants a future** (`vale`; Finisher; speed, soccer runs, basketball cuts, football receiving; Speedster path if earned)

- Want: become an elite athlete in her own right, not live in Reed's rebuilding project. Need: trust that ambition and attachment can coexist.
- Strength: audacious runs and finishing; Flaw: hates asking for help, fears becoming a sentimental obligation.
- Opening: already knows the club's facilities aren't enough for the training she wants. Makes the bold move before Reed finishes explaining it.
- Arc: attracts a Breakers development offer; tells the party she is considering it well before leaving. Accepts a fixed-term berth after the midgame split. The next encounter with Vale is a legitimate match against a former ally. She may return after her term, or pursue an independent future; she is not “won back” by beating her. Her branch, mastery and appearance remain her own.
- Suggested development: Clean look vs Quick step; Cut and finish and later Speedster lane-running. Combination with Reed is obvious but not compulsory.
- Voice: competitive, dry, direct; “I want a chance that's mine. Not one I'm borrowing from the Comets.”

**Kofi Okafor — the anchor** (`okafor`; Defender; natural strength, basketball interior and football/hockey contact; Enforcer if unlocked)

- Want: keep the squad together and be useful beyond scoring. Need: allow someone else to take responsibility.
- Strength: notices who is struggling and creates space; Flaw: says yes to every burden and sometimes mistakes sacrifice for leadership.
- Arc: provides stability after the founding-club scandal, becomes Reed's honest critic, and learns to accept a reserve or alternate role without interpreting it as being discarded. His optional episode demonstrates that an effective screen, rebound or defensive stop matters as much as a winning shot.
- Suggested development: Read the play / Anchor; Hold ground or Close down after legitimate job unlock. Partnership with any cutter; teach the value of off-ball orders.
- Voice: warm, wry, few speeches. “You can sit out one shift. The building won't fall down.”

**Tomas Blake — the one who remembers** (`blake`; Defender; strength, soccer center back, hockey defense, football line)

- Want: protect the team from another preventable failure. Need: stop using the past as proof that trust is foolish.
- Strength: reliable positioning and defensive reads; Flaw: suspicious of new recruits and uncomfortable with improvisation.
- Arc: knows Mara was involved in the old agreement but not its full cost. Confrontation with Mara divides the locker room. A Forge opponent shows that discipline can be supportive, not controlling. Blake becomes a mentor to a young recruit rather than a gatekeeper.
- Suggested development: Read play / Anchor, advanced Paint reader or Last line. Pair with Diaz's recovery and Imani's keeper distribution.
- Voice: blunt, precise, dry. “Tell me what we're agreeing to this time. Then I'll play.”

**Ines Diaz — the bridge** (`diaz`; Defender; endurance, versatile support, basketball wing/interior and soccer fullback)

- Want: have a voice instead of always being the person who makes a difficult situation bearable for others. Need: accept that speaking up may create conflict.
- Strength: sustained effort and flexible support; Flaw: delays difficult conversations.
- Arc: the party's natural mediator. Finds the overlooked notice that reveals the renewal deadline, then insists that the team read the complete agreement. Helps Vale negotiate an honest departure, not a secret one. In the late game, confronts Reed if he treats recruits as interchangeable.
- Suggested development: Second wind and cross-sport support; Tactician through existing film-study requirements. An ideal bridge between athlete development and party conversations.
- Voice: perceptive, teasing, sometimes startlingly direct. “You asked what everyone needed. You didn't ask if anyone wanted your solution.”

**Ellis Shaw — the goalkeeper with somewhere else to be** (`shaw`; Defender; keeper eligibility in soccer/hockey; composure)

- Want: be a dependable teammate while meeting responsibilities at home. Need: ask for help rather than disappear quietly.
- Strength: calm under pressure; Flaw: makes himself indispensable until he cannot meet every commitment.
- Arc: becomes important in the first soccer and hockey encounters. A planned family caregiving obligation means a temporary absence during Act II. The party recruits and develops Imani, allowing Shaw to leave without guilt. He returns later; the player may favor Imani in goal. The story does not demand his starting position.
- Suggested development: keeper ratings, distribution and defensive positioning; existing eligibility and legal goalkeeper slots.
- Voice: understated; “I can cover the goal. I can't cover every hour of the day.”

### Supporting founding party

| Character / ID | Existing job and sporting hook | Personal hook and proposed arc |
| --- | --- | --- |
| **Luz Mora** (`mora`) | Defender, endurance; soccer wide defense, hockey line, football line | Practical repairer who helps maintain the Commons. Thinks glamorous championship talk ignores the daily work that makes sport possible. A quiet scene at the broken scoreboard later gains meaning when the hall is reopened. |
| **Jin Chen** (`chen`) | Playmaker, awareness/composure; soccer DM, hockey defense and football center | Tactical notebook rival to Reed. Wants recognition as a strategist, not just a supporting player. Learns to disagree in public and teach others. Potential Tactician path after film study. |
| **Rafa Santos** (`santos`) | Playmaker, endurance; soccer AM, hockey and football RB | Charming improviser who dislikes systems that make every decision for him. Forge's disciplined players challenge him to practice; a later character encounter tests his willingness to create a chance for someone else. |
| **Amara Adeyemi** (`adeyemi`) | Finisher, speed; soccer striker, football TE/LB | Competitive, proud of a finishing record but uneasy about attention. A decisive contribution or poor match is reflected honestly. Her episode concerns becoming a complete teammate rather than chasing headlines. |
| **Ren Ito** (`ito`) | Finisher, speed; soccer RW, hockey reserve winger and football WR/S | Youngest-feeling adult in the founding group; outwardly playful, inwardly worries about being left behind. Builds confidence through actual off-ball and receiving opportunities; notices the later prospects first. |
| **Milo Rowan** (`rowan`) | Playmaker, endurance; hockey reserve center, football RG/DT, basketball reserve possibility | Patient all-rounder who is overlooked because he solves ordinary problems. Organizes travel and helps the party cope when someone leaves. His optional chapter celebrates a meaningful contribution from an unfashionable role. |

These six are not disposable generic units. Each gets a distinctive visual profile, at least one conversation when introduced, an inter-party relationship, and one later story beat. Do not overwhelm the opening with twelve biographies.

### New recruits, arrivals and departures

Recruit from the existing authored prospects first. The current simulation academy's three active prospect places and annual sign/release rules are **not** the narrative party limit; campaign recruitment is authored and uses a separate availability policy over shared athlete build records.

| Character / ID | Recruitment | Motivation / function | Possible trajectory |
| --- | --- | --- | --- |
| **Amina Imani** (`imani`) | Guaranteed story join after the first soccer encounter in Ch. 2, before any keeper departure | A calm goalkeeper with strong distribution potential; wants a place where she can learn two sports rather than wait behind an established starter. | Initially anxious about replacing Shaw; he asks her to train with him. Becomes a legitimate keeper option even after he returns. |
| **Tess Lin** (`lin`) | Guaranteed story join in Ch. 4–5 after the opening circuit | An observant multi-sport Playmaker with timing/passing potential; skeptical of grand promises. | Helps expose weaknesses in the party's plans and shows how a transfer of technique can build a useful new role. Provides depth before departures. |
| **Remy Cruz** (`cruz`) | Optional Rovers-side encounter in Act II | Basketball Finisher with strength and contact potential; wants freedom to develop away from a single mandated position. | May join after an honest invitation, even if the party loses the exhibition. If declined, appears later as a friendly opponent or spectator; no mandatory battle depends on Cruz. |
| **Sam Foster** (`foster`) | Optional keeper/defense episode in Act II | Endurance, keeper eligibility and defensive training potential; wants to learn from both Shaw and Imani. | A third keeper alternative, not a requirement to survive the authored absence. |
| **Akira Sato** (`sato`) | Optional late-game introduction on the Forge route | Fast soccer Finisher; struggles to choose between stable training and independence. | An optional recruit or recurring opponent; use actual role/potential; not the unrelated Forge football tackle of the same surname. |
| **Jordan Miles** (`miles`) | Optional late-game Rovers training episode | Basketball/football Playmaker with endurance and timing potential; wants to be valued as a teammate. | Provides a different team-building option after Vale's decision; not a replacement copy of Vale. |

Start with twelve active story athletes, guaranteed Imani then Lin before required absences. At least eleven distinct available athletes, including a legal keeper in keeper sports, must be fieldable for every mandatory encounter. Hockey requires two complete skater lines plus a keeper; football uses the existing eleven-athlete two-way mapping. Optional refusals cannot strand the party. The roster validator must operate on actual legal lineups, not just count heads. Proposed availability gates: Shaw absent in Ch. 5–6 after Imani joins and returns by Ch. 7; Vale leaves after Ch. 8 with Lin already present; Vale is not selectable in the opposing encounter; her return is a narrative choice, not required to finish. Other departures are deferred until their chapter paths are demonstrably legal. No automatic permadeath. Preserve departing athletes' original progression and portrait IDs and keep their history readable.

## 5. Rivals, mentors and antagonists

The following are authored characters, distinct from the emergent nemesis feature. Existing rival IDs are sport-specific. A repeated surname does not imply the same athlete across sports. Proposed given names must bind explicitly to a stable ID, not fuzzy-name lookup.

| Character | Existing or proposed identity | Role in the story |
| --- | --- | --- |
| **Cass Quinn** | `forge-basketball-0-1`, existing PG Playmaker | Opening rival and ideological foil for Reed. Respects preparation, thinks the Comets rely on nostalgia. If Reed beats Cass, respect comes through that win; if Cass beats Reed, the actual nemesis system can promote Cass. Later teaches a hard lesson about releasing the ball to someone better positioned. |
| **Leo Duarte** | `forge-soccer-9-1`, existing ST Finisher | Unforgiving scorer whose own path out of a failing program makes him sympathetic to Forge. Forces the Comets to think about protecting the box. Can become a decisive rival through recorded results. |
| **Eli Quinn** | `forge-hockey-0-1`, existing center Playmaker; distinct from Cass | The quiet Forge tactician on ice. His preparation is a conversation with Chen. A real loss can promote him or another actual decisive player; do not assume he is the nemesis in every playthrough. |
| **Juno Park** | `forge-football-1-1`, existing RB Speedster; distinct from similarly named athletes | Explosive running specialist and challenge for Blake/Okafor. Respects the party's defenders who stop a legal run. His build and later adaptation should use the existing fair branch system. |
| **Rhea Marsh** | `breakers-basketball-1-1`, existing SG Finisher | Vale's example of an athlete who chose elite training without apologizing. Believes individuals deserve to choose their career. Friendly off the floor, ruthless when space opens. The story must not blame her for Vale's agency. |
| **Adrian Ames** | `rovers-basketball-0-1`, existing PG Playmaker | Charming advocate for traveling clubs. Offers a path into the circuit and challenges Reed's assumption that home is a fixed building. An ally whose team still plays to win. |
| **Mara Keene** | New non-playable coach / former Comets captain | Beloved mentor who made the old agreement. Her admission is the midpoint reveal. She does not solve the final crisis on Reed's behalf. Her later act is public accountability and sharing what she knows. |
| **Sera Calder** | New non-playable Circuit director | Main institutional antagonist, not a rival slot. Articulates the cost of running safe facilities and why consolidation seems responsible. The final confrontation is a negotiation after the team's matches, not a fight against Calder. |

### Emergent nemesis, alongside authored rivals

Use the delivered #82/#100 rivalry ledger and actual recorded contributions. A decisive opponent in a defeat receives the existing promotion and title when supported by evidence. The narrative can feature that person in an appropriate upcoming fixture, use real prior results in conversation, and show legal earned development/branch changes. A player who wins all encounters may form a respected authored rivalry, but the game must not invent a nemesis-defeat event. Other eligible rivals may emerge from any of the four sports. Preserve the current bounded development and no hidden-plan rules.

Authored personalities provide a voice; emergent events supply the specific history. If a non-authored opposing athlete earns the rivalry, give them an appropriate short original scene using their stable name, recorded reason and real match results, not a generic monologue pretending they are Cass. Support identity-preserving reactivation, departure, rivalry settlement and return. Do not add a second rival XP ledger. A former ally such as Vale needs an explicit campaign character-to-opponent-slot identity bridge and frozen legal build. The existing season rival generator cannot represent that merely by renaming a template.

## 6. The campaign spine

Working target: twelve core chapters in four acts, with a finale that may contain four discrete encounters and a small number of optional character episodes. This is an outline to revise, not a promise of a fixed playtime or all content at once. No mandatory procedural league grind between chapters.

| Ch. | Title / location | Story beat and battle | Consequence / party beat |
| --- | --- | --- | --- |
| **1** | The Last Light — Commons, Meridian | The Comets' hall is closing. An open basketball exhibition vs Forge proves the club can still compete. Opening five spotlight; teach a real pass/cut or screen combination. | A win earns public confidence and a direct invitation; a loss earns a conditional Rovers invitation after the club completes the exhibition honorably. Draw has its own line if legal. The initial result is real; a supported decisive defeat can create the first nemesis. |
| **2** | Eleven Names — Ironhaven | Soccer qualifier vs Forge. Show the full squad, Shaw's role, wide outlets and box defense. Imani is introduced as a trial keeper, not secretly an extra on-field player. | Regardless of result, Imani accepts a place to train; the qualifier result changes public standing and future seeding. Blake learns a new athlete is not a threat. |
| **3** | Cold Edges — Greenway | Hockey encounter vs Rovers on unfamiliar ice. The travel circuit reveals what local clubs provide. Teach line changes and a supported screen or bank outlet. | A win brings a venue partner's confidence; a loss gives an honest mentorship offer from Rovers and possible actual nemesis. Shaw discloses his caregiving commitment. |
| **4** | The Long Yard — Port Azure | Football qualifying encounter vs Breakers. Teach protection and a matched route, or a defensive gap response. The opposing academy is genuinely impressive. | Lin joins after the qualifying circuit. Vale is approached with a development offer. The Council's open circuit window admits the Comets to the next act if they complete the required four exhibitions; results determine standing, not a scripted champion. |
| **5** | Away from Home — Ironhaven | Shaw takes his announced leave. Soccer vs Forge (or a legal alternate scheduled opponent) spotlights Imani's first start if chosen. An earned early nemesis may appear. | Results shape confidence and a rivalry. Optional goalkeeper episode; Foster may join without being necessary. Reed learns to adapt the plan. |
| **6** | A Place to Stand — Greenway | Hockey against Rovers, with the old hall's renewal notice arriving. Their offer is to share resources, not rescue the party unconditionally. | Results determine the public exhibition's outcome and Rovers' competitive respect; they agree to hear the Commons proposal regardless. Optional Cruz / Rovers basketball episode. |
| **7** | The Signature — Meridian | Mara reveals that she signed the agreement. Basketball encounter against Forge in a public showcase; the game becomes a chance to demonstrate the new Comets rather than vindicate the old ones. | Shaw returns. The locker room splits over Mara. An honest conversation choice decides how Reed treats her; no XP penalty for choosing restraint. Vale confirms her plan to accept a fixed-term Breakers berth. |
| **8** | What We Owe — Port Azure | Football against Breakers. Tactical counterplay to their shell and pressure alternatives. Vale asks the team to support her choice, not promise her a starting spot. | Vale leaves after the encounter, whatever its result. The party retains enough eligible athletes; preserve Vale's growth. A new relationship scene replaces the empty locker with a letter, not a generic menu penalty. |
| **9** | Across the Line — Port Azure | Basketball rematch featuring Vale in Breakers colors as an actual legally fielded opponent. Marsh and Vale show different strengths. | The score is honest. The former allies acknowledge specific real plays. Reed cannot claim ownership of Vale because the Comets win; a respectful or strained conversation affects their relationship, not the actual score. |
| **10** | The People in the Stands — Greenway | Soccer or hockey coalition showcase; pick a concrete sport when outlining the encounter. Rovers and Forge members appear as people with competing goals. | Party choices and actual performance add evidence to the shared-use proposal. Vale's berth ends and a return invitation is available; she can remain independent. Optional Sato / Miles episodes. |
| **11** | The Right to Play — neutral grounds | A late-circuit challenge / semifinal with the strongest appropriate actual rival, using a real existing football or hockey encounter. A returning nemesis may be featured if eligible. | The Council agrees to hear the coalition case regardless of sporting victory. A real win grants the stronger final seed; a loss grants a lower-seeded placement or consolation route. A mandatory title qualifier may offer replay only if explicitly designated; no invented qualification. Mara gives her truthful testimony. |
| **12** | The Common Ground — final circuit | Four-sport finals or placement series depending on earned qualification. Each sport is a separate saved encounter, with distinct character spotlights and real results. The party can choose the best legal lineup. | Crown the actual competition winner under disclosed rules; do not grant the trophy after a defeat. The shared-use decision comes from the coalition, testimony and demonstrated support, and is separate from the trophy. Resolve Reed, Vale and Mara's arcs; show recruited/departed characters' own futures and actual rivalry outcomes. |

**Chapter design rule:** a main story event can be inevitable (a contract expires, Mara admits the truth, Vale takes her berth), but the result of a playable battle cannot be predetermined. Each chapter specification must name what a win, loss and any legal draw changes in the following scenes, record, available opportunities or route. Do not write all wins and losses as interchangeable flavor. The exact qualification/final rules must be designed before implementation. If the team cannot plausibly reach a title final, use a clearly named placement/consolation series with real stakes. Never call both paths the championship.

### Proposed endings

One main story resolves with variations rather than hundreds of branches:

- **Champions / a renewed Commons:** earned title and sufficient coalition support; the hall is renewed as a shared training institution. Reed learns that the championship is not a personal possession.
- **A future without the trophy:** no championship, but sufficient coalition support; a smaller or conditional shared-use program survives. The team accepts the real loss and has a credible future.
- **A new home:** if the coalition fails to secure the original hall, the Comets accept a shared home/travel partnership rather than pretending the old hall was saved. Show real costs, personal consequences and a hopeful continuation.

These are prospective narrative outcomes, not an implemented hidden morality score. A future route map must define a small set of understandable commitments and thresholds from actual decisions, not grindable approval points. Character epilogues depend on resolved personal choices, available athletes and supported match records; do not treat recruiting all characters as the one correct ending. The story can finish even if Vale chooses not to return.

## 7. Party relationships and character episodes

Relationships should emerge from conversations and what the athletes actually accomplish together. Start with a few authored bonds, not a complete relationship grid or romance simulator.

| Relationship | Conflict | Example optional episode / tactical implication |
| --- | --- | --- |
| Reed ↔ Vale | Loyalty vs autonomy | Review a real pass-and-run partnership. During her departure, Reed may support her or challenge her decision, but cannot veto it. Later scenes reference actual paired play and the opposing encounter. |
| Shaw ↔ Imani | Stewardship vs replacement | Keeper training and distribution rehearsal; learn from each other. Shaw's leave is planned. If Imani starts after his return, he is allowed to be disappointed without becoming an enemy. |
| Okafor ↔ Adeyemi | Support vs recognition | An exhibition or practice rewards a real screen/finish or defensive recovery, not only scoring. Character dialogue acknowledges actual contribution. |
| Chen ↔ Santos | Planning vs improvisation | Compare two legal route or passing plans. A cooperative scene can unlock an existing lesson/trial opportunity, not an invisible chemistry modifier. |
| Blake ↔ Mara | Trust and accountability | After the reveal, talk to each in the Commons. No forced reconciliation; both acknowledge the earlier decision and its real consequences. |

Initial bond design: track a small number of story flags and verified shared accomplishments (a real assisted score, protected run, matched rotation, etc.). Use existing event attribution and existing passive/signature slot constraints. A character episode may offer a lesson, practice opportunity, distinct build choice or new character scene. New combat ability effects require regular gameplay design, preview/resolution parity and counters. No automatic +10% because two portraits have a heart. Preserve the player's agency to develop any eligible job. No romance system in initial scope; it can be discussed later.

## 8. Encounters and battle preparation

Treat each match as a tactical RPG map. The scene establishes **why**, the encounter data establishes **what**, and the engine establishes **what actually happened**.

### Encounter specification (design contract)

Every encounter definition should include an immutable authored ID and version; chapter and location; sport and venue; opening roster availability and legal role/keeper constraints; opponent roster/build and public tactical system; engine rules/policy and initial match state/seed; allowed turn limit/objective supported by that engine; visible stakes and optional challenge; outcome mapping for win/loss/draw, clear next scene and route; one-time rewards/joins/leaves; encounter checkpoint and replay rules. Do not implement an unsupported short scenario by editing final scores or truncating recorded turns.

First four encounters use the existing full match structure and known legal starting states unless a focused scenario adapter is separately validated. Later maps may include a public late-game challenge, a specific deficit to overcome, protecting a lead, a character episode with a real supported secondary objective, or a rivalry rematch. Use actual score/remaining turns, same direct order limits, legal movement, actual result and support/counter mechanics. A new objective such as “concede no goal for N turns” must be real and disclosed before kickoff. Defeat may alter the route; no forced scripted loss. Rehearsal remains isolated, cannot award story or match rewards and need not reveal the actual battle seed.

Between battles the player sees a compact **camp screen**: Continue story; Talk to companions (optional highlighted conversations); Prepare party (roles, builds, training/lesson choice); optional encounter/map. Show story stakes, available athletes, meaningful choices and upcoming opponent. Reuse current training and mastery operations through a campaign policy; do not expose an entire weekly simulation dashboard. Prefer a bounded camp opportunity per chapter, no forced repeatable daily management, no invented new economy until a design justifies it. Use existing graph/portrait art, reduced motion, skip and controller/touch controls. Show recruitment or departure before confirming the next battle, and show legal alternatives.

## 9. Opening playable chapter — vertical slice

**Title:** The Last Light  
**Location:** the Commons, Meridian.  
**Playable starting group:** Reed, Vale, Blake, Diaz, Okafor; the wider twelve-athlete Comets roster exists in the party.  
**Opponent:** Forge basketball, Cass Quinn and the legal existing starting five.  
**Objective:** complete the public exhibition; win if you can. Teach a real combination through existing legal orders; don't require successful RNG as a tutorial gate. Optional recognized assist/screen is based on recorded events.

### Scene beats (sample dialogue; not final script)

**Prologue — empty stands**

The lights go out row by row while Mora tests the scoreboard. The hall's closing notice is folded beneath the captain's notebook. Reed arrives with the old team crest.

> **Reed:** “We can still put five on the floor.”  
> **Diaz:** “Five isn't a club.”  
> **Okafor:** “It's a start.”  
> **Mara:** “The open circuit starts tonight. If you want the Comets to be a team again, they need to see you play.”

Vale ties her shoes without looking up.

> **Vale:** “Fine. But put my name on the sheet because I'm good enough. Not because I'm still here.”

The player sees the match card and selects a preparation option: review a pass-and-cut combination with Reed/Vale, or review screen-and-release with Okafor and another legal athlete. This opens existing isolated practice and loadout tools, not a permanent mandatory tutorial reward. Let a player skip straight to the match with the legal starting five.

**Tunnel — before the game**

> **Cass Quinn:** “The banner's old, Reed. The court isn't.”  
> **Reed:** “Then let's play on it.”

Show actual starters, both clubs and visible opening systems. Use the real broadcast introduction.

**Battle**

Resolve actual basketball turns. Use a short contextual coach hint about matched orders if asked. Respect all existing action limits, counters, randomness and recorded replay. Do not interrupt every turn with dialogue. One optional intermission line can react to the actual score or supported achievement if its prerequisite exists.

**After the final whistle**

- **Win:** Cass acknowledges the actual result and the invitation is direct. Reed tries to claim this is proof the old club is back; Vale says it is only proof that this team can play. A photo or letter of support enters the story record.
- **Loss:** Cass's team won, with a named decisive rival only when recorded. Reed wants to replay the game; Okafor asks him to hear a Rovers representative's offer instead. The conditional invitation introduces a different preparation/travel route with a real additional commitment (host the Rovers community clinic later, not a fake league win). Record the defeat; no forced restart. If no meaningful individual is attributable, no promoted nemesis.
- **Draw, if legal:** the exhibition proves neither team superior; the Rovers invitation is conditional on a shared showcase. No false claim about who won.

After the scene, show the actual result, earned progression and optional companion conversation. Save at the next-chapter checkpoint. The player must be able to reload mid-match or after settlement without duplicating rewards, scene flags or recruitment. The same source of fixture stats drives the report and the scene. A later direct path or conditional commitment needs to be implemented with real visible consequences, not just alternate text.

## 10. Technical boundary and incremental delivery

The campaign is new; this document does not authorize changing existing simulated season outcomes or rewriting the engine. The current 12 founding profiles and six prospects are defined in [club.ts](../src/club.ts) and [prospects.ts](../src/prospects.ts). Rival source identities are in [rival-rosters.ts](../src/rival-rosters.ts); rivalry settlement in [athlete-rivalries.ts](../src/athlete-rivalries.ts). Story content references IDs with explicit mapping and stable authored records.

- A versioned campaign save needs independent chapter/scene/encounter progress, party availability, choices and committed result/reward receipts. Reuse athlete build operations and exact engine snapshots, but do not force the season scheduler or academy release rules to simulate the story. Keep the existing Club Season and its save format readable.
- Capture the legal player and opponent builds, stable participant IDs, encounter definition/version, story constraints, opening state and seed, rule/policy versions and committed plans at kickoff. On completion settle real score and event evidence, then update story progression and availability once. A scene cannot mutate an active encounter. Resume uses the original capture even if the story definition later changes.
- Define persistent protagonist/party and opposing identity mapping before former allies play against the party. Keep single character identity and development while assigning one legal side per encounter. Do not use name-only aliases or duplicate bodies. Handle existing sport-specific rivals separately.
- Validate all reachable chapter paths with minimum-party rosters, keeper availability, hockey two-line and football two-way legality, optional recruit declines, authored departures/returns, loss/draw routes, replay and reload. Do not add generic silent filler players to hide a roster defect.
- Narrative assets and scripts must be offline-compatible. Use accessible, skip-capable text/portrait dialogue, dialogue history and consistent focus; no new voice-acting budget assumption. Protect reduced motion, gamepad, keyboard and touch.
- First deliver a complete chapter with real outcomes and continuity, then the four-sport opening-act slice, then expand in chapter increments. Include actual-build screenshots and automated acceptance for the story → prep → battle → settlement → next scene loop; preserve the existing regression suite. Do not gate ongoing development on formal human testing, comprehensive balance tuning, physical hardware or multiplayer.

### Open creative decisions for owner review

1. Confirm this grounded fictional sports world and central theme, or push the setting further into speculative/fantasy drama.
2. Confirm Reed as a fixed ensemble captain rather than a customizable manager/avatar. Given names and pronouns are provisional; revise any that do not fit established artwork and personality.
3. Confirm the Commons/independent-academy conflict and Mara's difficult historical choice as the main plot. Decide how politically complex the Council should become.
4. Confirm Vale's deliberate temporary departure, the option not to return, and the handling of Shaw's planned absence. Ensure investment survives and remaining party is legal.
5. Decide whether the proposed four-act/twelve-chapter spine is the right scope. Finalize real competition/qualification rules and actual encounter lengths before writing the complete script.
6. Decide how many optional recruits and character episodes to author for the first campaign. Start with a small cast focus rather than a universal social system.
7. Review sample opening dialogue and story art direction before implementation. Portraits and first chapter need a consistent visual voice.

**Next deliverable:** a reviewed opening chapter script and encounter/state contract, followed by a playable Chapter 1 on a feature branch. This draft establishes the direction and principal cast; it does not claim any narrative feature is shipped.
