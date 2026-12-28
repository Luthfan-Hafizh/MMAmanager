# Version 6: the game looked at again, from the start

Asked for on 27 December 2026, in the player's own words: the interface and the colours "can be
better", then "rework the UI/UX from the start, also the talk or any other feature need to be check or
compare with other managerial game", "rework all of the feature, because now its feature feel more
weird", "there also should be setting in game title screen", and of the first drawings: "the previous
dark version is easier to watch by the eye".

So: the soft dark tones stay, everything built on them is new. Later the same day: "the dark mode before
feels good maybe it can use that colour palette" (5.1's Night came back, tone for tone), "I think you can
use Awwwards as the UI/UX reference", and then, with two pictures of the kickboxing game (Fight Manager,
`Byon-combat`), "dark theme like this good": its near black and bone with one red is Charcoal, the scheme
the game opens in now.

## What was looked at

132 pictures of 5.1, a first career played by hand, and two careers written down as a diary (every
message, question and talk in order). Then what the others do: Football Manager 24, 26 and 27, EA UFC 6,
F1 Manager 24, Crusader Kings 3, Out of the Park.

| | They | 5.1 | 6 |
|---|---|---|---|
| Finding your way | FM27: main areas and their pages, bookmarks, information first | 22 equal rows | six areas that open, a live line each, pinned pages |
| Time | UFC 6, FM, F1: a calendar | none; Continue jumps a week and nothing is felt | nine days in the bar, a calendar page, the days pass before your eyes |
| Messages | FM27: a colour for each topic, the answer in the message | one grey list, an empty panel after an answer | a colour for each topic, and what happens next |
| Talks | UFC 6: many choices, some with a real risk. FM27: reviewers say the talks repeat and react oddly | good words in a chat box: no tone, no stake, no reaction | a scene: a place, a mood, what an answer does or risks, what they remember, topics of your own |
| Delegating | FM: who does what | the same questions every fight | "the same from now on" on every question that comes back, and a page for it |
| Customising | FM27: text size, bookmarks | three schemes | schemes, text size, pins; Settings on the title screen |

## What felt odd, and why

1. A win pays "Purse: -$650": the ticket quota eats half the purse and the camp the rest.
2. An accountant asks $1,500 to save $210.
3. Six messages a fight say nothing new: the first read, "the read holds" twice, the tickets, the
   face-off's four choices, "what the fight taught".
4. Talks come back word for word: "Tell me something true", "You sound tired. Is it real tired or gym
   tired?", "Yesterday. The last round."
5. On the first day the coach says you look "the same as last month". "Your takedowns is."
6. A 1-0 fighter may call out the champion; a debutant is offered somebody who is 7-5.
7. After "Fight accepted." there is an empty panel. After Continue, an old message.
8. You can start 22 talks in all, one with the coach on most days.
9. Shooto and Pancrase hold cards anywhere in Asia.

## The look

- **Colours** (`src/ui/css/base.css`): Charcoal opens: near black and bone, with one red for you, the
  fight and where the days go next; what's pressed or chosen is bone. The values are Fight Manager's own.
  Its panels have a thin line round them (`--rim`), the cut corner included, because the floor is too dark
  for them to stand off it alone. Night is 5.1's slate blue; Deep, Volt (two of Awwwards' habits: a quiet
  base and one strong colour), Gym and Day are the others, each a block of tokens.
- **A colour for each topic**, the same everywhere (menu, calendar, messages, Today): fight red, camp
  amber, people violet, business green, press pink, body ice, the sport blue-grey.
- **The shape** is the cage: panels and buttons with one corner cut, crests with eight.
- **Type**: Archivo still. Panel names in narrow capitals, names and numbers bigger, text as before.
- Nothing bright is large except Continue.

## The frame

Your fighter on top of the menu; Today, Messages, Calendar; then Fight, Fighter, People, Business, The
sport, each with a line of how it stands and its pages under it when open (a press on a closed one opens
its first page; the pointer over it shows them all); pinned pages; Guide and Settings. The bar: the
page's name, nine days with a dot for what's on them, the bank, Continue with what it goes to.

## Flow

- Continue passes the days one by one in the bar, says what small things happened, and ends on what
  stopped it or on Today, where "Since Monday" keeps the list.
- "The same from now on" under a question that comes back; "Who handles it" in Settings lists them.
- One report a camp; another only when it changed.

## Talks

- The screen: `src/ui/scene.tsx`. The place as a line of its own and a light of its own; the person, how
  it stands and which way it just moved; what's said, large; the answers with their tone and what they do.
- What an answer does is read from the talk itself: its effects run on a copy of nothing
  (`Ctx.look`) and are listed. `risk` gives an answer two ways to go, with the odds shown.
- "Bring something up": the topics you can start, a few a visit, more for each person.
- Lines that come back have more ways to be said, and a way isn't used twice in a row.

## Order of work

1. Colours, parts, frame. 2. Title and Settings. 3. Today, Messages, Calendar. 4. Talks. 5. Fight,
fight night. 6. The other pages. 7. The odd things above. 8. Every check, old saves, sizes, schemes.

## Where it stands (27 December 2026, uncommitted on ground-up-rework)

Built, and looked at on a laptop, a small laptop and a phone: the six schemes, panels and buttons, the menu and
the bar, pins, the calendar, Today with "Since", Messages by topic, the title screen as a game's menu with
Settings in it, the talk stage, answers that show what they do, answers that can go two ways, what people want,
fifty-five subjects of your own (story/talks/more.ts), fight night on the whole window with the calls that suit
the moment lit (ui/night/good.ts), "the same from now on" and "Who answers what" (career/habits.ts, routine.ts),
the fighter's legacy with what the next win is worth, the amateur championships' likely field.

The odd things: 1 (a corner's trip instead of the flight, tickets only near home and never more than a quarter
of the purse), 2 (asked only when it keeps back twice its fee), 3 (a report only when it changed, the lessons of a
fight on the coach's message), 4 (more ways to open, and Sunday's call waits its six days), 5, 6 (a real
journeyman or a beginner first; the champion's name after three wins), 7, 8 and 9 are done.

Dropped: a text size of the game's own. The browser's zoom does it properly and the pages fold for it; Settings
says so.

Tools: `scratchpad/ui6/look.mjs <world> <sizes> <skins> <pages>` takes pictures; palette.py writes the schemes;
diary.ts writes a career down as a diary; first.ts lists whom a new fighter is offered.
