# Version 5: the interface from zero, and the career as a story

The user, 23 December 2026: "you can rework the UI/UX too, because it's not a total rework if the
UI/UX is not being updated"; "the talk can be more interactive, or any other improvement in talking
section"; "UI/UX can be rework from 0 and for talk, media or anything can be updated or even rework
to be more interactive story and many more like that".

## Six rules

1. **A page opens with its answer.** The dark stage at the top says the number, the date or the name
   you came for, not the page's name and a line about it.
2. **One next step, always in the same place.** Continue sits top right on a computer and under the
   thumb on a phone. Nothing important needs a long scroll.
3. **The career is a story.** What happens is told by a person and answered in words. People react,
   follow up and remember.
4. **Square is content, round is control.** If it's round you can press it. Red is you, blue is the
   other corner, gold is a belt.
5. **Nothing hides behind a second menu.** Six places on top, each saying how it stands; their pages
   in one row under them.
6. **Same or more detail.** Every feature, number and button of 4.8 is still there.

What stays from before, because the user asked for it: light pages with a dark stage, bold type
instead of drawn figures, clean ranking rows, a menu that is never cut off, pickers at full size,
night mode, no empty halves, no long scrolls. What goes: the dark side menu, the ticker and the strip
of chips under the bar, the outlined word behind every title, the red slash on every box.

## The frame

- **Top bar (64 px):** the mark; six places with a live line under each name (Today "3 need you",
  Fight "31 days · Taira", Fighter "#3 · 18-9", Talk "2 want a word", Business "$591k", World
  "UFC 336 · Sat"); the date; Continue with its Skip menu.
- **Second row (40 px):** the pages of the place you're in; on the right Search, Guide, Settings,
  sound, full screen, all by name.
- **Phone:** a bar at the foot with Today, Fight, Continue (round, in the middle), Talk, Menu. Menu is
  a full sheet with every page.

Places: Today (Today, Messages) · Fight (Camp, Opponent, Game plan, Fight week) · Fighter (Profile,
Training, Team) · Talk (People, Press and rivals) · Business (Contracts, Money, Own a promotion) ·
World (Events, Rankings, News, Athletes, Promotions, Champions, Amateur, Legacy, Compare).
An agency has Clients (Clients, Scouting, Training) in place of Fighter.

## Type and colour

One family, Archivo, in four widths: names and big numbers 62% wide and heavy, names in rows 75%,
headings 110% and bold in ordinary case, everything that is read at its normal width. (Until 25
December spoken words were set in a serif; the user asked for one lettering everywhere.)

One set of sizes: 12 marks, 13 labels and notes, 14 rows, 15 text, 17 what somebody says and what
opens a page, 20 headings, then 24, 28, 34, 42, 52, 64, 80, 104. Stage titles come in two sizes: a
name or a number up to 80, a sentence or a long name up to 64. Weights and line heights belong to the
width they're used with (`src/ui/css/base.css` lists them); `scripts/check-ui.tsx` fails on a rule
that leaves these steps.

Every page has one left edge: a title, the words under it, the facts and the answers start on the
same line, with a face or a number hanging to the left of it.

Texts beside each other stand on one line, whatever their sizes (`align-items: baseline`); only a
face, a flag and a bar keep to the middle of the row. `scripts/check-pages.mjs` fails on two texts
that miss each other by 2 to 6 pixels. The figures of a stage share one row, however many there are.

A message is a sentence or two about what happened; its numbers stand under it as facts, the short
ones side by side, what needs a sentence in a row of its own. A long text falls into paragraphs of
two or three sentences (`paragraphs` in `src/ui/voice.ts`).

## What the sites the user named teach (looked at on 23 December 2026)

Ideas only: no picture, logo, code or sentence is taken over.

- **glorykickboxing.com** — a fight opens with the two surnames edge to edge in huge narrow type, the
  number and kind of fight small above them, the other names in a ribbon under them, then date, place
  and two buttons. A result shows the loser dimmed, WIN on the winner and the method in a tag.
  -> `Bill` (the stage for a fight): both names on one line, as large as the width allows.
- **ufc.com** — the bout row: weight in the middle on top, rank and name on each side, a foot strip
  with country, record and odds; the event's name, date and button stay on top while you scroll;
  "Upcoming" and "Past" as two big words that are the switch; three big numbers with a short red line.
  -> `BoutRow`, the event bar, `.words` tabs, `.figs`.
- **espn.com/mma/fightcenter** — the last card as a strip of small results on top; the tale of the
  tape opens inside the bout row, labels in the middle.
  -> `ScoreStrip` on the World pages; bout rows that open in place.
- **byoncombat.com** — the opening area has named slides with a line each, so one stage can hold
  several things; nickname in the accent colour under the name; events as three cards.
  -> the stage of Today has named faces (your fight, the week, the way to the belt).
- **beyondkick.com** — one lead story and two beside it, each with a coloured kind and its age; the
  date in a box; a month with back and forward; "Next up" as a rail; every division opens with its
  champion's name large and the list under it.
  -> News, Events, Rankings.
- **awwwards.com** and two athlete sites it lists (Justin Jefferson, Carlos Sainz) — years along a
  line with that year's numbers under them; one number as large as the screen; links as huge words.
  -> the career line on a fighter's page, the phone's menu, the end of a career.

## The story

- **Scenes** (`src/story/`): a conversation or a moment, told line by line, answered with replies
  that carry a tone. State is saved, so a reload goes on where it was.
- **People** (`#/talk`): the coach, the manager, the matchmaker, the partners, the reporters, the
  rival, home. Each has a mood, a memory and things to talk about now.
- **The press room**: reporters follow up on what was just said, the opponent cuts in and can be
  answered, the room has a mood, and the next morning's headlines come from the answers.
- **Story lines**: several chapters over weeks and months with people of their own, where the choices
  decide how it ends.
- Real people never get invented facts or stories. The people in story lines are the game's own.
