# The roadmap: every update, and the design of the 21 that needed one

Written 6 Dec 2026. One list of all 61 updates offered so far, sorted by how each reaches players,
then a design for each of the 21 that needed detail. The team and camp updates are designed in
[team-and-camp.md](team-and-camp.md); this file only adds to them.

How each one reaches players:
- **Deploy on its own**: goes live as soon as it's built and checked.
- **Commit each part, deploy together**: committed part by part, released when the group is done.
- **Commit only**: players see nothing, so there's nothing to deploy.

**Ready** means it can be built as described in the list. **Designed** means a section below
describes it. Every choice in those sections was decided on 6 Dec 2026, so all 61 can be built.

---

## Corrections found while designing

Checking the code and the sources changed four items:

- **22, the rankings.** The UFC began replacing the media panel on 22 June 2026 with the
  Meta UFC Rankings, a rating model built from fight data. The game already ranks the UFC that
  way (`world/rankings.ts`). What the game lacks is the media panel's list, which still runs
  alongside the new one during the change. Item 22 is now that.
- **32, new events.** Six of the nine events I listed already exist (added 29 Nov):
  - a clip that goes viral;
  - a documentary crew;
  - visa trouble;
  - the old tear the pre-fight scan finds;
  - the opponent missing weight;
  - drug testing.

  Four new ones replace them.
- **14, fight week.** Catchweights, weight misses, fines and replacements already exist. Two
  things are left:
  - ONE's hydration test;
  - California's fight-day weight check.

  "Pay-per-view against Fight Night" is dropped. Since 2026 every UFC event in the US is on
  Paramount+, with no pay-per-view.
- **36, money.** The game still pays a "Pay-per-view share" to UFC main-event stars. With no US
  pay-per-view, that line needs replacing; see item 36.

**Fixed today (a bug, found while checking item 23).** Two stories replaced a gym's head coach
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

## The total list

**Built, not committed: can be deployed now**
- Stage 1, the team as people, with the market fix.
- Stage 2, the coach builds the week.
- Today's fix for real gyms' head coaches.

### Deploy on its own

**The team**
1. Every number does something: Motivation, Recovery, Peaking, Cutting, Planning, Communication. *Ready.*
2. Specialties change what a coach teaches; the market shows the fit with your style. *Ready.*
3. A market that fits the fighter: candidates near your level, with what each adds and costs. *Ready.*
4. What each person did this week, and a team summary: cost, share of income, growth. *Ready.*
5. Compare and pick: the market as a sortable table, the head coach's pick marked. *Ready.*
6. Busy coaches miss sessions when another of their fighters has a fight. *Ready.*
7. Easy starts with a cheap nutritionist. *Ready.*
8. Who they are: a background, the fighters they've worked with, their record in your camps. *Designed below.*
9. A head coach of your own. *Designed below.*
10. Manager mode: the agency's staff as named people. *Designed below.*

**The camp**

11. Stage 3, the scout. *Ready, in team-and-camp.md.*
    - A report marked sure, likely or a hunch.
    - The scouting sheet removed; the film room moves into the Opponent tab.
    - The coach plans from the report.
12. Stage 4, the camp timeline. *Ready, in team-and-camp.md.*
    - Readiness broken down.
    - The team's warnings.
    - Camp settings moved out of Training.
13. The UFC Performance Institute for UFC fighters. *Designed below.*

**Fight week and fight night**

14. ONE's hydration test and California's fight-day weight check. *Designed below; changed.*
15. "Why did it go that way?": a fight's turning points, tied to the plan, the camp and the report. *Designed below.*

**Real data**

16. Real fighters fight like themselves, with a "real vs this world" card. *Ready.*
17. Real finishing techniques, from each fighter's real record. *Ready.*
18. Ageing tuned to real win rates by age. *Ready.*
19. Judges tuned to the real split and majority decision rates. *Ready.*
20. Data freshness on screen: when the roster was taken, what changed since. *Ready.*
21. Real regional scenes: the champions and regulars of KSW, Cage Warriors, LFA and others. *Designed below.*
22. The UFC's media panel list next to its rating list. *Designed below; changed.*
23. Real head coaches for more real gyms, where a published source names them. *Designed below.*
24. Fight histories for made-up fighters. *Designed below.*

**Screens**

25. The week in one card after Continue. *Ready.*
26. Features shown only once they're in reach: Promoter, the BMF race, the UFC-only panels. *Ready.*
27. The inbox split into "needs you" and "for your information". *Ready.*
28. Colour and accessibility: shapes and labels as well as colour, a colour-blind palette, reduced motion. *Ready.*
29. Your career next to real careers. *Ready.*
30. The profile's top box: only the next fight, the amateur record for amateur fights. *Ready.*
31. Learn by playing: a guided first camp. *Designed below.*

**Events**

32. Four new unexpected events. *Designed below; changed.*
    - A cut in sparring.
    - A bribe to lose.
    - The gym out of action.
    - A ticket quota.

**Speed**

49. Same fights, faster: cache the fatigue factor, traits, ratings and gym lists; up to a quarter faster, same results. *Ready.*
50. A lighter model for far-off fights. *Designed below.*

**Pages**

51. Athletes page: sort keys computed once; 123 ms to a few ms. *Ready.*
52. Inbox: the newest 50 and "Show more"; old read messages pruned. *Ready.*
53. Redraw only what changed: measure in a browser first. *Designed below.*
54. A lighter stylesheet: 247 KB; low priority. *Ready.*

### Commit each part, deploy together

**Money.** Released one at a time, these would shift the economy several times and leave careers
off balance in between. One balance check covers the group.

34. The regional grind. *Ready.*
    - A monthly budget.
    - Jobs that cost training sessions.
    - Loans and advances.
    - A scholarship.
    - Crowdfunding.
35. Sponsors as offers with obligations, under each promotion's rules. *Ready.*
36. Pay and tax from published figures, and the pay-per-view share replaced. *Designed below.*
37. Paying staff the way MMA does: by the week, by the camp or a share of purses. *Designed below.*
38. Staff leave when you can't pay them, and ask for raises after big wins. *Ready.*
39. Difficulty that differs, with a comparison on New Career. *Designed below.*

**Trust, morale and the corner.** All four share trust. Released alone, the trust bars would do
nothing.

40. Stage 5: the corner made from your team, and trust bars. *Ready.*
41. Morale and loyalty: confidence, motivation, happiness, trust with reasons, poaching both ways. *Ready.*
42. Personality that plays out: loyalty, temper, ego. *Ready.*
43. Coach advice that can be wrong. *Designed below.*

**Home and the menu.** Home's layout depends on where the pages end up.

44. Home rebuilt around what needs you now. *Designed below.*
45. Fewer pages: 19 entries to 12, plus Guide and Settings. *Designed below.*

**Fight styles.** One balance pass, checked together.

55. Rebalance the styles that miss their targets. *Ready.*
    - 7 off on strength within their group.
    - Submission hunter and Ground-and-pounder below plain.
    - Counter-puncher at 67%.
56. The three style slots count alike. *Ready.*
57. Counters that actually counter: the three outside 51–62%. *Ready.*
58. The corner reads every style: 13 styles named under 4% of the time. *Ready.*

**Saves.** Both change the save format, so one migration.

33. Smaller saves. *Ready.*
    - Attributes as arrays.
    - Slim retired fighters.
    - Old bouts' statistics folded.
    - About half the size.
59. Saves that write only what changed. *Designed below.*

### Commit only

46. Automatic screen checks: screenshots of every page compared after each change. *Ready.*
47. Team-system checks in `npm run check`. *Ready.*
    - One coach per price band.
    - The coach's week as good as the standard one.
    - People survive a save and reload.
    - Real gyms keep their coaches.
48. The design docs in `docs/plans`. *Ready.*
60. The full style check fails on a miss, like the quick one. *Ready.*
61. A speed and size check: a year's time and the save size, against a limit. *Ready.*

In total: 40 ready, 21 designed below, with their choices decided.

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

### 8. Who they are

**Today:** A person has:
- a name, country and age;
- a reputation and three numbers;
- a specialty;
- temper, ego and loyalty;
- pay.

Nothing says where they come from or what they've done.

**What you see:** On the Team card and in the market, each person gets three more things:
- **A background line**, made from the role, specialty, age and country. For example:
  - "Fought on the regional scene in the 2010s (14-6), coaching since 2018";
  - "Wrestled for the national team";
  - "Came from rugby strength work";
  - "Sports dietitian, a clinic in Leeds before fighters".
- **Fighters they've worked with**: two to four, each with a level ("a regional champion", "a
  ranked UFC lightweight"). These are made-up names only. A real fighter here would invent a real
  person's coach.
- **In your camps**: how many camps they worked, your record after those camps, and what they
  added. That comes from the weekly tracking of item 4: growth for coaches, weight made for
  nutritionists, injuries avoided for S&C.

**Rules:**
- The background follows the numbers:
  - an ex-fighter tends to have high Technique;
  - a career teacher, high Teaching;
  - the level of the fighters they've worked with matches their reputation.
- It's made from the person's id. It costs nothing to keep and never changes.
- The camp record is three small numbers per person. It's also kept for the last 12 people who
  left, so a coach you rehire brings their record back.

**Save:** About 30 bytes a person.

**Checks:**
- No past fighter's name matches a real fighter's.
- The background's level fits the reputation.

**Decided (6 Dec 2026):** names only, without links.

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
- A busy head coach with fights of his own misses sessions (item 6).
- A real gym's head coach can't be hired away (the plan's rule). A private head coach is always a
  made-up person.
- He comes with you if you change gyms. In a garage gym he is the whole coaching staff.

**Save:** One more person.

**Checks:** Stage 2's parity test, run on a private head coach. A private coach of the same quality
as the gym's should build weeks that grow the fighter the same.

**Decided (6 Dec 2026):** with a private head coach, the gym's cut drops to 5%.

### 10. Manager mode: the agency's staff as named people

**Today** (`career/agency.ts`):
- Agents are a count: $3,200 a month each, and each adds two clients.
- Three specialists are levels 1 to 3, bought with a button: a scout ($2,800 a month per level),
  a matchmaking liaison ($3,500) and a contract lawyer ($4,000).

**What you see:** The agency's staff work like the Team page: one card per person, a market below,
numbers from 1 to 20.

| Role | Numbers | What they do |
|---|---|---|
| Agent | Negotiation, Client care, Network | Pay in offers; clients' morale and loyalty; sponsors and which promotions return calls. Up to three clients each; the Clients page shows whose. |
| Scout | Eye, Reach, Pace | How true the potential read is (today's `scoutAccuracy`); which regions' amateur circuits they watch; prospects read a month. |
| Matchmaking liaison | Contacts, Timing, plus a home promotion | Pitch odds; how early they hear what a promotion needs. |
| Contract lawyer | Drafting, Clauses, Disputes | Better terms; keeping out the right to match (level two today); holdouts and releases. |

**Rules:**
- A monthly market, as for fighters. Pay is monthly, as the agency's books are.
- An agent with more than three clients, or a scout covering more than two regions, does each job
  less well.
- Agency staff work for you. They're never shown as a real fighter's coach.
- Old saves: each agent becomes an agent of quality 60. A level 1, 2 or 3 specialist becomes a
  person of quality 60, 72 or 85, the same mapping stage 1 used for private coaches.

**Save:** Up to about ten people.

**Decided (6 Dec 2026):** the market only; the level buttons go.

### 13. The UFC Performance Institute

**The facts:** The Performance Institute is free to UFC athletes. It offers:
- strength and conditioning;
- physical therapy;
- nutrition;
- sports science and recovery.

It has three sites:
- Las Vegas, opened 2017;
- Shanghai, 2019;
- Mexico City, 2024.

It isn't a fight gym: athletes keep their own coaches for the fighting. The game already uses
Shanghai as the Road to UFC venue, and Mexico City is a real gym in the data that some fighters
list as their team.

**What you see:** Under a UFC contract, a "UFC Performance Institute" option appears in two places:
- **In the camp setup:** strength and conditioning, nutrition and recovery are done at the PI.
  - Those three use the PI's staff (*game number:* quality 82) when they're better than your own.
  - Fight training stays at your gym.
  - The PI is free. You pay travel and housing (*game number:* $900 a week), or nothing if your
    gym is in the same city.
- **On the injury screen:** "Rehab at the PI", free, and about 15% faster back (*game number*).

**Rules:**
- UFC only: from the first fight of the contract until it ends.
- It can't be combined with an altitude camp. You're at one or the other.
- The PI shouldn't beat an elite private team. It's good, it's free, and it's far from home.

**Save:** One flag on the camp.

**Checks:** A UFC fighter's year with the PI against one without. Fewer injuries and more growth,
but no more than a very good private S&C coach gives.

**Decided (6 Dec 2026):** camps and rehab only.

### 14. ONE's hydration test and California's fight-day weight check

**Today:** Fight week already has:
- weight misses with an extra hour;
- fines of 20% or 30% to the opponent;
- the opponent's miss (take the fight and the fine, or hold out);
- the title only for the one who made weight;
- catchweights and short-notice replacements;
- a broken scale;
- the pre-fight scan;
- medical suspensions.

**What's left:**

1. **ONE Championship's hydration test.** How ONE does it:
   - The weigh-in comes with a urine test. A specific gravity of 1.0250 or below passes.
   - A fighter can't weigh in until they pass.
   - One who passes but misses weight can try again in the window, passing both.
   - ONE bans IV rehydration.

   In the game:
   - A ONE weigh-in is hydration first, then weight. Failing ends the same way as a miss: a
     catchweight or no fight.
   - Big cuts fail. A ONE fighter fights near their walking weight, and the nutritionist's job is
     staying hydrated at that weight.
   - The chance of failing the test grows with the size of the cut. *Game number:* rare under 3%
     of body weight, likely over 6%.
2. **California's fight-day weight check.** California's 2017 plan added a second check on fight
   day. A fighter who has gained back more than 10% is recommended to move up a division. A 2019
   rule cancels a bout at 15% over the contracted weight. The commission reviewed these in 2024,
   and I couldn't confirm what is in force now.

   In the game, for events in California only:
   - The second check runs.
   - Over 10% brings a letter recommending a move up.
   - Ignore it twice, and the commission won't license you at that weight in California.
   - The 15% cancellation goes in only if a current source confirms it.

**Dropped:** pay-per-view against Fight Night (see Corrections).

**Save:** None.

**Checks:**
- A ONE fighter with a 2% cut passes nearly always.
- One with an 8% cut fails most of the time.
- A California event sends the letter only above 10%.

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

The 1,035 real fighters are all UFC (730) or PFL (305).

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

### 22. The UFC's media panel list next to its rating list

**What changed:**
- On 22 June 2026 the UFC and Meta launched the Meta UFC Rankings: a rating model built from fight
  data (who you beat, how, recent form, a penalty for inactivity). It refreshes after every event,
  shows the top 15 in each division, and began replacing the media panel.
- The panel's list still exists, and the UFC still refers to it in matchmaking. No end date has
  been given.
- The new model has no pound-for-pound list.

The game already ranks the UFC the new way (`world/rankings.ts`: Elo, who you beat counts most, a
small finish bonus, decay after 18 months out). Its comment says the UFC launched it in October;
it should say 22 June. That's a comment only; nothing on screen.

**What you see:**
- For the UFC, the Rankings page shows two columns: "Official (rating)" and "Media panel", with the
  difference marked (▲3, ▼2).
- About a dozen made-up outlets and writers vote. Each has a lean: finishes, activity, big names,
  home country. Each votes a top 15 per division, scored by place. A fighter's row shows each
  voter's vote.
- The UFC's pound-for-pound list is the panel's, since the rating model has none.
- Matchmaking during the change:
  - A title shot needs the top of either list.
  - A fighter high on one list and low on the other becomes a news story ("the rating has him 4th,
    the media 11th").
- The PFL and ONE keep one list each.

**Save:** The panel's top 15 per division, about 2 KB. The ballots are worked out when shown.

**Checks:** The two lists mostly agree (*game number:* four of the top five shared on average), but
not exactly.

**Decided (6 Dec 2026):** both lists, side by side.

### 23. Real head coaches for more real gyms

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
- Today's real-gym test becomes a permanent check (item 47).

**Decided (6 Dec 2026):** both count as sources: the gym's own article, and two of its fighters
naming the same head coach.

### 24. Fight histories for made-up fighters

**Today:** Made-up fighters start with a record: wins and losses by method (`makeRecord`). There
are no fights behind it, so their page lists only fights in this world. Real fighters show their
real history.

**What you see:** A made-up fighter's fight history starts with "Before this world". Each fight
there has:
- a date;
- the opponent;
- the promotion;
- the result, method, round and time.

The fights in this world follow.

**Rules:**
- **Made when the page opens:** from the fighter's id and the world's seed. Never saved, and
  always the same.
- **Matches the record exactly:** wins, losses, draws, and the KO/SUB/decision split.
- **Dates like a real career:** between the fighter's debut age (18–24) and the world's start, two
  to four fights a year, with longer gaps after losses. The current streak matches the record.
- **Promotions by level:** first the amateur circuit, then the region's local promotions, then the
  regional ones. A made-up UFC fighter came up through the regional scene.
- **Opponents:** made-up names only, unlinked. Never a real fighter, which would invent a real
  person's record. Never a fighter of this world either, because that fighter's own history
  wouldn't have the bout.

**Save:** Nothing. Under a millisecond a fighter.

**Checks:** For 5,000 fighters:
- each generated history adds up to the record exactly;
- no opponent's name matches a real fighter's.

**Decided (6 Dec 2026):** made-up pros get a short amateur record too.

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

### 32. Four new unexpected events

**Today:** There are 15 twists, for fight week and the years between (`career/twists.ts`), and 46
life events (`career/life.ts`), all on one clock: a quiet first four weeks, then three weeks between
surprises. Six of the nine I listed are among them.

**New:**
1. **A cut in sparring.** Stitches over the eye, two weeks out.
   - You choose: pull out, or fight on it.
   - Fighting on it raises the chance the cut reopens and the doctor stops the fight.
   - The commission's doctor looks at it at the medical.
2. **A bribe to lose.** Money offered to lose in a named round.
   - You choose: refuse, report it to the commission, or ignore it.
   - Reporting brings a quiet word of thanks, and nothing in public.
   - There's no "accept". See below.
3. **The gym out of action.** A fire, a flood or a lost lease closes your gym for two to six weeks.
   - Train at a partner gym, at a cost, in a different room.
   - Or train in a garage, at lower quality.
4. **A ticket quota.** A local promotion wants you to sell 40 tickets (*game number*), or take less
   money.
   - A fighter with a hometown following sells them easily.
   - Selling them takes media time.

**Rules:**
- Weights and cooldowns as for the life events.
- They share the one clock.

**Checks:** Each event can be forced, and each answer does what it says.

**Decided (6 Dec 2026):** no "accept" path for the bribe.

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
1. **Tax by where you live and where you fight:**
   - **A US fighter:**
     - income tax on profit, by brackets;
     - plus self-employment tax of 15.3% (12.4% Social Security up to the year's limit, and 2.9%
       Medicare).
     - Costs come off first: the gym's cut, the manager, staff, camps and travel.
   - **A fighter from abroad, fighting in the US:**
     - The promotion holds back 30% of the whole purse.
     - A Central Withholding Agreement can lower that, if applied for at least 45 days before.
     - It's settled at the year's end against tax at home.
   - **Everywhere else:** for now, one effective rate per group of countries, close to today's
     table. Building it from published rates needs its own sources pass.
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

**Decided (6 Dec 2026):** (a): the US in detail, other countries by group.

### 37. Paying staff the way MMA does

**Today:**
- Private coaches are paid by the week (`wageFor` in `career/people.ts`).
- The gym takes its cut of every purse.

The sources give:
- 5–10% of the purse for the gym and head coach;
- 10–20% for a manager.

The plan in team-and-camp.md already says:
- nutritionists and analysts are paid per camp;
- S&C coaches by the month or per camp.

**What you see:** Each person in the market shows the terms they'll take. You pick one when hiring:
- **By the week** (as now): they work every week.
- **Per camp:** one fee when the camp starts, about six weeks' pay for an eight-week camp (*game
  number*). They work that camp only and cost nothing between camps. For nutritionists, analysts
  and S&C.
- **A share of the purse:** 5–10% for coaches, or 8–12% for a private head coach (item 9), taken
  at the payout. Nothing when you don't fight, and more after a big win.

**Rules:**
- Who takes what: learners and decent people take any terms. Elite people want a share or a camp
  fee.
- A share is taken from show money, win money and bonuses, the same base as the gym's cut.
- Terms change at a renewal: every six months, or after a title win (item 38's raises).
- Notice depends on the terms:
  - by the week, two weeks;
  - per camp, until the camp ends;
  - a share, until the next fight.
- Old saves: everyone hired keeps weekly terms.

**Save:** One field per person.

**Checks:** Over a five-year career, the team costs 10–30% of income (the measure from item 4).

**Decided (6 Dec 2026):** shares are taken from show, win and bonuses, like the gym's cut.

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
   - the week in one card (item 25);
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
- It depends on item 45 (where links lead), item 25 and stage 4.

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

### 53. Redraw only what changed

**Today:** The world is one object, changed in place. Every change redraws all 36 components (in 25
files) that read it. Render times with a five-year world (server render):

| Page | Time |
|---|---|
| Athletes | 123 ms |
| Inbox | 12 ms, but 134 KB of page |
| Everything else | under 10 ms |

**The plan:**
1. **Measure in the browser.** Time from Continue to a settled screen, page by page, on a
   five-year world. Commit only.
2. **Only if a page still takes over about 100 ms after items 51 and 52:**
   - Components subscribe to parts of the world: fighters, events, the career, the inbox.
   - A change marks the parts it touched.
   - A component redraws only when its part changed.

**Decided (6 Dec 2026):** nothing until it's measured.

### 59. Saves that write only what changed

**Today:** Every save packs the whole world, compresses it and writes one record. At five years:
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

## Decided (6 Dec 2026)

The owner took the recommended choice on all 16:

| Item | Decision |
|---|---|
| 8 | The fighters a coach worked with are names only, without links. |
| 9 | With a private head coach, the gym's cut drops to 5%. |
| 10 | The agency hires from the market only; the level buttons go. |
| 13 | The Performance Institute is for camps and rehab only. |
| 21 | KSW first, then Cage Warriors and LFA. |
| 22 | The UFC's two lists side by side. |
| 23 | Both count as sources: the gym's own article, and two of its fighters naming the same head coach. |
| 24 | Made-up pros get a short amateur record too. |
| 31 | The guided first camp is built after stage 3. |
| 32 | No "accept" path for the bribe. |
| 36 | Tax: the US in detail, other countries by group. |
| 37 | Shares are taken from show, win and bonuses. |
| 39 | Judging stays fair on every difficulty. |
| 43 | The Team page shows the coach's record of reads. |
| 45 | Media goes under Profile; Legacy stays a page. |
| 50 | Real fighters always get the full engine. |

---

## Sources

Used in the designs above, as of 6 Dec 2026:

- **UFC rankings:**
  - [UFC and Meta unveil the Meta UFC Rankings](https://www.ufc.com/news/ufc-and-meta-unveil-meta-ufc-rankings) (UFC.com)
  - [How the new model works](https://www.cbssports.com/ufc/news/ufc-fighter-rankings-system-new-model-how-it-works/) (CBS Sports)
  - [The launch](https://frontofficesports.com/article/ufc-leans-further-into-ai-usage-with-new-meta-rankings/) (Front Office Sports)
- **No pay-per-view from 2026:**
  - [UFC and Paramount+](https://www.cbssports.com/mma/news/ufc-paramount-announce-landmark-media-rights-agreement-in-exclusive-partnership-nixing-ppv-model) (CBS Sports)
  - [The end of the PPV era](https://www.si.com/mma/ufc-leaves-espn-for-new-streaming-partner-paramount-ends-pay-per-view-era) (Sports Illustrated)
- **ONE's hydration test:**
  - [ONE Championship's rules](https://onefc.com/martial-arts)
  - [ONE X weigh-in results](https://www.scmp.com/sport/martial-arts/mixed-martial-arts/article/3171860/one-x-weigh-results-8-fighters-fail-hydration) (SCMP)
- **California's weight rules:**
  - [The 2017 plan](https://sherdog.com/news/news/CSAC-Unanimously-Passes-Significant-New-WeightCutting-Regulations-121497) (Sherdog)
  - [The 2019 rule](https://www.espn.com/mma/story/_/id/27853748/california-state-athletic-commission-passes-rule-combat-extreme-weight-cutting) (ESPN)
  - [The commission's March 2024 minutes](https://dca.ca.gov/csac/meetings/minutes/20240304_minutes.pdf)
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
