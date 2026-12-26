# The desk: the interface of 5.1

Version 5.0 opened every page on a black stage with a headline, like a sports site. Players found it
hard to look at: black, white and red against each other all day, and a menu that hid most pages. 5.1
keeps what 5.0 thought through (a page opens with its answer, one next step, people who talk) and puts
it on a manager's desk.

## What was measured in 5.0

On a 1392 by 786 laptop, on ten of twelve pages the stage took between a quarter and more than half of
the first screen (Fighter 57%, Rankings 53%, Training 46%, Contracts 46%, Home 43%). The content began
324 to 583 px down, and pages ran to 3.6 screens. Now a page's header is a panel of 90 to 190 px and
the content begins right under it.

## What was looked at

Football Manager 2024 and 2026 (reviews of 26 say where it went wrong: clicks hidden behind tiles and a
menu that is gone), F1 Manager 2024, Out of the Park Baseball, Esports Manager and other fight-manager
games. Ideas only. What they share, and what this takes from them:

- every page one click away, in a menu that is always there, with a number where something waits;
- tables and panels first, a headline only where there is one;
- one accent for what can be pressed, and colour kept for what it means;
- dark, never black: panels a step lighter than the floor they stand on.

## The rules

1. **Panels on a floor.** Everything stands in a panel (`.panel`, `.band`), 8 px corners, 12 px apart.
   Nothing else has a background.
2. **The frame**: the menu (188 px; icons only from 901 to 1140 px; a row of tabs and a bar at the bottom
   on a phone), the bar (56 px) and the tabs of a page hanging from the bar.
3. **The header is a panel** (`Band`, `Stage`): the answer in one line, a sentence, the figures and the
   next step beside them.
4. **One accent.** `--go` fills what is pressed or chosen when it is small (a segment, a chip); a big
   choice is outlined and tinted (`--go-soft`), so its text stays readable. Red is you and Continue,
   blue the other corner, gold a belt. Good and bad have inks of their own.
5. **Sizes**: figures 20 to 24 px, rows 26 to 34 px, names on a bill up to 42 px. The steps are the ones
   `npm run check:ui` allows.
6. **Every ink is at least 4.5 to 1** on every surface it stands on, in all three schemes and in the
   colour-blind palette. The check works it out from `src/ui/css/base.css`.

## The schemes

`src/ui/css/base.css`: Day is `:root`; Night is `:root[data-theme="dark"]`; Gym is Night's rules with
`data-skin="gym"` colours. `src/state/theme.ts` keeps the choice. A new scheme is a block of tokens and
a line in `SKINS`; nothing else in the game names a colour of its own.
