# The roadmap: the updates still to build, and their designs

Written 6 Dec 2026, trimmed 9 Dec 2026. Every update offered was numbered: 1–61 on 6 Dec, 62–65 on
9 Dec. On 9 Dec all 65 were checked against the game: 17 were cut (two of them already built), 21
were folded into others, and 27 are left. Numbers never change, so a folded update goes by the
number it joined. The team and camp updates are designed in [team-and-camp.md](team-and-camp.md);
this file only adds to them.

How each one reaches players:
- **Deploy on its own**: goes live as soon as it's built and checked.
- **Commit each part, deploy together**: committed part by part, released when the group is done.
- **Commit only**: players see nothing, so there's nothing to deploy.

**Ready** means it can be built as described in the list. **Designed** means a section below
describes it. Every choice in those sections was decided on 6 Dec 2026, so all 27 can be built.

## Where it stands (11 Dec 2026)

All 27 are built, on the branch `events-and-polish`. What came out differently from the designs:

- **21, real regional scenes.** A fighter is in only with a Wikipedia article (English or Polish)
  that gives a birth date, a height and a record.
    - KSW has 64 real fighters: eight of its champions, two interim champions, the rankings and the
      next cards.
    - The LFA has one (Nick Maximov) and Cage Warriors none: their champions have no such article.
      Those belts are held by made-up fighters or stand empty.
    - That's 65 more fighters, not the 150 to 300 estimated.
- **23, real head coaches.** Counted, and nobody to add: 7 fighters' articles name a head coach, and
  no gym has two fighters naming the same one.
- **16, real fighters.** Their finishes, pace and takedowns are fitted one fighter at a time to their
  official statistics and records (`src/data/real-ways.json`).
- **33, smaller saves.** A save is split into parts named after their own content
  (`src/state/disk.ts`), not one part a year. A part that hasn't changed isn't written again, so a
  usual weekly save writes about a tenth of what it did.
- **50, far-off fights.** The win chances come from a small neural net trained on the full engine's
  fights, not from tables, and the rounds from real engine fights kept as templates
  (`src/engine/quick.ts`).

Faults found and fixed on the way. They weren't on the list, and the version live on 11 Dec still
has them:

- **The phone's inbox.** Up to 860 px wide, no message could be read or answered: a later style rule
  undid the one-column layout (since 4 Dec). Ten more small-screen rules were undone the same way.
  `scripts/check-pages.mjs` looks for this now.
- **Regional belts stood empty** for a fifth to nearly half of the time. Bigger shows signed
  champions the week after they won, and the Contender Series took ONE's. Champions now mostly defend
  first, and an empty belt goes to the top of the next card: about an eighth of the time now.
- **The Hall of Fame.** Every retiring champion went in on the day. The class of July was chosen only
  in years when 1 July is a Saturday. Now it's the first Saturday of July, three at most, ten months
  after the last fight.
- **Missed weight in title fights.** It was as common as in any other fight, about one title fight in
  fifteen, and a champion lost the belt for it. Now it's about one in sixty.
- **Stars leaving the UFC** signed for a regional show the same day. Now they hold out for the PFL or
  ONE for eight months, and top contenders seldom leave at all.
- **Late calls from ONE.** A fighter yet to win a pro fight could be rung by ONE days before a card;
  the UFC, the PFL and the regional shows all ask for wins first. ONE now asks what the PFL does.
- **The clock of a late finish.** A finish whose last exchange would have run past the horn took its
  time from the commentary's dice, so with the commentary off it could land a second or two apart.
  It comes from the fight's own dice now (`node scripts/run.mjs scripts/check-sound.ts` compares).
- **Real records, streaks and methods** that the old data had wrong (`scripts/records.mjs`).

After a data refresh (`npm run data:refresh`; the steps and what each writes are at the top of
`scripts/refresh-data.mjs`) or a change to the fight engine:
1. `npm run build:ways`, about 20 minutes: the real fighters' habits.
2. `npm run check`. If the quick model has drifted from the engine, `npm run build:quick` (about 15
   minutes) builds it again.

---

## Corrections found while designing

Checking the code and the sources changed two of the updates still listed:

- **14, fight week.** Catchweights, weight misses, fines and replacements already exist. ONE's
  hydration test is what's left (California's fight-day check was cut on 9 Dec).

  "Pay-per-view against Fight Night" is dropped. Since 2026 every UFC event in the US is on
  Paramount+, with no pay-per-view.
- **36, money.** The game still pays a "Pay-per-view share" to UFC main-event stars. With no US
  pay-per-view, that line needs replacing; see item 36.

**Fixed on 6 Dec (a bug, found while checking item 23).** Two stories replaced a gym's head coach
with a made-up name (`career/circle.ts`, `career/life.ts`):
- At a real gym with a named coach, they could move that real coach elsewhere.
- They could give a real gym a made-up head coach.
- At the 314 real gyms that name no coach, messages read ", head coach".

Now:
- Neither story moves the named coach of a real gym.
- A real gym's new head coach stays unnamed.
- Messages from a coach with no name on record are signed "Head coach".

Tested on three cases:

| Case | Result |
|---|---|
| American Top Team (coach named) | Kept its coach. |
| A real gym with no coach named | Never got a made-up name. |
| A made-up control gym | The story still fired six times. |

---

## The list, trimmed on 9 Dec 2026

27 updates left. Each says what was folded into it.

### Deploy on its own

**The team**

- **1.** Every staff number does something: Motivation, Recovery, Peaking, Cutting, Planning,
   Communication. Today the third number does nothing. *Ready.*
- **3.** A market you can compare: the candidates who would work with you, in a table sorted by any
   number, price or fit, each with what they add and what they cost, the head coach's pick
   marked. *Ready. With 5.*
- **9.** A head coach of your own, paid a share of each purse. *Designed below.*

**The camp**

- **11.** Stage 3, the scout, paid per camp. *Ready, in team-and-camp.md.*
    - A report marked sure, likely or a hunch.
    - The scouting sheet removed; the film room moves into the Opponent tab.
    - The coach plans from the report.
- **12.** Stage 4, the camp timeline. *Ready, in team-and-camp.md.*
    - Readiness broken down.
    - The team's warnings.
    - Camp settings moved out of Training.
- **13.** Rehab at the UFC Performance Institute. *Designed below; trimmed.*

**Fight week and fight night**

- **14.** ONE's hydration test. *Designed below; trimmed.*
- **15.** "Why did it go that way?": a fight's turning points, tied to the plan, the camp and the
    report. *Designed below.*

**Real data**

- **16.** Real fighters fight, finish and are judged like the real thing. *Ready. With 17 and 19.*
    - Each one's simulated stats checked against his official UFC stats, with a "real vs this
      world" card.
    - Signature finishes from each fighter's real record.
    - Split and majority decisions at the real rates.
- **21.** Real regional scenes, and more real head coaches where a published source names them.
    *Designed below. With 23.*

**Screens**

- **28.** Colour and accessibility: shapes and labels as well as colour, and a colour-blind palette.
    *Ready; trimmed.*
- **31.** Learn by playing: a guided first camp. *Designed below.*

**Your fighter**

- **62.** Standing orders for every fight. *Designed below.*
- **65.** A quicker fighter page: a jump bar, panels that fold, and a top box with only the next
    fight. *Designed below. With 30.*

**Speed and pages**

- **49.** Same fights, faster: the fatigue factor, traits, ratings and gym lists worked out once; up to
    a quarter faster, the same fights. With a check that flags a year more than 10% slower or a
    save more than 10% bigger. *Ready. With 61.*
- **50.** A lighter model for far-off fights. *Designed below.*
- **51.** Faster pages: the Athletes page's sort keys computed once (123 ms to a few), and the inbox's
    newest 50 with "Show more", old read messages pruned. *Ready. With 52.*

### Commit each part, deploy together

**Money.** Released one at a time, these would shift the economy several times and leave careers
off balance in between. One balance check covers the group.

- **34.** The regional grind. *Ready. With 32's ticket quota.*
    - A monthly budget.
    - Jobs that cost training sessions.
    - Loans and advances.
    - A scholarship.
    - Tickets to sell at local shows: 40 (*game number*) or less money; a hometown following sells
      them easily, and selling them takes media time.
- **36.** Pay and tax: the pay-per-view share replaced, tax by country group, the purse as a fighter
    reads it. *Designed below; trimmed.*
- **39.** Difficulty that differs, with a comparison on New Career; Easy starts with a cheap
    nutritionist. *Designed below. With 7.*

**Trust, morale and the corner.** They share trust. Released alone, the trust bars would do
nothing.

- **40.** The corner and trust. *Ready. With 38, 41 and 42.*
    - Stage 5: the corner made from your team, and trust bars.
    - Morale as one number with its reasons shown; trust with reasons; poaching both ways.
    - Personality that plays out: loyalty, temper, ego.
    - Staff who leave when you can't pay them, and ask for raises after big wins.
- **43.** Coach advice that can be wrong. *Designed below.*

**Home and the menu.** Home's layout depends on where the pages end up.

- **44.** Home rebuilt around what needs you now, with the week in one card, what the team did, and the
    inbox split into "needs you" and "for your information". *Designed below. With 4, 25 and 27.*
- **45.** Fewer pages: 19 entries to 12, plus Guide and Settings, with features shown only once they're
    in reach. *Designed below. With 26.*

**Fight styles.** One balance pass, checked together.

- **55.** The style balance pass. *Ready. With 56, 57, 58 and 60.*
    - Rebalance the styles that miss their targets.
    - The three style slots count alike.
    - Counters that actually counter.
    - The corner reads every style.
    - The full style check fails on a miss, like the quick one.
    - Measured again on 9 Dec, at mastery 70 against a fighter with no style: striking styles win
      49–67% (Counter-puncher 67%), wrestling 44–57%, grappling 42–61%. Submission hunter (42%) and
      Ground-and-pounder (44%) still do worse than no style (48%).

**Saves.** One migration.

- **33.** Smaller saves that write only what changed. *Designed below. With 59.*

### Commit only

- **46.** Automatic checks. *Ready. With 47.*
    - Screenshots of every page compared after each change.
    - The team rules in `npm run check`: one coach per price band, the coach's week as good as
      the standard one, people surviving a save and reload, real gyms keeping their coaches.

### Cut on 9 Dec 2026

| # | Update | Why it's cut |
|---|---|---|
| 2 | Specialties change what a coach teaches | Built: a specialist teaches their style 30% faster, and the market tags them "Your style". |
| 6 | Busy coaches miss sessions | Fewer sessions, with no choice to make. |
| 8 | Who they are: backgrounds and past fighters | Flavour only. The useful part, a record of the coach's reads, is in 43. |
| 10 | The agency's staff as named people | Manager mode's agents and levels already make the same choices. |
| 18 | Ageing tuned to real win rates | Ageing was reworked in 4.4 (peaks by weight class, early developers). Tuning it to averages would flatten the early developers. |
| 20 | Data freshness on screen | Settings, About already gives the roster's dates. |
| 22 | The UFC's media panel list | The UFC is replacing the panel with a rating list, which the game already uses. |
| 24 | Fight histories for made-up fighters | Invented fights nobody can open, and no choices. |
| 29 | Your career next to real careers | Flavour. Legacy already holds the real record book. |
| 32 | Four new events | The sparring cut exists (a camp injury you can fight through), the bribe has no real choice, and the gym closure is rare and mostly a cost. The ticket quota moved to 34. |
| 35 | Sponsors with obligations | Sponsors already follow the UFC's kit deal: they pay for posts and appearances. |
| 37 | Staff paid per camp or by a share | Weekly pay works. The head coach's share stays in 9, the scout's camp fee in 11. |
| 48 | The design docs | Built. |
| 53 | Redraw only what changed | Only if a page is still slow after 51. |
| 54 | A lighter stylesheet | It helps only the first load; the game is kept for offline play after. |
| 63 | A plan that reads the body | Medical suspensions already force the break, and short-notice calls already bring quick fights. |
| 64 | Pick your challenger | The call-out after a win and the champion's "Big fights only" plan already do it. |

### Changed on 9 Dec 2026

- **13** is rehab only. UFC fighters can already train at the institutes, which are UFC-only
  gyms.
- **14** is ONE only. What California's fight-day rule says now couldn't be confirmed.
- **28** keeps the system's reduced-motion setting, which the game already follows; no switch of
  its own.
- **36** taxes by country group. The US rate includes self-employment tax, and 30% is held back
  from foreign fighters in the US. No US tax brackets.
- **40** keeps morale as one number and shows its reasons, rather than three numbers.

---

## The designs

Each section has the same parts:
- **Today**: what exists.
- **What you see**: the change on screen.
- **Rules**: how it works.
- **Save**: what it costs the save file.
- **Checks**: how it's tested.
- **Decided**: the choice made, where there was one.

Numbers marked *game number* are mine, to be tuned. Everything else comes from the code or from
the sources at the end.

### 9. A head coach of your own

**Today:** The gym's head coach does three jobs:
- builds the week (stage 2);
- talks through offers (`career/advisor.ts`);
- leads the corner.

You can hire private coaches for striking, wrestling, grappling, S&C and nutrition, but not a head
coach. team-and-camp.md already gives the role its numbers (Teaching, Tactics, Motivation) and its
pay (a private head coach takes 8–12% of purses).

**What you see:** The Team page's gym panel already shows the head coach (or "Not on record"). It
gets a Hire button, and the head coach joins the market as a sixth role. A private head coach takes
over three things:
- the week;
- the game plan;
- the corner.

The gym stays for the room, the facilities and its other coaches.

**Rules:**
- Who can hire one: pros at regional level or above, or a fighter with a following, the same as
  level-1 people. The market shows two or three.
- Pay is a share of each purse, taken at the payout. *Game number:* 8–12%, within the plan's range.
  While you have one, the gym's cut drops to 5% (*game number*): you still train in its room, but
  the head coach's part of the cut no longer goes to the gym.
- What the numbers drive:
  - Teaching builds the week (stage 2 reads it in place of the gym's head coach quality);
  - Tactics drives the plan (stage 3) and the corner's calls (stage 5);
  - Motivation drives recovery between rounds and after a loss.
- A real gym's head coach can't be hired away (the plan's rule). A private head coach is always a
  made-up person.
- He comes with you if you change gyms. In a garage gym he is the whole coaching staff.

**Save:** One more person.

**Checks:** Stage 2's parity test, run on a private head coach. A private coach of the same quality
as the gym's should build weeks that grow the fighter the same.

**Decided (6 Dec 2026):** with a private head coach, the gym's cut drops to 5%.

### 13. Rehab at the UFC Performance Institute

**The facts:** The Performance Institute is free to UFC athletes. It offers:
- strength and conditioning;
- physical therapy;
- nutrition;
- sports science and recovery.

It has three sites:
- Las Vegas, opened 2017;
- Shanghai, 2019;
- Mexico City, 2024.

The three are already gyms in the game, for UFC fighters only. In real life it isn't a fight gym:
athletes keep their own coaches for the fighting.

**What you see:** Under a UFC contract, the injury screen offers "Rehab at the PI": free, and about
15% faster back (*game number*). Away from home it costs travel and housing ($900 a week, *game
number*), or nothing if your gym is in the same city.

**Rules:**
- UFC only: from the first fight of the contract until it ends.
- Cut on 9 Dec: the camp at the PI. A UFC fighter can already train there as their gym.

**Save:** One flag on the injury.

**Checks:** A UFC fighter's injuries with and without rehab at the PI: about 15% shorter, never
longer.

**Decided (6 Dec 2026, trimmed 9 Dec):** rehab only.

### 14. ONE's hydration test

**Today:** Fight week already has:
- weight misses with an extra hour;
- fines of 20% or 30% to the opponent;
- the opponent's miss (take the fight and the fine, or hold out);
- the title only for the one who made weight;
- catchweights and short-notice replacements;
- a broken scale;
- the pre-fight scan;
- medical suspensions.

**How ONE does it:**
- The weigh-in comes with a urine test. A specific gravity of 1.0250 or below passes.
- A fighter can't weigh in until they pass.
- One who passes but misses weight can try again in the window, passing both.
- ONE bans IV rehydration.

**In the game:**
- A ONE weigh-in is hydration first, then weight. Failing ends the same way as a miss: a
  catchweight or no fight.
- Big cuts fail. A ONE fighter fights near their walking weight, and the nutritionist's job is
  staying hydrated at that weight.
- The chance of failing the test grows with the size of the cut. *Game number:* rare under 3% of
  body weight, likely over 6%.

**Cut on 9 Dec:** California's fight-day weight check. The commission reviewed its rules in 2024,
and what is in force now couldn't be confirmed.

**Dropped:** pay-per-view against Fight Night (see Corrections).

**Save:** None.

**Checks:**
- A ONE fighter with a 2% cut passes nearly always.
- One with an 8% cut fails most of the time.

### 15. "Why did it go that way?"

**Today:** After a fight you get round-by-round statistics with a line of plain words per round
(`world/report.ts`), and the after-fight messages. Nothing says why it went the way it did.

**What you see:** A "Why" card on the result screen and on the fight's page, for your own fights:
three to five lines, each a cause with its numbers. The kinds of line:

| Cause | Example |
|---|---|
| The plan | "The body work you planned landed 31 times. His gas tank went in round 3." |
| The camp | "Your cardio faded in round 3: the camp's conditioning ended at 61, under the 70 planned." |
| The cut | "A hard cut: about 6% less power in round 1." |
| The scout's report (stage 3) | "The scout said he fades (Likely): wrong. He threw more in round 3 than in round 1." |
| The corner (stage 5) | "The switch to takedowns after round 1 won round 2." |
| Luck | "A knockdown the odds put at 1 in 15." |

**Rules:**
- The engine records what it already uses:
  - each plan item's attempts and landings;
  - damage by source;
  - fatigue at the end of each round;
  - the night's condition (the cut, rust, injury, freshness);
  - the corner's changes.
- A small reader picks the lines that moved the result most, against what the same two fighters
  do on average.
- The scout's lines need stage 3. The plan, camp, cut and luck lines can come first.

**Save:** Kept for your last 20 fights, about 400 bytes each.

**Checks:** Across 1,000 test fights with a planted cause (a forced bad cut, a forced weak gas
tank), the card names the planted cause in most of them.

### 21. Real regional scenes

**Today:** All the regional and local promotions exist, but their fighters are made up:
- regional: LFA, Cage Warriors, KSW, Jungle Fight, Pancrase, Brave CF, EFC, Eternal MMA;
- local: CFFC, Shooto, FEN, Hexagone and the rest.

The 1,035 real fighters were all UFC (730) or PFL (305) when this was written.

**What you see:** The regional promotions' champions and best-known regulars are the real people,
with real records, as the UFC's are.

**Data:**
- **Who:**
  - Wikipedia's list of current MMA champions;
  - each promotion's own article (its current champions);
  - KSW's list of current fighters;
  - Cage Warriors' and LFA's event lists, for the regulars of recent main cards.
- **Each fighter:** from their own Wikipedia article where one exists: record, age, nationality
  and team. `build-history.mjs` already reads these articles. There are no official statistics at
  this level, so attributes come from the record and the level, as for made-up fighters.
- **Licence:** CC BY-SA 4.0, like the rest of the data.
- **Not used:** Sherdog and Tapology. Their terms don't allow it.

**Rules:**
- The same as for real UFC fighters: never a made-up coach or gym. The team comes from the
  article, or no gym is named.
- Champions as of the snapshot's date.
- The rest of each roster stays made up.

**Size:** *Estimate:* 150 to 300 more fighters, about 80–150 KB more in `roster.json`.

**Checks:**
- Each regional champion in the game matches the source.
- No fighter is on both the UFC/PFL lists and a regional one.

**Decided (6 Dec 2026):** KSW first, then Cage Warriors and LFA.

**With 23:** the same pass adds real head coaches for more real gyms (below).

### 21, with 23: real head coaches for more real gyms

**Today:**
- 44 of the 358 real gyms name a head coach. Those names come from the roster source.
- The gyms added from Wikipedia name none, on purpose (`teams.json`: none is on record).
- Today's fix keeps stories from moving or inventing a real gym's coach.

**What you see:** More real gyms show their real head coach. The rest still say "Not on record".

**Data:** A name is used only where a published source names that person as the gym's head coach:
- The gym's own Wikipedia article: the infobox, or the lead ("founder and head coach").
- Fighters' Wikipedia articles: the infobox's trainer field, used when at least two current
  fighters of the gym name the same person as head coach.

Each name is kept with its source in `gym-fixes.json`, as the fixes are today. How many this finds
isn't known until it's run, so I'd count first, then decide.

**Rules:**
- A real head coach can't be hired away. You join the gym instead (the plan's rule).
- Stories never move them (fixed today).

**Checks:**
- Every named coach has a source line.
- Today's real-gym test becomes a permanent check (item 46, with 47).

**Decided (6 Dec 2026):** both count as sources: the gym's own article, and two of its fighters
naming the same head coach.

### 31. Learn by playing

**Today:**
- A "Your first weeks" card on Home for the first 60 days, with four links.
- The How to play page (Help).
- Tips on the loading screen.

**What you see:** A "Guided first camp" switch on New Career, on by default for a first career.
The first fight is offered in week one, and the camp walks you through itself. At each step one
control is highlighted, with one line from the coach beside it, on the page itself:
1. **The offer:** purse, opponent, date. Accept it.
2. **Training:** the coach's week, the focus and the intensity.
3. **The team:** the nutritionist, and why (the weight).
4. **The opponent:** the scout's report and the plan (stage 3).
5. **Fight week:** media day, the scale.
6. **Fight night:** one corner decision.
7. **After:** the purse, line by line, and the "Why" card (item 15).

**Rules:**
- A step ends when you do the thing.
- "Skip the guide" works at any point.
- A finished step never comes back.
- The How to play page stays as the reference.

**Build:**
- The career keeps the guide's step.
- Each control carries a marker the guide can find.
- The first offer comes early while the guide is on.

**Checks:** The screen check opens each step's page and finds its marker.

**Decided (6 Dec 2026):** built after stage 3, with the scout's step in it.

### 33. Smaller saves that write only what changed (with 59)

Both change the save format, so they share one migration.

**Smaller (33):**
- Attributes as arrays: a quarter of each fighter's data is attribute names written out again.
- Retired fighters slimmed.
- Old bouts' statistics folded into career totals.
- About half the size.

**Only what changed (59).** Today every save packs the whole world, compresses it and writes one
record. At five years:
- 13.4 MB packed;
- 3.3 MB compressed;
- 225 ms to pack and 322 ms to compress, in idle slices.

Bouts older than a year are 5.6 MB of that (raw), and retired fighters about 2.8 MB.

**Rules:**
- **The archive:** a finished year's bouts, events, news and retired fighters go into one part per
  year. It's written once, when the year ends, and never again.
- **The core:** everything else (the career, active fighters, this year), written each save.
- **Loading** reads the core and the archive parts.
- **An export file** joins them into one file, as today.
- **Safety:**
  - A year's part is written before the core that lists it, in one transaction.
  - On loading, every part the core lists must be there, or the monthly backup loads instead.
- **Old saves:** the first save after the update splits the old record.

**Gain:** At five years, each save writes about 60% of today's bytes, before item 33 halves them
again. It also stops growing as the old years pile up.

**Checks:**
- Save and load at years one, three and five; the loaded world matches exactly.
- Stop a save half-way (simulated), then load.

### 36. Pay and tax from published figures

**Today:** These already come from published figures:
- the UFC's starting pay ($12,000 to show, $12,000 to win);
- its compliance pay, by number of fights;
- the 2026 bonuses: $100,000 for Fight or Performance of the Night, $25,000 for a finish that
  earns neither;
- weight-miss fines (20% or 30%);
- the gym's cut (5–10% in the sources) and the manager's (10–20%).

Tax, though, is one rate by the year's income: 6% to 38%.

**Changes:**
1. **Tax by country group** (trimmed 9 Dec: no US tax brackets):
   - **A US fighter:** one effective rate by the year's profit that includes self-employment tax
     (15.3%: 12.4% Social Security up to the year's limit, and 2.9% Medicare). Costs come off
     first: the gym's cut, the manager, staff, camps and travel.
   - **A fighter from abroad, fighting in the US:**
     - The promotion holds back 30% of the whole purse.
     - A Central Withholding Agreement can lower that, if applied for at least 45 days before.
     - It's settled at the year's end against tax at home.
   - **Everywhere else:** one effective rate per group of countries, close to today's table.
2. **The pay-per-view share.** Since 2026 the UFC's US events are on Paramount+, with no
   pay-per-view. How stars' points work now hasn't been published. The game still pays a
   "Pay-per-view share" for UFC main events.
   - Replace it with a "headliner bonus" in a star's contract.
   - It's negotiated: a fixed sum per main event.
   - It makes no claim about pay-per-view.
3. **The purse as a fighter reads it:**
   - gross;
   - what the promotion held back;
   - what the team took;
   - costs;
   - tax due later.

**Save:** None. These are rules.

**Checks:**
- Hand-worked examples (a US regional fighter, a Brazilian fighting in Las Vegas) match to the
  dollar.
- A typical US career's five-year money stays within 10% of today's, unless we decide it shouldn't.

**Decided (6 Dec 2026, trimmed 9 Dec):** tax by country group, with US self-employment tax and the 30% held back from foreign fighters; no US brackets.

### 39. Difficulty that differs

**Today:** Difficulty changes four things:
- the starting money;
- a created fighter's potential;
- the fight-prep help: the camp's plan, the odds, the corner, ranges for the opponent's numbers,
  opponents who study you, how much the plan decides (0.8 to 1.55), and the number of tapes
  (5/4/3/3);
- on Hard, staff numbers show as ranges.

It can be changed in Settings at any time and counts from the next camp.

**The levers** (all *game numbers*, to be tuned):

| | Easy | Normal | Hard | Very hard |
|---|---|---|---|---|
| Purses | +15% | | −10% | −15% |
| Costs: living, staff, camps | −15% | | +10% | +15% |
| Injuries in camp | ×0.75 | | ×1.15 | ×1.3 |
| Matchmaking | first five fights against weaker opponents | | | promotions test prospects early |
| Contracts | one more fight, +5% pay | | | cut after two losses in a row |
| Ageing | the decline starts a year later | | | a year earlier |
| Close decisions | fair | fair | fair | fair |
| The team | a cheap nutritionist with the gym (from 7) | | | |

On New Career, the table shows under the difficulty choice. A change in Settings applies from the
next camp, as it does now.

**Checks:** 20 careers per difficulty over five years. The money at year three, the win rate and
the injuries should line up in order, Easy to Very hard.

**Decided (6 Dec 2026):** judging stays fair on every difficulty.

### 43. Coach advice that can be wrong

**Today:** The manager's advice already varies (`career/advisor.ts`):
- a better manager reads the odds more accurately;
- a bold one leans towards yes, a careful one towards no.

The coach's notes on the week and the plan are always right.

**What you see:** The head coach says how sure he is: "I'm sure", "I think", "My gut says". This is
the same scale as the scout's report.

**Rules:**
- **Accuracy follows his Tactics,** and the scout's report under it (stage 3). *Game number:* a
  coach at 8 misreads a matchup about one time in four; one at 17, about one in fifteen.
- **His specialty tilts it:** a wrestling coach sees wrestling answers more often (team-and-camp.md
  §1.2).
- **Ego:** a high-ego coach argues twice before accepting your change.
  - Overrule him when he's right, and trust drops (stage 5).
  - Overrule him when he's wrong, and he trusts your judgment more and argues less.
- After the fight, the "Why" card (item 15) says whether his read was right.
- It needs stage 3 (the report) and stage 5 (trust).

**Checks:** Over 1,000 plans, the share of wrong reads matches the Tactics table.

**Decided (6 Dec 2026):** the Team page shows his record of right and wrong reads.

### 44. Home rebuilt around what needs you now

**Today:** In fighter mode, Home has:
- the next-fight card;
- a waiting offer;
- Condition, Deal and This week;
- the inbox;
- the top of your division;
- Coming up and Top stories;
- the action cards;
- the first-weeks guide.

**What you see:** Three bands:
1. **Needs you:** only what waits on you, one button each:
   - offers;
   - inbox decisions;
   - a warning from the team;
   - the camp's next decision.

   When nothing waits: "Nothing waits on you", and Continue.
2. **Your fight and your week:**
   - the next fight, with readiness (stage 4);
   - the week in one card (from 25), with a line on what each person in the team did (from 4);
   - your condition.
3. **Around you:**
   - your division's top five, with your place;
   - coming events;
   - top stories.

   Folded away on short screens.

Manager mode has the same bands, for the clients.

**Rules:**
- Everything on Home is one click from its page.
- No two panels show the same fact.
- It depends on item 45 (where links lead) and stage 4 (item 12).
- The inbox gets the same split (from 27): "Needs you" and "For your information", with deadlines
  pinned at the top until answered.

**Checks:** `scripts/measure-home.mjs` confirms the first band shows without scrolling, at 1366×768
and on a phone.

### 45. Fewer pages

**Today:** In fighter mode there are 19 entries:
- Home, Inbox;
- Profile, Training, Team, Fight, Media, Contracts, Money;
- Events, Rankings, Amateur, Athletes, News, Promotions, Promoter, Legacy;
- Guide, Settings.

**What you see:** 12 in the list, with Guide and Settings at the foot:

| Group | Pages |
|---|---|
| | Home, Inbox |
| You | Profile (with a Media tab), Training, Team, Fight, Business (Contracts and Money) |
| World | Events (with News), Rankings (with Titles and Amateur), Athletes, Promotions (with Promoter, once in reach), Legacy |

Manager mode: Clients (with Media), Scouting, Training, Fights, Business.

**Rules:**
- Old addresses keep working: they open the right tab.
- The jump search still finds the old names.
- The phone's bottom bar stays the same: Home, Inbox, Fight, Profile.
- Team keeps its own page, as decided.
- Features appear once they're in reach (from 26): Promoter, the BMF race and the UFC-only panels
  show when they matter to the career.

**Decided (6 Dec 2026):** Media goes under Profile; Legacy stays a page of its own.

### 50. A lighter model for far-off fights

**Today:** Every fight in the world runs the full engine. That's 5.6 of a year's 12.8 seconds
(44%).

**Rules:**
- **The full engine wherever anyone looks:**
  - your promotion and division, and the next divisions;
  - ranked fighters in the UFC, PFL and ONE;
  - title fights;
  - real fighters;
  - your past and likely opponents;
  - every fight on a card you fight on or watch.
- **The quick model for the rest:** mostly amateur, local and regional fights far from you.
  - The winner comes from the full engine's own win chance for that pair: ratings, style matchup,
    condition.
  - The method and round come from the full engine's rates at that level, adjusted by each
    fighter's finishing habits.
  - No round statistics. These fights keep no report anyway.
- **Calibration:** 100,000 full-engine fights, run once, build the quick model's tables. The engine
  check compares the two:
  - the win chance within 1.5 points at each rating gap;
  - the methods within 2 points in each division.

**Gain:** At most about a third of a year's time. First I'd count what share of fights are far-off.

**Risk:** A far-off fighter whose record the quick model made may later meet you. The win chances
and finish rates are the same, so the record reads the same.

**Checks:**
- The above.
- A five-year world: champions' ages, records and finish rates unchanged within noise.

**Decided (6 Dec 2026):** real fighters always get the full engine.

### 62. Standing orders for every fight

**Today:**
- Every ordinary offer waits in the inbox for an answer.
- The Team page's standing orders have one switch: short-notice calls.
- A champion has a plan for the reign (`career/reign.ts`). Its "Every challenger" accepts title
  fights the day they're offered.

**What you see:** Under Standing orders on the Team page, a row for offers with four choices:
- Ask me each time (today's way, and the default);
- Take every fight my promotion offers;
- Ranked opponents only;
- At least $X to show.

**Rules:**
- An offer that matches is accepted the day it arrives, with a line in the inbox. One that
  doesn't waits for you, as now.
- Never applied to:
  - short-notice calls, which have their own switch;
  - a fight at another weight, or a catchweight;
  - a teammate;
  - another promotion's offer.
- The manager asks when a contract is signed: how should offers under this deal be handled?
- A champion's title fights follow the plan for the reign, not these orders.
- Manager mode: per fighter, with a column on the Agency page.

**Save:** One field per fighter.

**Checks:** A year under each order. Every accepted offer matches it, and none of the excluded
kinds is accepted.

### 65. A quicker fighter page

**Today:**
- The fighter page's Overview is one long column of panels.
- The profile's top box shows more than the next fight.

**What you see:**
- A row of links under the page tabs, one per panel, that stays on screen while scrolling. The
  same on Training and Team.
- Each panel folds, and stays folded next time.
- On a phone, all but the first two panels start folded.
- The top box shows only the next fight, and the amateur record for an amateur fight (from 30).

**Save:** None. Folded panels are kept in the browser.

**Checks:** The screen check (item 46) opens each page at phone width and finds the links.

## Decided (6 Dec 2026)

The owner took the recommended choice on all 16. The rows for updates cut on 9 Dec are gone, and two were trimmed:

| Item | Decision |
|---|---|
| 9 | With a private head coach, the gym's cut drops to 5%. |
| 13 | The Performance Institute is for rehab only (trimmed 9 Dec). |
| 21 | KSW first, then Cage Warriors and LFA. |
| 23 | Both count as sources: the gym's own article, and two of its fighters naming the same head coach. |
| 31 | The guided first camp is built after stage 3. |
| 36 | Tax by country group, with US self-employment tax (trimmed 9 Dec). |
| 39 | Judging stays fair on every difficulty. |
| 43 | The Team page shows the coach's record of reads. |
| 45 | Media goes under Profile; Legacy stays a page. |
| 50 | Real fighters always get the full engine. |

---

## Sources

Used in the designs above, as of 6 Dec 2026:

- **No pay-per-view from 2026:**
  - [UFC and Paramount+](https://www.cbssports.com/mma/news/ufc-paramount-announce-landmark-media-rights-agreement-in-exclusive-partnership-nixing-ppv-model) (CBS Sports)
  - [The end of the PPV era](https://www.si.com/mma/ufc-leaves-espn-for-new-streaming-partner-paramount-ends-pay-per-view-era) (Sports Illustrated)
- **ONE's hydration test:**
  - [ONE Championship's rules](https://onefc.com/martial-arts)
  - [ONE X weigh-in results](https://www.scmp.com/sport/martial-arts/mixed-martial-arts/article/3171860/one-x-weigh-results-8-fighters-fail-hydration) (SCMP)
- **US tax:**
  - [Withholding on foreign athletes](https://www.irs.gov/individuals/international-taxpayers/withholding-of-tax-on-payments-to-foreign-athletes-and-entertainers) (IRS)
  - [Central Withholding Agreements](https://www.irs.gov/cwa) (IRS)
  - [Self-employment tax, Publication 334](https://www.irs.gov/publications/p334) (IRS)
- **UFC Performance Institute:**
  - [Wikipedia](https://en.wikipedia.org/wiki/UFC_Performance_Institute)
  - [The Mexico City PI](https://www.ufc.com/news/mexico-city-performance-institute-changing-lives-ufc-roster) (UFC.com)
- **Regional data:**
  - [List of current MMA champions](https://en.wikipedia.org/wiki/List_of_current_mixed_martial_arts_champions)
  - [List of current KSW fighters](https://en.wikipedia.org/wiki/List_of_current_KSW_fighters)
  - [Cage Warriors](https://en.wikipedia.org/wiki/Cage_Warriors)
  - [Legacy Fighting Alliance](https://en.wikipedia.org/wiki/Legacy_Fighting_Alliance)
- **The team's cuts** (gym 5–10%, manager 10–20%):
  - [Team Fury blog](https://mmatraininghub.s3.amazonaws.com/Expenses-for-MMA-Fighters-–-Team-Fury-Blog.html)
  - [Grounded MMA](https://groundedmma.com/?p=4130)
  - [Bloody Elbow on Myles Jury](https://bloodyelbow.com/2015/10/26/ufc-featherweight-myles-jury-reebok-expenses-fighter-pay)
