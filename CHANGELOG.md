# Changelog

## 1.10.5

- Today: the Count reminder (S702) now shows on every scheduled day after a missed one until the talent is practiced (1.10.4 only showed it after 1, 3, 5 ... misses, so two misses in a row showed nothing). It reads "Last done {date}. Today makes it {n}."

## 1.10.4

- Today: the Count reminder is now a plain reminder about the talent, on the same days a Measured talent shows S486 (today is scheduled, not practiced yet, and the scheduled day before was missed). The big card's top line reads S702 "Missed last time. Today makes it {n}." (inverted) and the row shows {n} inverted. Nothing is lost if it is skipped. The ring-based line from 1.10.3 is gone.

## 1.10.3

Fixes from testing.

- Room: buying furniture (and planting a new thing) no longer shows the word "null" under the button when there is enough Mana.
- Keepsakes: a long talent name stays inside its tile (up to two centered lines, then …); long words in buttons wrap.
- Today: a Count talent never steps back, so on the last grace day of its part's ring its big card shows S702 "Practice today to keep {dimension} at Lv {lv}" (inverted, like S486), and its row shows the part's Lv inverted.
- The Ascendant: on a draw day (once the Vault is open) a line S703 "★ Draw #{draw} today" sits under the dateline.

## 1.10.2 (stage-32.1)

Stage 32, second part: Quick counts as done on Today; wall items leave the room.

- Today (5.1, 6.9, 7.13): a talent with a Quick today counts as done on Today. It moves into the "✓ n done today" line and the big card moves on to the next one; opened, its row reads "Name · Quick", and tapping it makes it the big card so it can still be practiced properly. "All done" and the day-end card count it too. Talent-days, ring counts, the 2-day grace, missed days and tickets do not change (Quick still is not a practice). Undo of the Quick puts it back.
- Room (4.1, 4.20, 5.14): no more wall items. The Wall row is gone from Furniture, with Clock, Poster frame and their VoiceOver lines (S684, S685); equipped room has no wall. Clock and Poster frame bought in 1.10.0 are refunded at 15 Mana each, together with the Calendar / Desk lamp make-up (roomPatch1), and players already on 1.10.1 get the same refund once. S700 shows the amount the next time Room opens, adds it to a refund not yet seen, and does not show when nothing was refunded.
- A note left by a companion now sits on the wall above the desk.
- Set my start (6.17): the automatic smaller step floors to 0.01 (kept as built in 1.10.1, now in the spec).
- Titles: TI04 reads "Do every method check in 10 practices."

## 1.10.1 (stage-32)

Numbers to 2 decimals; Calendar leaves the room.

- Numbers (section 2, 5.6.2, 6.2, 6.3): talents without Whole numbers now go to 2 decimals. The Step bar moves 0.01 at a time; a gap of 0.05 is enough for 5 ranks (S294 says 0.05); today's target, the −/+ buttons, rank values and every number show up to 2 decimals without trailing zeros (12.5, not 12.50). Set my start, halving a step on a plateau and Target & step use the same 0.01 unit.
- Room (4.20, 5.14): the Wall's free item is None; Calendar is gone. Upgrading from v14 now also refunds Calendar (15) and Desk lamp (15) and leaves the wall empty.
- For players who were already on 1.10.0 (once, player.roomPatch1): Calendar and Desk lamp bought before 1.10.0 are refunded from the backup taken at that upgrade, a Calendar on the wall becomes None, and the next Room shows S700 with the amount.
- Questions answered by the researcher, kept as built: Mastered before weeks for the first talent count from the day the companion joined; keepsakes never placed wait to be placed; a new player's things are planted on the first day; where a thing left behind sits is decided at the visit.

## 1.10.0 (stage-31)

The Room grows with you. Data v15.

- Data v15 (4.21): every player gets five growing things (one per dimension), with stages worked out from the days they already practiced; no grow animation plays for those. Room items are mapped to the new table (3 layouts and 8 furniture rows); items that left are refunded (Mountain view, Workbench 25, Floor cushion 20, Paper lantern, rugs and plants 15) and S700 says so once. The shelf holds the newest 6 placed keepsakes; keepsakes not yet placed wait to be placed. The upgrade runs on its own after a backup; if it fails, the data stays at v14, S483 shows and the next open tries again.
- Room page (5.11): the picture, a visitor line and a thing left behind when a companion dropped by, Growing (one row per dimension, stage dots and n/8), Showcase (free, 6 on the shelf, swap when full) and Furniture (Layout, Window, Wall, Desk, Lamp, Chair, Rug, Seat, and Bed in the Bed by the window layout).
- Growing (7.12): each thing grows with the days you practice its dimension (stages at 1, 7, 21, 40, 66, 100, 150, 220 days) and never shrinks. A dimension's page lists what you grow, a stage sheet, planting a new one for 30 Mana once the one in the room reaches stage 5, and switching what is in the room once it is fully grown (with Undo).
- Visits (7.12): on a day you practice, a companion may drop by (half the time, never two days in a row) and may leave a thing that stays three days. Off when companions are off.
- The picture follows the season, rain, day and night (the lamp lights up), holidays and your anniversary; the wall shows this week's practice, the clock or your latest best.
- Me: the Room card shows the room and the line that matters most (a visit, a thing left behind, a new stage, ready to plant, a keepsake to place).
- Keepsakes from a new rank go on the shelf when there is room.
- Guide: G42 (Tap your room); G09 and G22 rewritten; G11 now says companions start a new talent after mastering one.

## 1.9.0 (stage-30)

Companions master a talent and take up the next one. Data v14.

- Data v14 (4.10, 4.19): each companion gets talentIndex 0, no past talents, and capSince (the date he reached his highest rank, or the day he joined when there is no record of it; none when he is not at it). Rank-up records get talentIndex 0. The upgrade runs on its own after a backup; if it fails, the data stays at v13, S483 shows and the next open tries again.
- Simulation (7.9 items 5-6): the day a companion reaches his highest rank is kept (one who starts at it: the day he joins). After 56 days there, with no event going on and before his 3rd talent, the feed has E18 that day ("... mastered Calligraphy. Next up: Ink painting, starting at Rank E."); from the next day he is on the next talent at Rank E, and rankAtJoin is E, so B / A / S can be announced again (7.10.3). His part, attendance, time, growth, cap, tone and story stay the same.
- Each companion has a 2nd and 3rd talent (copy sheet part 8, "the next talent" table).
- Feed (7.11): E18 is picked first, with events and jackpots, when a day has more than 5. Each feed sentence names the talent it was about, so yesterday's lines keep the old name after a switch.
- Companions list, profile and the finish screen's together line show the talent he is on now.
- Profile (5.9): Mastered before (L298) under the rank timeline: one row for each mastered talent, newest first, with "Rank B · 52 weeks" (S667). Not tappable.

## 1.8.1 (stage-29, with the answers of 2026-12-06)

Stage 28 and 29 finished with the updated spec and copy sheet. No data change (still v13).

- Guide G30: titles show in Me.
- Count goal (5.6.3): 60 by default (a goal typed on page 1 is used, whole, 12 at least); S660 under the number; the talent page's Goal sheet has the number, S660 and the six ranks.
- Ask AI (5.6.1): the prompt asks Grows by (S230, ten lines at most). Grows by in the answer sets the kind; without it Social and Spiritual are Count; a kind picked on page 3 wins. A Count answer with a Goal saves the talent right away (S661 on the result card); Now, Unit, Step and Whole numbers are not used for Count.
- Talent page Settings (5.8 item 9): Goal across the row for Count ("60 times", ›); Part, Role and Grows by in three equal cells for both kinds.
- Grows by panel (5.8.6), before the first practice: Measured -> Count asks the goal (60 by default) and Save switches; Count -> Measured opens page 5 full screen (back returns to the panel), and the first practice is Find your start. Cancel changes nothing. Once practiced: gray, S657.
- Count wording: rank-up feed and share sentence S659; Stage lines S662-S664 without a Next row; Make dormant says S665; K17's two rows are labeled (L297); Compared with past you compares times with Count talents only (K14b, S666).

## 1.8.0 (stage-29)

Count talents. Data v13.

- Data v13 (4.3, 4.18): each talent gets kind (every existing talent stays Measured, Social and Spiritual too) and count. The upgrade runs on its own after a backup; if it fails, the data stays at v12, S483 shows and the next open tries again.
- New talent (5.6): 7 pages. New page 3, "How does it grow?" (S642-S647, L292): Measured or Count; Social and Spiritual start on Count. For Count, page 5 is the goal in times (5.6.3: S648-S650, L293, L294): - and + (hold to keep going, or tap the number to type), 30 by default, 12 at least, and the six ranks live. Page 7's preview shows the Count card. Ask AI is unchanged for now (open question).
- Rules (6.26, 7.1): Done = one time, at most 2 a day for each talent (the second 3 hours later); a third is logged and S658 says so. Ranks come at 1/12, 3/12, 6/12, 9/12 and all of the goal; after S, a star every goal / 4 times. A new rank gives what a passed challenge gives (Mana 15, keepsake, C2, a slot at C, the vault at D, Keep going / Master it at S). No target changes, Easy effect, Find your start, step back, challenge or plateau; a Quick keeps the ring but adds no time. Undo takes the time and the rank back.
- Today (5.1.1 item 11): the times so far big with "/ {goal} times" (S651), a bar with one segment per time to the next rank, and S652.
- After practice (5.3.1): "{talent} · time {n}" (S653) and one Done; page 2 asks how hard it was to start (S654, S655).
- Finish (5.3.2): Counted (L295), the times, Then·Now of the count with the ranks, the feel tile (S656), S652 as the preview; a new rank opens the rank-up screen after Done, then Saved · Undo.
- Talent page (5.8): the count card, Stage without Plateau, the journey of the count, Records without Challenges, and Settings with Goal (a sheet like 5.6.3; ranks reached stay) and Grows by (gray once practiced, S657; L296).
- Coach (6.26): Count talents get K04, K07 (the next rank by the times) and the new K17 (Easy more often on the last 10 starts); not K01-K03, K05, K06, K09, K10. The paper skips N02 and N04 for them.
- Guide: G41 Measured and Count. Feed: S659 for a Count rank (new copy, open question).

## 1.7.4 (stage-28)

The title moves from Today to Me. No data change.

- Today (5.1): the header shows only the date and the five rings; no title. The theme previews in Appearance have no title either.
- Me (5.5): the title in use sits under the big title Me, in New York, underlined, cut with ... when long; none when no title is in use. Tapping it opens the title sheet (5.1.7) with All titles.
- Titles (5.21): S427 now reads "tap one you earned to show it in Me".

## 1.7.3 (stage-27)

Answers to the open questions. No data change.

- New / Edit dare (5.26.1): tapping the gray Save dare shows S641 ("Fill in both When and I will to save.") right above the button for 2 s; nothing is saved.
- Finding evidence cards (5.20.2): each of the two bars has its label on the left: K02 L288 (also in Ask your data Q08), K03 L289, K10 L290, K15 L291.

## 1.7.2 (stage-26)

Fixes from trying 1.7.1. No data change.

- After-practice sheet in two pages (5.3.1). Page 1: the checks (all on), a "Feel, note, needs work" row (L285) with what was filled in on its right (feel, note, +n), Passed and Not yet. Page 2, Details (L286): Easy / Right / Hard, What clicked, and a Needs work field with Add (saved at once; the field clears and S640 shows), then Done back to page 1. The practice is saved only on Passed or Not yet; Not yet does not keep the feel. Switch rows are at least 52 pt, other rows 48 pt, and no button covers a row.
- Launch screen (2): the app icon only, no name.
- Today: the pull-down that opened Tomorrow is removed, and so is G35 in the Guide.
- Take a break (5.1.4): when it cannot start, the gray row shows "Next: {date}" (S639) on its right.
- Settings (5.10): About your data opens its own page with S54.
- No animation on page changes (3.3): a new page, back, a tab switch or a full screen just appears. Edge swipe back no longer moves the page; letting go past a third of the width goes back. Sheets and animations inside a screen are unchanged.

## 1.7.1 (stage-25)

Fixes from trying 1.7.0. No data change.

- New / Edit dare (5.26.1): empty fields show a gray example (L284) that is never saved; the page scrolls and the field in use moves into view; Save dare follows the fields instead of being fixed at the bottom; Delete dare is a row in a This dare group (L280).
- The dare go screen is now a bottom sheet over Today (5.26.2): DARE and the part, Edit, the When line, I will in large type, the why with a thin line on its left, the last 5 records, S632, I did it, Not this time and Close (nothing logged).
- Talent page (5.8): Practice now sits at the bottom of the target card; nothing is fixed at the bottom of the page. A Solid check has "· retire it ›" (S638), which opens the K12 finding.
- Launch screen (2, 3.3): the icon fades in and grows from 0.96 to 1; it stays at least 0.9 s and at most 2 s, then fades out (300 ms).
- Copy: L280, L284 follow the copy sheet; S638-S640 and L285-L287 added. The old codes listed in spec 8 (S87, S88, S412-S414, S424, S432, S437, S445-S452, S454, S458, S492-S495, L141, L200-L202) are removed with the code that used them (the old Check-up tips); K02's two bars no longer have labels.

## 1.7.0 (stage-24)

Dares, taking back a rest day, and the changes from the answered questions. Data v12.

- Data v12 (4.16, 4.17): the player gets dares and dareLog. The upgrade runs on its own after a backup; if it fails, the data stays at v11, S483 shows and the next open tries again.
- Dares (5.26, 7.19): a Dares group at the top of More (L277, "· n of 2", S628, S629, + Add dare). New / Edit dare page with example situations (L279, L280, L284, S630, S631) and Delete dare (S637). A full-screen go screen (L281, S632, S633) and a faced screen with a stamp, the times faced (S634), +20 Mana on the first I did it of a dare each week, {a} of {b} (L283) and the why (S635). Saved · Undo takes the record and its Mana back; Not this time shows S636 with Undo. Dares count for nothing else.
- Coach: K15 (a why helps) and K16 (the hard one, with Edit dare) on the Coach report, never in the paper.
- Rest day (6.23): Saved · Undo right after Rest today; Cancel rest day in More on a rest day (S627); the week's rest day comes back each time.
- Today: a talent picked from outside today's plan stands first under Picked now (L272).
- Coach report: Still learning also asks S623-S626 (K03, K05 / K06, K07, K10). K12 is no longer an experiment: Retire this check (L276) moves the check to Retired checks, opens the talent's checks and shows its Result line with Undo. The turning-point warning is tagged HEADS-UP. K01 shows its Also line when sleep and weekday / weekend look the same.
- Talent page: Stage's Next uses L275 (Try a smaller step, Take the Rank {rank} challenge, Make {check} your focus).
- Copy: the words added for earlier stages now use the copy sheet's codes (L273, L274, L271, L70). Copy data for review gains a Dares section. S307 now gives the date a story chapter opens; S440 and G11 follow the new copy.
- Guide: G39 Growth map and questions (after the first practice; missed in 1.6.0) and G40 Dares.

## 1.6.0 (stage-23)

Growth map, Ask your data, the coach animations and two new Copy data sections. No data schema change.

- Coach report: Growth map › and Ask your data › at the top (L244).
- Growth map (5.24): 8 weeks on one date axis, with ‹ › or a swipe for the 8 weeks before / after (not before the week of the first open). Tracks: each Active talent (5 at most, S619 shows the rest), Sleep, Wanted to and Events (L261, L262). Weeks where a finding or the turning point happened together are marked (3 at most, S599); a number opens what happened (S600, the K's Map line or S601) with a link to the finding. VoiceOver reads each track (S620).
- Ask your data (5.25): Q01-Q08 in Practice, Balance and Change (L264). A question with too little data is gray with S603. An answer page has the conclusion, the evidence and its dates, one or two more lines, and Try for 14 days with Try it / Not for me when there is a suggestion. Answers are worked out when opened and never saved.
- Animations (3.3): habit numbers count up; experiment dots fill one after another; on an experiment result the new value slides in and the line draws; the day-end card opens out; the stage bar and the check squares fill; Growth map tracks draw from left to right. Reduced turns them off.
- Copy data for review (10): Experiments (talent, what changed, dates, measure before -> after, result, Keep / Go back) and Findings (code, talent, strength, both sides, count), before Old data.

## 1.5.0 (stage-22)

The moment engine, learning stages, the turning-point warning and comparing with past you. No data schema change (the v11 fields are used: insightLog, stageLog, coachDayCard, settings.dayEndCard).

- Moment engine (spec 7.13): one score for everything the coach could say (warning, experiment result, a finding that just turned CLEAR, a stage change, findings, experiment progress, forecast, past you) plus what fits the moment and what is new; nothing again within 14 days or twice a day; quiet on a break and in the first 7 days. What was given is kept in insightLog.
- Finish screen (5.3.2 item 5): the coach card, when none of the cards above it is there and this practice added evidence: S590 and the experiment's Finish line with 14 dots, or CLEAR / HINT and the finding's Finish line. Tap opens the finding or experiment.
- Today (5.1): the day-end card above Tonight once everything is done (L265, S604 / S605), the same all day; Settings → Practice → Day-end card (L269, S609).
- The Ascendant (5.22): ANALYSIS (N48-N53) and HEADS-UP (N54) stories from the engine; HEADS-UP leads after QUEST, then an ended experiment or a finding that just turned CLEAR.
- Learning stages (7.16): Start, Climb, Plateau, Recover, worked out at each open and kept in the stage log. Talent page: the Stage card (S591-S596), the check file (last 10 times, squares, Most improved / Steady / Weakest / Solid; S612 opens the finding). K09 (plateau: focus on the weakest check, half step, target held) and K12 (a solid check goes to Retired checks, shown on Records) are findings with experiments.
- Turning-point warning (7.17, K11): the last 2 weeks against the 4 before; first in Findings and on the paper; the likely reason when one is found.
- Compared with past you (7.18, K13 / K14): on the talent page (L258, S598) and on the paper (N53).
- Week start page 2 now picks through the engine's Sunday.

## 1.4.0 (stage-21)

Coach report, findings and experiments. Data v11 (backup first; on failure the data stays at v10 and S483 shows).

- Data v11 (spec 4.14, 4.15): player.experiments, insightLog, dismissed, stageLog, coachDayCard; settings.dayEndCard (on). Every practice record gets anchorId and dayType (old records: the day of the week of their date, the talent's anchor of now). The week's one thing is gone (not turned into an experiment); Wanted to stays. v10 -> v11 runs as its own upgrade step.
- Findings (spec 7.14): worked out at the first open of a day from the last 8 weeks (4 for K07, K08), kept in memory only. K01 checks x result, K02 sleep x next day, K03 gaps, K04 weekdays x weekends, K05 / K06 too easy / too hard, K07 forecast, K08 load x Wanted to, K10 rest. CLEAR / HINT by the gap and the amount of data; the lines only say things happen together.
- Coach report (spec 5.20): in Me (S610 / S611 on its row), replacing Check-up. Running experiments with 14 dots and the progress so far; Findings · biggest first (6 at most, then S613); Habits last week (Wanted to opens 8 weeks, S567); Still learning; Past experiments; Past months. With no finding yet: the closest analysis as a ring, S572-S574 and Back to Today.
- Finding page (5.20.2): the evidence chart, Detail, What it means, Try for 14 days, Try it / Not for me (no suggestion for 8 weeks, S576).
- Experiments (spec 7.15, 5.20.3, 5.20.4): the start sheet shows each change, the held target and the result date, with a preview of S581; Undo for 3 seconds. One per talent and three at once (S616, S622). 14 days from today (tomorrow after a practice today), break days added. K01 holds today's target: passes still count, the step up waits. When the time is up the result shows once before Today (It helped / No clear change, S621 under 4 practices); End experiment in More or on its page shows it at once (Ended early). Keep it, or Go back to the old setting. A talent made Dormant, Mastered or deleted ends its experiment without a result.
- Today (6.22): S581 on top of the big card; ◆ before the name on the timeline and on Tomorrow while an experiment runs.
- Week start (5.19): page 2 offers one change for this week (the biggest first, two more, No change this week; S586-S588, S572); page 1 lists an experiment that ended last week (S589 with its result).
- Guide: G28 Coach report and G38 Experiments, after the first practice.

## 1.3.0 (stage-20)

Companions in five parts, Take a break, and new stories in The Ascendant. Data v10 (backup first; on failure the data stays at v9 and S483 shows).

- Data v10 (spec 4.13): player.breaks, companionOrder, joinEvents, allJoinedAt, sleepTogetherWeek; each companion gets metAt, rankAtJoin, togetherCount and the feed thresholds already shown. Companions who joined stay; their part and talent come from the new data. companionOrder puts the joined ones first (by joinedAt), then the rest in the old seeded order; joinEvents counts the part + Lv pairs already reached. v9 -> v10 runs as its own upgrade step.
- Companions (spec 7.9, 7.9.1, copy sheet part 8): six in each of the five parts, with new talents and personalities. The first three are chosen for each person (one of each tone, one who skips at times, one who can grow, one of your first talent's part) and join after first use. Each first Lv of any ring adds a batch of 1-3 (55 / 35 / 10 %), one of that part first; everyone has joined by event 18. Undo takes a batch back. Sleep companions "practice" by being in bed on time (E17) and have no E07-E09.
- New companions (spec 5.3.2, 5.4, 5.9, 5.23, 7.11): the finish card shows S135 with their parts sliding in, then one of them says hello (S535 + C5). Feed: S526 for each new one, S540 the next day, S527 before a new one's first practice, S544 at 30 / 100 / 300 days together, S545 when one you met reaches B, A or S. Companions is grouped by part, new rows slide in, L241 on the day they joined, S539 once all 30 are here. The profile shows S529 / S530, how you met (S531 / S532) and S533 as the last Recent row. Everyone's here (5.23): once in a lifetime after the last batch. The first meeting turns its three cards over one by one and adds S534.
- Together (spec 7.10.2, 7.10.3): a formal practice counts a day together with each companion of that part who practiced that day; an on-time night counts with the sleep companions. Once a week the morning answer may show S543 about a sleep companion.
- Take a break (spec 6.25, 5.1.12): More → Take a break (S551), once a month and 7 days after the last one; gray with S552 when it cannot start. The sheet shows the 7 days, the end date and what holds (S553-S560); after a practice today it starts tomorrow (S566). During a break Today shows only the break card (Day d of 7) and End break; rings get a thin outer line and S549; break days do not count for the rings, the nights, the grace, steps back or dormant days; no practice (S568), no Rest today, no QUEST stories. Ending shows S565. A break ends by itself after its last day.
- Dormant (spec 6.18): each Dormant row says how long it keeps its target (S546 / S547); on day 6 the list opens with that line inverted, Today shows S548 + Awaken › once, and the paper may carry N47.
- Rest today (spec 6.23): Practice anyway gives this week's use back.
- Rings (spec 6.21): on the day a ring's Lv drops, S550 says how many more bring it back.
- The Ascendant (spec 5.22): N44-N47; N46 leads only for a batch of 3, the first batch after the first meeting, or the day all 30 are here (S536), with the new parts' icons under the title. A season drawing left of the name; NO. 100, 365 and 1000 carry L235. QUEST rewards say +1-3 companions.
- Vault (spec 5.4): S542, the players of this draw, counting up from the number seen last.
- Week start (spec 5.19): S541 with the new companions' parts.
- Coach report (spec 5.20): Wanted to opens the last 8 weeks (S567), dots appearing one by one. For now on the Check-up page.
- Appearance (spec 5.13): Surprise me (L239), free; each Passed picks one of your owned finish effects by seed.
- Room (spec 5.14): at night the lamp is lit.
- Adding a talent (spec 5.6): page 6 shows the big card as it will look on Today (L242).
- Guide (spec 5.12): G37 Take a break; each gesture plays a small demo when opened (tap to play again; Reduced shows the last frame).

## 1.2.0 (stage-19)

Motion, gestures, first-time hints and a clearer Me. No data schema change (new optional fields, filled in when read: settings.animations, player.animSeen).

- Animations setting (spec 3.3, 5.10): Settings → Display → Animations, Full | Reduced (S514). The first open follows the iPhone's Reduce Motion; after that only the app's setting counts. Reduced turns every move, scale, slide, line drawing and count into a short fade; stay times do not change. Animations that start by themselves wait 0.4 s.
- Motion (spec 3.3): back on Today after a practice the done count rolls up, the next item opens into the big card and the part's ring lights up, then the timeline scrolls; Undo plays it backwards. A tapped row opens into the big card. Filtering by a part draws a short dash under the ring and fades the other four to 35%. Rings shrink a little when pressed; the tapped tab's label grows once. S486 slides down once a day; on a step-back day the target rolls down one place; the day after a rest day the kept rings get a thin traced line; a ring whose Lv dropped fades that piece once. Talents fills new challenge dots, Titles turns over new titles, Feed slides in new items, the Vault pool and the Me Mana count up from what was seen last, the sleep page fills new nights, the Mastered page's line grows after a Check-in. The talent page draws its journey line; The Ascendant slides up and its forecast counts up; the Rank letter stamps down after a passed challenge; the moon sinks on On time and rises when all is done; Rest today fades the rest of the day; deleted rows fold away and Fixed slides right; Appearance counts the Mana down and draws ✓ before Owned; a placed keepsake falls onto the shelf. What was seen is kept in player.animSeen.
- Gestures (spec 3.1, 5.12): swipe right from the left edge goes back on pushed pages (the page follows the finger); pull down at the top of Today opens Tomorrow; tap the date for This week (5.1.10: Today's paper row, 7 days, S520; a day opens History on that day); press and hold an anchor's name for its sheet (5.1.11: Rename and the order of today's day type, S525). Guide has a Gestures group (G31-G36).
- First-time hints (spec 3.1): S515 under the Today header, S516 under the Talents title, S517 above the first rows that swipe (History, Needs work), S185 by an open challenge. One per screen per opening, smaller number first; each once in a lifetime.
- More (spec 5.1.4): two groups, This talent · {name} and Something else; Rest today is gray when it cannot be used and a tap says why (0 left this week or S518).
- Filter (spec 5.1.3): Today and Not today groups (L267); Not today lists the part's Active talents not planned today with the reason (L268) and S608; VoiceOver reads S607 on the chosen ring. Works on rest days too.
- Me (spec 5.5): Mana on the right of the title (S513); Progress (Coach report, History, Titles), Style (Room card, Appearance), App (Guide, Settings). Coach report shows after the first practice; until stage 21 it opens the Check-up page, which now also lists Past months.
- Talents (spec 5.2): talents that ease tomorrow come first in their part, with S486 in an inverted box on line 2. With no talent at all: S165 and Add your first talent.
- Talent page (spec 5.8): a fixed Practice now button (L230) for Active talents: it becomes the big card on Today. A talent picked from outside today's plan now shows as the big card at the top of the timeline.
- History (spec 5.15): filter capsules (All, the five parts, every talent); an empty month shows S521 and Go to Today.
- Companion page (spec 5.9): the Rank timeline E D C B A S, with the line drawn to his rank now (thicker since you met).
- Empty states (spec 3.1): Feed (S522, See companions), Titles Earned (S523, See all).
- Common rules (spec 3.1): group names stick to the top while scrolling; back returns to the same scroll position; every sheet ends with Cancel (or Close when it only shows things); gray things explain themselves in a 2-second note.
- Input (spec 2): number fields bring up the number keyboard (no decimal point with Whole numbers); return goes to the next field, and on the last one presses the page's main button.
- Launch screen (spec 2): the icon and the name on the theme's background until the first screen is ready (at most 1 s), then a 200 ms fade.
- Settings → Data: Share data for review (L232) shares the review text as a .txt file through the share sheet (copies it when sharing is not possible).
- Copy: S513-S518, S520-S523, S525, S545, S606-S608; L228-L233, L243, L266-L268; G31-G36; L82, L93 and L142 updated to the copy sheet.

## 1.1.1 (stage-18, spec of 2026-12-05)

Stage 18 brought up to the updated spec. No data schema change (new optional field: player.paperToday).

- Orbit (spec 3.2): the circles have no gap; the five part icons stand in one column on the left of the circles, outer ring first, each with its Lv on its left. On the last grace day that line is inverted.
- Easing (spec 6.16): S340 ("Eased one step · each pass brings it back") shows only on the day of the step back; S507 takes over from the next day. The big card's top line order is S486 > S340 > S507.
- The Ascendant (spec 5.22): the paper of the day is kept as it was printed (player.paperToday: issue, stories with their words, ring forecast), ready to open again from This week; the next day's paper replaces it.
- Finish screen: the Mana tile reads `+10 · 235` (S499, the total in gray).
- Vault: each past draw reads `Draw #12 · Dec 3: 2 · 7 · 11 | 9 tickets | Pool 40` (S71).
- Copy: S71, S340, S499 and L224 updated to the copy sheet.

## 1.1.0 (stage-18)

The daily paper, easing by scheduled days, and a clearer big card. No data schema change (new optional fields: talent.awayFrom, talent.awayEases, talent.missedScheduled, player.paperShown, player.paperLog).

- Big card (spec 5.1.1): the name line opens the talent page; the Rank letter sits on the right; each method check has its own line under the focus. Every theme draws the Rank and the checks its own way (dashes, boxes, diamonds, circles, a receipt leader ...). Number themes show `→{lv}` when today can raise a ring.
- Done line (spec 5.1): tapping a done talent makes it the big card again.
- Talent page Settings (spec 5.8 item 7): Mon–Fri and Sat–Sun on the first row; Target & step across the second row as Start → Goal | Each step; Part and Role on the third. "Dimension" is now "Part".
- Physical challenges (spec 7.3): any time of the day, after a warm-up or a practice; the hint uses S501 and the rules use S502.
- Easing (spec 6.16): two missed scheduled days in a row take today's target one step back at the start of the next scheduled day (rest days, Off days and days before the talent came back do not count). S486 shows the day before. After a step back, every Passed walks one step up (Easy two) until the old target; the big card shows S507 and the finish screen shows S508 when it is back.
- Quick (spec 6.5, 6.21): Quick only covers its own day; it no longer starts two days of grace. The rings show today's preview: a gray part for what today can still add, and a thin part for what drops tomorrow on the last grace day.
- Rest today (spec 6.23): a confirm sheet first (S503, S504).
- Ask AI (spec 5.6.1): the prompt includes "I'm becoming ..." when it is filled in, and asks for Unit and Becoming only when they are blank; the unit keeps its first word; each check starts with a capital letter; a Becoming answer fills a blank I'm becoming.
- The Ascendant (spec 5.22): a daily paper, once a day after the morning question and the jackpot screen, before Today. Not on the first day, on Sundays or on the 1st of a month. A headline, two columns, the ring forecast (S509-S512) and up to two briefs, picked from N01-N43 with the date as the seed; the same story is not told twice. Read › opens the story's page; Start today closes it.
- Copy: S144 and S146 name the value; new S501-S512; L223-L227; the singular rule looks up to three words ahead (`1 more counted practice`).

## 1.0.1

Answers from the researcher on the stage 17 questions.

- Themes that draw the five parts one per line (Terminal, Label, System, Receipt, Ticket, Classic) and Orbit: the whole block is one tap area. It opens a panel with the five parts (icon, name, Lv), each row at least 44 pt; a row filters Today, Sleep opens Sleep. Other themes still tap a ring.
- System and Classic: the status window has its title (L221 Status; all caps in System).
- Terminal: the name line is `guitar --part=mental` (the part as text, no icon).
- Vault: two or more jackpot tickets show S500 (Jackpot ×2).
- Copy: S467 no longer names a number; Swiss column names are Talent, Target and Focus; the theme preview has no method checks.

## 1.0.0 (stage-17)

Everything is in. No data schema change.

- World Feed (spec 5.4, 7.11): each day shows up to 5 companion items (events and companion jackpots first, then rank-ups, then returns, then practices drawn by seed). Your milestones are not counted and are all shown, in bold with a white dot. Companion items start with the companion's part icon; the companion's name is underlined and opens their page. Every item has its time.
- Companions (spec 5.4, 5.9, 7.9.1): each companion has a part of life (from the copy sheet). The list shows its icon; the profile shows the icon with "Guitar · Rank D · together 6 weeks". New installs start with 3 companions; 3 more join each time a ring first reaches a new Lv, up to 30. Companions who already joined stay.
- "{name} also practiced {talent} today" (spec 7.10.1): on Passed and Not yet, when a joined companion of the same part practiced today before now. It comes before "Vote n for ...".
- Congratulations (spec 7.10): when no joined companion practiced today, any joined companion can congratulate.
- Jackpot (spec 7.8): a draw where your ticket won the jackpot is revealed at the next open. The jackpot screen shows once, after the morning question and before Today: the draw, a burst, Jackpot, the 3 numbers, the total, a bar with "50 now" and "then +10 on each practice day", and 2 companions. It closes only with Wow, thanks. 50 is paid now (all of it when less), then 10 on each practice day.
- Vault page (spec 5.4): the pool large with Mana, the next draw as "Mon 00:00", your tickets as 3 number circles (Lucky marked), the last draw as 3 filled balls with No jackpot or Jackpot, the last 10 draws, and Rules.
- Finish screen tiles use the copy entries S497-S499.
- Themes (spec 3.2, 5.13): all 20 themes are drawn for the new Today, each with its own big card and its own way to draw the five parts (bars, tapes, a status window, receipt lines, punched holes, hexagons, flip tiles, stamps, calendar pages, one set of circles for Orbit ...). Metro, Chapter, Orbit and Gauge are new. Appearance offers all 20; the tile in use has a frame.
- First use (spec 5.17): the welcome page shows an empty ring for each part and page dots; the bedtime page has the dots too; "You're not practicing alone." shows the first 3 companions as cards (part icon, hello, talent and rank) and closes with Go to Today.
- The weekly practice bars on the talent and Mastered pages have S374 as their title above.

## 0.14.0 (stage-16)

Weekly and monthly reviews. No data schema change (new optional fields: player.titleStats, record.checks, talent.dormantTarget; monthly reviews are kept in the meta store as `review:{kind}:{period}`).

- Week start (spec 5.19): on the first open of each Sunday, after the morning sleep question, a full-screen look at last week (five rings with last week's numbers, up to 3 things that happened, a companion's line) and This week (an optional "felt like" score from 1 to 5 and an optional one thing). It closes only with Start the week. Not before the first week is over.
- New month, new quarter and new year screens on the 1st (only the biggest kind of the day; on a Sunday the week's second page follows). Each is saved as a monthly review when shown and opens unchanged from Me → Monthly reviews.
- This week's one thing (spec 6.22): ◆ on its Today row and in Tomorrow, the "One thing this week" line with 7 dots on its big card, and a line under the done line when it is the only thing left. It is cleared when the talent goes Dormant, is Mastered or deleted.
- Titles (spec 7.12, 5.21): 35 titles, earned the moment their condition is met (feed: "Title earned"). A title earned by a practice is taken back by Undo. Titles page with All / Earned / Not yet, progress bars and earned dates; tap an earned title to show it under the date on Today; tap it there for its sheet.
- Check-up (spec 5.20): last full week's four habit boxes, tips worth a look that open the place to change it, Pass rate by talent and Sleep and practice.
- Me (spec 5.5): the five rings with names at the top; Mana, Room and Appearance appear after the first Mana, Check-up after the first week start, Titles after the first title, Monthly reviews after the first saved review. They stay once shown.
- Guide: Check-up and Monthly review unlock with the same steps.
- History's calendar starts on Sunday.
- Changing a check during a plateau is remembered (Fresh Eyes); the target a talent had when it went Dormant is kept (Welcome Home).
- New copy entry S496 (Monthly reviews page note).

## 0.13.0 (stage-15)

See each talent's journey. No data schema change (new optional fields only: masterAsked, masteredAt, lastCheckIn, broughtBackAt; a new record kind `checkIn`).

Changes to what was built in 0.10-0.12:
- Rings (spec 6.1, 6.21): a ring now counts practices, not talent-days. Each practice, challenge or first practice of a talent counts, up to 2 a day for each talent, and the second only 3 hours or more after the one counted before it. Quick and Check-in do not count. The Lv thresholds stay the same. The lit part of the next segment is (count − least count of this Lv) / (least count of next Lv − least count of this Lv); nothing at Lv 0.
- Easing warning (spec 6.16): the day before a talent eases (6 days since its last record), its big card starts with an inverted "Practice today to keep {value}", and today's target is inverted on its Today row and its Talents row.
- The big card shows "Becoming {identity}" under the name when the talent has one.
- Delete talent (spec 5.8): a sheet "Delete {talent}?" with what will be deleted (and how many practices), Delete, Dormant instead, and Cancel. The Talents long-press menu uses the same sheet. There is no Undo after Delete.
- Finish screen (spec 5.3.2), redesigned: a title, the part icon and the talent name, one big number (Passed: "96 →" then the new target; Not yet: today's target; Start set: the start; Quick: the part's big ring with "Safe until"), the Then·Now line on Passed, up to 3 tiles (the part's ring and Lv when its count grew, New best, Mana as +m), at most one card (first Lv with the companions' congratulations, new slots, new companions, vault unlocked, the vault result with the number balls), the "Vote n for ..." line, and the preview "Next time: ..." with ● ○ → next value and the challenge line.
- The finish screen now stays until Done. Auto-close is off by default; on the first open of 0.13.0 it is turned off once for everyone (it was on for everyone before). With Auto-close on there is no Done button and it closes about 2 s after its animation.
- Animations that play when a screen opens start 1 s later (spec 3.3): the finish screen (it first shows the old target and the old ring), the rank-up letter, "Saved · Undo" after a finish, Today's scroll to the next talent, and a hint box the first time it shows.
- Sleep: the note "Sleep reached Lv n" stays about 3 s.
- App icon: rendered again from the new design at 180, 192 and 512 px.
- Vault Rules is a short list of 4 rules (the draw check and its button are gone). The past draws list shows the 3 numbers and "Pool n".
- Ring names for VoiceOver: "Mental, Lv 4 of 5".
- Copy updated to the copy table (new, changed and removed entries).

Stage 15:
- Talent page (spec 5.8): back "‹ Talents"; the name and "part · Rank"; a target card (the start with a small rising line, today's target big, ● ○ → next value, the focus with ✎); the challenge hint; "Ranks": the journey chart (today's target over time since the talent was added, a dotted line for each rank with its letter, reached ones in the main color), the rank values, and small bars of practices per week; "Records": one card with Needs work, Challenges, Fixed and Log counts; Checks; Settings as a grid of cells (Target & step, Mon–Fri, Sat–Sun, Dimension, Role); Talent (Rename, I'm becoming, 2-minute version, Awaken, Delete talent).
- Records page (spec 5.8.1): Needs work (Fixed, swipe or long-press to rename or delete, + Add), Challenges, Fixed (long-press to delete), Practice log (the last 3 with value, result, Easy / Hard and What clicked; "All n entries" opens the full list), Old recordings.
- Target & step (spec 5.8.2, 6.3): ranks already reached keep their numbers. The ranks still to go are spread again between the highest reached rank and the goal in the same shares, on whole steps, at least 2 steps apart. The step slider stops at the largest step that leaves that room, with "Bigger steps would leave too little room before Rank S." A goal at or before the highest reached rank cannot be saved.
- Rank-up screen (spec 5.7): the challenge line, the new letter large, "Rank X", the keepsake and Mana, more ranks, new slots; then "New rank, new focus?" with the focus in quotes and the oldest Needs work, the companions' congratulations, Keep focus / New focus (edit the focus in place) and Share card. A star shows "Rank S ★n" with Done and Share card. Passing S asks once: "Rank S. Keep going for stars, or master it?" with Keep going ★ and Master it.
- Master it (spec 5.8.3): a sheet with the focus, the Then·Now line (start date and value → today and the goal, n days), what it does, Master it and Cancel. Also from Role at Rank S ("Active · can master"). A Mastered talent leaves Today, uses no slot and does not count for its part's ring.
- Mastered page (spec 5.8.4): the journey chart with the point where each rank was reached, Then·Now, the weekly bars and "↺ Bring back" (Active when the part has a free slot, else Dormant with a note; today's target = the goal). The Talents tab's Mastered group opens it.
- Check-in (spec 6.24): 28 days after mastering (or the last Check-in), the talent comes to Anytime today as a Check-in card ("★ Mastered · check-in every 4 weeks", the goal big). I practiced → Passed / Not yet saves a Check-in record (gives the day's vault ticket; does not change the target or the rings). Skip this time waits another 28 days.
- Part page (spec 5.18): the big ring, the part's meaning, the ring count of each of the last 14 days as stacked squares, its Active talents ("Talents · n open", rank, name, target), "+ Add a {part} talent" (Add talent opens with that part picked), and its Mastered talents. Opened from the part's name on the Talents tab and from "{part} history ›" at the bottom of Today's part view.

## 0.12.0 (stage-14)

Sleep is the fifth part of you. Data schema 9: a new `nights` store for the sleep records (spec 4.6); nothing else in the data changes. The update makes a backup copy first, as before.

- Morning question (spec 6.20, 5.1):
  - From 04:00, until last night has a record, "Last night" sits at the top of the timeline. It shows "In bed last night?", the moon, and "{target−30} · {target} · {target+30}" with the middle large.
  - The bottom buttons become "✓ On time" and "Other time". No talent is a big card until it is answered, but every talent row is still there.
  - Tapping a talent row still lets you practice it: that talent becomes the big card with the normal buttons, and the question keeps its own two buttons.
  - ✓ On time saves the target as the bedtime. Other time opens a wheel with hours and minutes in 15-minute steps, starting at the target; it shows "+45 min" (minutes off the target) and has Save / Cancel. Within 30 minutes counts as on time.
- Done line: "✓ Slept on time" when only sleep is answered. A late night shows "✓ In bed · 00:30". With talents done it stays "✓ n done today", and the open list starts with the sleep line.
- Tonight: a last stop "Tonight" with "Bedtime 23:30" and the moon. Within 60 minutes it adds "in 45 min" in bold; a new minute swaps only those words. When every talent today is done, it becomes the big card "In bed by 23:30" with the bedtime span. The rest day shows Tonight too.
- Sleep ring (spec 6.21): the Lv comes from on-time nights in the last 14 nights (1–4 = Lv 1, 5–7 = 2, 8–10 = 3, 11–12 = 4, 13–14 = 5). There is no grace. The first time it reaches each Lv: Mana +10, "Your Sleep ring reached Lv n." in the feed, 5 more companions join, and a short note "Sleep reached Lv n" on screen.
- Sleep page (spec 5.18): tap the sleep ring. It shows the big ring, "Sleep" and its meaning, and the bedtime span. Below are 30 dots for the last 30 nights (filled = on time, hollow = late, faint = no record), the minutes off target per week for the last 8 weeks, and "Target bedtime". Tapping the target opens the wheel; a change applies at once.
- Sunday adjustment: on the first open each Sunday, the median bedtime of the last 7 nights is checked. If at least 4 nights are recorded and the median is 30 minutes or more off, the target moves 15 minutes toward it. The change is saved in sleepTargetChanges ({date, old, new}) for the week start screen of stage 16.
- History (spec 5.15): a day's list now starts each row with the part icon. It ends with that night's sleep row: "In bed · 23:30" with ✓ or "+60 min". Tap it to change or add the bedtime (the sleep Lv is worked out again). Any past day since the first open can be opened, even without practice.
- Copy data: the Sleep nights section shows on-time nights / recorded nights per week, and the target change of that week.
- Fixed: the first-use bedtime page saved times after midnight as 00:30 = 30 instead of 1470; old values are read correctly now. It no longer writes to sleepTargetChanges.
- New copy (not in the copy table yet): S485 "In bed by {time}".

## 0.11.0 (stage-13)

The new Today and the five rings. No data schema change (new optional fields only).

- Rings (spec 6.21):
  - Each practice part's Lv comes from its talent-days in the last 14 counted days (rest days are skipped). The next segment is lit by progress.
  - 2-day grace: until the 2nd counted day after the part's last practice (Quick counts too), the ring does not drop below the Lv it had on that day. On that last day, if the ring would drop tomorrow, its middle is inverted.
  - Sleep shows Lv 0 until stage 14.
- Today (spec 5.1):
  - Header: date, title and the five rings.
  - Timeline: one stop per group on a thin line. The done line folds, then the anchor groups (the next talent is the big card), then Anytime today, then Tomorrow · {day} with "{n} talents ›".
  - Only the timeline scrolls, and it is not redrawn when nothing changed.
  - Inside an anchor, the part whose grace ends first comes first, then the lower Lv.
- Big card:
  - Optional top line "Welcome back · eased one step".
  - Name and part icon; the start with a small rising line, the big target and the unit; the focus.
  - The ● ○ → next preview with "Needs work · n" (underlined).
  - The challenge or plateau hint, and "Still fixed?" with Yes / Not quite.
  - The checks moved to the report sheet only.
- Filter by a ring: tap a practice ring to see only that part's talents today, each as a card with its anchor, rank and target. Tap one to make it the big card. × or the same ring goes back.
- Tomorrow sheet: tomorrow's date and day type, the talents in tomorrow's anchor order, and the bedtime. View only.
- Rest today (in More): once a week (Sunday to Saturday), not after a practice today. A rest day shows "Rest day". It is left out of the 14 days and the grace. Practice anyway cancels it, and the week's rest is not given back.
- Welcome back: a talent with 7 days or more since its last record eases one step (not past its start) before it becomes the big card. This happens once per time away, and the line shows until its next record. The record after it is marked eased.
- Still fixed?: one Fixed item at a time (the oldest, 14 days after Fixed), on its own talent's big card. Yes keeps it; Not quite moves it back to Needs work.
- Report sheet: checks start on, "What clicked? (optional)", and Easy / Right / Hard (tap again to clear). Easy counts as two passes, so the target moves now. The feel is kept only on Passed.
- Finish screens:
  - Passed adds the Then·Now line: today's target of each practice, from the start (open dot) to now (filled dot).
  - Every finish screen shows a ring row with ↑ and a small ring when the part's Lv or progress grew, plus the slot line S204 when it applies.
- Add talent pages 2-6 show "New talent · **{talent}**" (S484).
- A failed data update now shows S483 in the middle of the screen.
- Copy data: the last section is "Old data" from the copy sheet; an on/off change reads On or Off.
- Copy: S483, S484, L216 and the last L70 name added from the copy sheet.

## 0.10.1 (stage-12-v8-fix)

- Add talent: the page after Ask AI and page 6 no longer show "nullnull" under the anchor list when weekends are the same as weekdays. The anchor sheet had the same problem when there was no other talent. No data schema change.

## 0.10.0 (stage-12-v8)

Five parts of you. Data schema v8 with a migration from v7.

- Data v8 and migration (all or nothing; nothing is lost). Before the upgrade, every store is copied to a backup database. If the upgrade fails, IndexedDB rolls it back, the old data and the backup stay, and the next open tries again.
  - Talents get a part of you (picked once after the update), weekday and weekend anchors (from the old practice days: the most common anchor of the weekdays and of the weekend; no days there = Off; same = Same), a 2-minute version, "I'm becoming" and their best value. Short names and the Checkpoint flag are dropped.
  - Anchors are a new store: the five default anchors plus every old anchor text. An old text that matches a default name, ignoring case, uses the default.
  - Slots per part: max(1 + talents there that reached Rank C (up to 3), Active talents there). No Active talent is made dormant.
  - Each part's Lv comes from the last 14 days. It is recorded without Mana, companions or congratulations.
  - Legendary titles become titles (with the date they were won). Retired themes (Message, Folder, Dial, Stack) return 30 Mana each, and Mono is used. The pending jackpot moves to the new payout.
  - Weeks start on Sunday. Old stress scores are kept for Copy data. Logbooks stay read-only. Practice days, slot instances, EXP, crits, Gate and weekly wins are removed.
- After the update, before Today: "Pick a part of you for each talent." (Done once all are picked), then the bedtime page.
- First use: Registration complete with the five parts, then the bedtime page, then the first talent.
- Removed: EXP and Lv, weekly wins and streaks, the Sunday card, Gate, practice days and time slots, reschedule, critical hits, Checkpoint, Logbooks (screens only), legendary titles, and the Check group with its rules and screens.
- Today, simple form for this stage: the date and title in use, then the day's talents grouped by anchor (Anytime today last). The next talent is the big card, the others are rows (tap one to bring it up), and the talents done today fold into "✓ {n} done today". I practiced, Quick and More act on the big card.
- Report sheet: checks start on (tap the ones you missed), Passed / Not yet, and + Needs work. Find your start uses a -/+ stepper. Quick shows the 2-minute version (or the old choices) and how long the part stays safe.
- Finish screens: Passed (with new best), Not yet (with your own Not-yet-to-pass count), Quick ✓ with "Safe until", and Start set with the rank values. They also show a first new Lv of a part, Mana, vault lines and the jackpot payout.
- Talents tab: Mon–Fri | Sat–Sun, one group per part with its open slots, rows with rank, anchor, "{value} of {goal}" and challenge progress dots, a "slots full" note, Dormant and Mastered.
- Add talent in 6 pages:
  - 1: name, goal and I'm becoming.
  - 2: part of you, with open slots or "Full · starts dormant".
  - 3: focus and 2-minute version.
  - 4: now, goal and step.
  - 5: checks.
  - 6: anchors, with weekends the same or different.
- Ask AI also reads Part / Dimension. When it reads enough, the talent is saved and one page asks for the part and the anchors.
- Anchor sheet: Mon–Fri | Sat–Sun. Drag ≡ to set each day type's order, + New anchor, "After {talent}" (no loops), and Not on weekdays / weekends. Long-press an anchor to rename or delete it. Deleting a talent moves the talents that came right after it to its place.
- Talent page: Settings (Target & step, Mon–Fri, Sat–Sun, Dimension, Role) and Talent (Rename, I'm becoming, 2-minute version, Awaken, Delete talent).
- Slots per part: a part's first talent at Rank C opens one more slot there (up to 3). Each rank gives 15 Mana, and a part's first new Lv gives 10.
- System Vault: a jackpot pays 50 Mana now and 10 on each later practice day. A prize line is "Draw #{n} · Prize · +10 Mana". Legendary titles are no longer won.
- Settings: Practice, World, Data. Copy data for review uses the new sections, by week starting on Sunday.
- Guide: Practice, Growth, Records, World and Rewards. A tag shows only when a feature is Locked or Off, and Five rings lists the five parts.
- Appearance: Themes and Finish effects. Metro, Chapter, Orbit and Gauge come in a later stage.
- Copy: follows the new copy sheet; deleted codes are removed from the copy file and the code.

## 0.9.1-b (stage-12-fix)

- World: Feed | Companions | Vault (no Vault before it unlocks; only the Vault when companions are off). Companions lists the companions who have joined, earliest first, with "{n} companions" on top and "{talent} · Rank {rank}" under each name; tap one for the profile. Companions who have not joined are not shown, and nothing is ranked.
- Copy: L140 gets Companions; new S338 and S339. No data schema change.

## 0.9.1 (stage-12)

- Talent page: the E-S ladder shows each rank's value before Find your start too, cut from the estimate on the spot (not saved), with "Based on your estimate. Your first practice sets them." under it; after Find your start the stored values are shown.
- History: deleting a practice no longer changes the last practice time, so it never starts a return.
- Copy: L151 without Role (Folder: Target, Focus, Check); S330 and its one-time refund line are removed; new S337. No data schema change.

## 0.9.0 (stage-11)

Spec version 21: more flexible practice days. Data schema v7 with a migration from v6.

- Data v7 and migration (all or nothing; nothing is lost). Slot times move under `legacy`; the anchor stays; a slot moved to another day keeps only that day (a move to the same day is dropped). Main and Maintain talents become Active (roleSince and talent slots stay). Each bought title frame returns 15 Mana (shown once in Appearance); frames are kept under `legacy`, legendary titles stay. Computed draws keep their date and get their time; the next draw keeps its number and opens on the first Monday or Thursday 00:00 after the update, its tickets stay valid. Auto-close is on. Data from v3-v5 goes to v7 in one upgrade.
- Practice days without times: a practice day is a weekday with an optional anchor ("after dinner"). A card shows from 00:00 of its day; today's anchor is shown under the name; a past day shows "Planned for {day}. Any day this week counts." Cards: today's first, then by day. State cards: All done today and Nothing planned today, with Next practice (day, anchor, talent). Later today is gone. Reschedule moves one day to tomorrow through Sunday of this week (on Sunday only a note). The Talents week calendar shows practices first, then the planned days ("To do", "✓ {day}", "—"). Add talent page 5, the talent page Schedule ("Mon, Wed · after dinner"), the Sunday card and "Done later" in the validation data follow days instead of times.
- Active and Dormant only: no Main or Maintain, no role page in Add talent (5 pages; a new talent is Active with a free slot, otherwise Dormant with a note). Making a talent dormant asks first. Awakening within 7 days brings it back as it was; after 7 days or more its next practice is Find your start, where the measured value becomes today's target (start and rank stay; the finish screen shows Target old -> new). Gate default: the first Active talent.
- System Vault: draws every Monday and Thursday at 00:00; one ticket per practice day (plus critical-hit tickets; an undone practice gives it back); every prize is Mana x10.
- Talent page: each rank's value under the E-S ladder (smaller, then E, C and S only, when they do not fit).
- Settings -> Practice -> Auto-close finish screen; when off, practice, Quick and Find your start finish screens stay until Done.
- History: delete one practice (swipe left or long-press). That week's count, History and its planned day change; EXP, Mana, tickets, ranks and targets stay.
- Quick sheet with new copy and "A few minutes of {focus}". Needs work inputs show an example line. Logbooks: the first one is free whenever you have none; the logbook page lists "Date" with the fields. Ask AI: a Now field (optional) that goes into the prompt with the goal and unit; your own goal, unit and Now win over the AI's numbers, and a step in another unit is not used.
- Appearance: Themes, Finish effects and Titles only; prices once next to the group title ("30 Mana each"), none on tiles (Owned / In use); theme previews are the whole Today drawn by Today's own code with the sample data; a full-screen preview with Buy · {price} Mana / Use, swipe for the next theme. Room furniture, Showcase and companion stories also show the price once.
- Copy: the copy file follows the copy sheet of 2026-11-28; deleted codes are removed (S09, S55, S159-S161, S190, S248, S249, S286, S302-S304, S310, L45, L46, L54 and the title frame names); new S318-S336, L166-L171 and the preview sample X01-X10.

## 0.8.0 (stage-10d)

- 20 black-and-white themes (Mono free, others 30 Mana) with theme-only decorations; every theme shows the same information, keeps the main button at the bottom and today's target as the largest text. Off-gray colors from the copy sheet are normalized to pure grays. 15 finish effects for the Passed screen (Check free, others 20 Mana), previewed in Appearance with Play. Pages slide in, hints drop in once; Reduce Motion fades only. Inverted screens follow the theme colors.

## 0.8.0-d (stage-10c)

- Data schema v6 with a migration from v5 (all or nothing): badges are retired and each bought badge returns 30 Mana (shown once in Appearance); the Check finish effect and the free room items are owned and in use. Room: a line drawing of your room (window by day or night, a shelf with the newest 6 keepsakes) with furniture to buy for 15-25 Mana; Showcase to place keepsakes for 20 Mana and an All keepsakes page. Companions join in batches (10 at first, 5 more with each weekly win; existing worlds count 10 + 5 per weekly win so far), fast growers can reach Rank S, and each has a 3-chapter story (10 Mana a chapter, after 0 / 4 / 10 weeks together) and a 14-day Recent list. World has Feed | Vault. Me: Room card, History (month calendar, last week), Logbooks (first one free, then 15 Mana; "+ Log entry" after practice when linked). Settings: the weekly Check, Validation data and Copy data for review. Deleting a talent also deletes its keepsakes and unlinks its logbooks. Guide: Companion stories, Room and Showcase.

## 0.8.0-c (stage-10b)

- Rank challenges: a pass one step above a rank opens its challenge (S: two passes in a row at the goal; stars after S). The card shows the challenge (or "Tomorrow" after today's first try); "Challenge first?" is asked once per rank before practice or Quick. Intro, run, pass (ranks in between come along, Mana 10 each, keepsakes, a slot at the first Rank C, the System Vault at the first Rank D, companion congratulations, share card) and "Not this time" (try again another day after one practice). Plateau: a value eased 3 times halves the step and offers a Checkpoint; it ends at the next step up. Return after 7 days eases every target once and makes Quick the main button until the next practice. Gate: x1.5 EXP for the Main talent or the one picked on the Sunday "Next week" card (slots, Gate, stress score). Awakening a dormant talent finds its start again; becoming Main asks to move the old Main's slots. Talents: a week calendar of slots and practices by time with short names (set in Rename), challenge progress per talent and a long-press menu. Talent page: challenge entry, plateau note, Target & step (recut ranks; ranks you have stay), Awaken. Copy: S298-S302, S315, S316, L165.

## 0.8.0-b (stage-10a-fix)

- Fixes to 0.8.0-a (spec version 20). Step size: a slider when there is a range, "This gap fits only one step size." when there is one size, and "Needs a gap of at least 5 ..." (Next disabled) when 5 ranks cannot be cut; a line under it explains a step. Find your start is blocked with a note when the start is too close to the goal. Ask AI: a new prompt with one item per line; answers are read with several items on one line, bold, list marks, numbering, full-width colons and other label names; with Focus, Now and Goal the talent is saved at once and only the slots page is left, otherwise the missing pages are named and opened. Today shows "Later today" when a slot is still to come today, and the weekly-win marker above the 7 cells is gone. One guitar example per page. Settings -> Data -> Reset all data (type RESET to confirm; all or nothing). Copy updated (S126, S134, S236, S244, S247, S249, H01; new S289-S297, S303, S304, S311-S317, L156, L157, L162-L164; S233 and L110 removed).

## 0.8.0-a (stage-10a)

First part of spec version 19: a new practice model. Data schema v5 with a migration from v3/v4.

- Data v5 and migration. Nothing is deleted. Each talent gets a focus (its old trial piece, or its name), a unit (the old trial unit) and a start (its latest trial value); goal and step are left empty and the talent shows a Set up card. Ranks stay. Each attribute's current material becomes a Needs work line ("Fundamentals: ..."). Fields that are no longer used are kept under `legacy`. Slots lose their length (kept under `legacy`) and count from this week. Old sessions stay (Mini becomes Quick). Trials, recordings, attributes, the feed and companions stay. Mana Stones become Mana. Owned and equipped themes move to the new theme ids. Talent slots = 2 + talents that reached Rank C. Any failure rolls the whole upgrade back.
- Practice model: one focus per talent, today's target (one number), a goal (= Rank S), a fixed step, more-is-better or less-is-better from the numbers, whole numbers or one decimal. Two passes in a row move the target one step toward the goal; two misses move it one step back, never below the start. Rank values E-S are cut from the steps.
- Find your start: the first practice of a new talent measures where you are (the only time you type a number). Set up: talents from before 0.8 set a goal on Add talent pages 2-4.
- Add talent in 7 pages, one question each, with an example box: name and goal, focus, now/goal/unit with a step slider and a live result card, up to 3 checks, role (talent slots and one Main), slots. Ask AI: copy a prompt to any AI and paste the answer back to fill the pages (the app itself connects to nothing).
- Today: title row with Lv, this week's 7 cells, swipeable task cards (one per talent with a slot in its window or past it), dots and "Swipe for ...", I practiced / Quick / More. A past slot only adds a gray line. State cards: All done today, No slot today, no talents (or all dormant). Today redraws only when something on it changed.
- Report sheet: tap any check you missed, then Passed or Not yet; that saves it. Finish screen with the target change, EXP bar, week, Lv, Mana, vault results and the next target, then back to Today with "Saved · Undo" for 3 seconds. Undo takes back the whole practice.
- Quick (one try, no pass or fail, 6 EXP, no ticket), Needs work and Fixed lists, More (Other talent, Reschedule, Edit needs work, Open talent page).
- Slot windows: 15 min before to 60 min after the start. Slots added after their time this week start next week. Weekly win, at-risk line, Mana 5 for a weekly win. EXP: 40 per practice and Find your start, 6 for Quick.
- Talents tab and talent page in their new form (focus, checks, needs work, old trials under Challenges, old recordings to play or delete, slots, role). Target & step, challenges, plateau, return and the Sunday card come in stage 10B.
- Removed: timer, metronome, keep-screen-awake, recording and photos, the four attributes, sizes, difficulty answers, trials and the Plateau Dungeon. The Validation data page is hidden until stage 10C (metrics are still recorded). Every screen uses the Mono theme until stage 10D.
- Copy: the copy file follows the version 19 copy sheet; deleted codes are gone.

## 0.7.0 (stage-7)

First round of trial feedback (spec version 14). No data schema change.

- Tab bar: Today, Talents, World, Me. The app always opens on Today. World is hidden when Companions are off and the System Vault is off or still locked. No badges or numbers on the tabs. Timer, finish, trial, Add talent, first use and the rank-up screen stay full screen.
- Safe area: content starts 12pt below the status bar, and the status bar area is always covered, so nothing scrolls under it. The tab bar sits above the Home indicator.
- Today fits one screen and never scrolls. A past slot card shows a neutral gray line with the original slot time (S72). New buttons under task cards: "Switch attribute" (up to 2 per card) and "Other talent" (a list of the other active talents with the attribute each would practice; the session counts for that talent's slot this week).
- Talents tab: This Week and the talent list. The Progress Archive moved to each talent page.
- Me tab: Mana Stones, then Appearance, Guide and Settings.
- 12 black-and-white themes (renamed: Typewriter, Ink, Midnight, Stone, Arcade). Each changes only background, font, weight and case, tag symbols, lines, corners, texture, Start style, progress bar style and entrance motion. Button positions and sizes are the same in every theme. No motion with Reduce Motion. Purchased and equipped themes keep working.
- Appearance shows every theme, badge, title frame and title as it really looks; tap one for a larger preview with Buy or Use.
- Guide: one block per feature with Open, Locked (and how it unlocks) or Off.
- Add talent: four sections with one help line under each field. Place is gone from Add talent, slot editing and the talent page (old place data is kept but not used).
- Export to Calendar removed.
- Validation data: a Check at the top compares last week with the goals (On track, Worth a look, Not enough data yet) with a suggestion under each "Worth a look". "Copy data for review" copies every table as plain text.
- Copy: S72-S104, L76-L84 and G01-G13 added; S57, S58 and L53 removed; L60, L61, L62 and L69 updated. New label L85 "Material" (attribute editor on the talent page).

## 0.6.0 (stage-6)

- Export to Calendar (Settings): one weekly repeating event per slot of every Main or Maintain talent, titled "[Training] {talent}", with the place and length of the slot and no alarms. The file is a standard .ics download; export again after changing slots.
- Validation data page (Settings -> About your data): sessions vs planned, on-time start rate, off-slot share, seconds to Start (median), time to add a talent, material edits, Too easy / Just right / Too hard, opens without practice and stress score per week; Companions / Vault on-off switches; trial results per talent. Everything stays on the phone.
- Sessions now record whether they started after their slot had ended (for the off-slot share); older sessions are worked out from the slot.
- Rank-up card: after a rank up, an image with the talent, old rank -> new rank and the main metric old -> new, in the colors of the rank-up screen. Save image and Share open the share sheet (on iPhone it has Save Image).
- Talent page: "+ Add slot" adds training slots with the same fields as Add talent (days, anchor, time, length, place).
- Copy: S65-S71 and L71-L74 are now in the copy sheet; new label L75 "+ Add slot".

## 0.5.0 (stage-5)

- Critical hit: Standard/Deep answered "Just right" or "Too hard", 1 in 5, seeded by the session. Mana Stone ×5 before the vault opens; after that, half stones and half a vault ticket (stones when the vault is off).
- System Vault opens the first time a talent reaches Rank D. One ticket per Standard/Deep session plus critical-hit tickets (only while the vault is open and on). Companions get one ticket for each day they practice, from the first open on. Each ticket adds 1 stone to the pool.
- Draws every 3 days at 00:00 (draw 1 = 2026-01-04). Numbers come from SHA-256 of the draw date and the draw's tickets; all due draws are computed at each open, only after the companions are simulated up to the day before. Jackpot (3 numbers) splits the pool, rounded down; prize (2 numbers) gives 10 stones or a title frame. Your jackpot goes to Pending and adds the next legendary title.
- Results are revealed only at your next finished session (S41-S43 for one draw, one S44 line for several); no "almost". Pending jackpots release 1/5 of the total after each Standard/Deep session (S45). Companion jackpots appear in the feed (S46).
- Vault section on Home (next draw, pool, your tickets, recent draws) and the Rules & verification page (rules, odds, pool, algorithm, every ticket of a draw, Recompute this draw). Draws you have not been shown yet stay hidden there.
- Settings: System Vault on/off (switches recorded for the validation data) and Lucky numbers (3 of 1-14, or Auto pick).
- Appearance: Mana Stones, 12 themes (colors, fonts and lines only; all pass WCAG AA), 8 badges, 8 title frames, legendary titles; buy with stones and use. The badge and the title (in its frame) show in the top row.
- Fix: a version that finished downloading while the app was starting no longer takes over on that same open; it waits for the next open (spec section 2).

## 0.4.0 (stage-4)

- Data schema v3 with a migration from v2: breakthrough flag on attributes, first-meeting flag on the player, Companions setting kept.
- Companion world: 30 virtual companions simulated day by day from the first open. Each day uses random numbers seeded by the date and companion number, so catching up many days at once gives the same result as opening the app daily. Events (sick, trip, exams, moving, low motivation, busy work, sprint, new teacher, new gear, plateau), long weekends and typhoon days (July-September) change attendance; at most 10 companions in a down event at once; growth up to Rank B; returns and breakthroughs after events end.
- Feed: today (up to now) and the 7 days before, at most 10 items a day: your milestones (weekly win, rank up), events, rank-ups, returns, then practices picked by seed. Tap an item to open the companion's profile.
- Companion profile: title, talent, personality, rank, base attendance, preferred time, current event, last 7 days.
- First meeting: 3 companions say hello once, with the note that they are virtual.
- Congratulations from 1-3 companions who practiced today and are not in a down event: weekly win, trial rank up, first session after a return, Plateau Dungeon breakthrough.
- Settings: Companions on/off (hides the feed and congratulations; switches are recorded for the validation data). Companions never appear in the focus area of Home.
- Rank-up screen: secondary text uses a darker gray on white for WCAG AA contrast.

## 0.3.0 (stage-3)

- Data schema v2 with a migration from v1: trial cycle, retry, failed-trial streak and new-piece baseline on talents; Plateau Dungeon fields on attributes; return-card fields on the player. A failed migration rolls back fully and closes its connection.
- Recording: microphone (MediaRecorder), camera photo, or pasted text; playback in the app.
- Baseline test after adding a talent ("Do it now" / "Later"); until the first baseline, slot cards show the baseline instead of the task.
- Trials: every 4 weeks (Main) or 8 weeks (Maintain) once eligible (3/4 of planned slots as Standard/Deep sessions). Warm-up, 2-min measured run with recording, value, side-by-side playback with last time, "better?" answer, optional full piece. Pass needs one step of improvement and "Yes".
- Rank up E -> D -> C -> B -> A -> S, stars after S. Failed trial: what is still needed and a retry date 2 weeks later (one retry). Rank C: new materials and an optional new trial piece (baseline first). Rank-up screen is shown inverted.
- Main talent question after a Main trial; switching Main asks whether to move the old Main's slots.
- Role switch (Main / Maintain / Dormant) from the talent menu and talent page; leaving Dormant runs the 2-min awaken retest and resets difficulty to the lower of start and last value.
- Return card after 7 days without practice: every attribute one step easier, 2 min by default, "Change slots".
- Plateau Dungeon: checked weekly; after 2 failed trials or 4 weeks without a knob change (with 4+ sessions), one attribute uses a different method for 7 days (half speed, the part you miss most, timed challenge), then returns.
- 30-sec records: offered at the Deep cool-down and on a weekly win; the newest 30 per talent are kept.
- Progress Archive: trial recordings and 30-sec records by talent; pick two to play side by side.
- Talents list shows the next trial date and eligibility (e.g. 6/9). Talent page shows trial history (values and recordings).
- Fix: only Start and the rank-up screen use inverted colors (spec section 3); other main buttons use a bold frame.

## 0.2.1

- Fix: a new version now reliably takes over on the next open. On iOS a swiped-away Home Screen app often stays alive, so the waiting version never activated. At startup, before anything is shown, the app now switches to a downloaded version and reloads once. Never during use.

## 0.2.0 (stage-2)

- First use: welcome card, then add the first talent.
- Add talent: name, level, material for 4 attributes with prefilled starting difficulty, speed and unit, trial piece and main metric, role (with limits), training slots (days, anchor, 24 h time, length, place).
- Home card in priority order: in-slot task, past task (no "missed" wording), Sunday check, next training slot; "Enough for today" when today's slots are done.
- Size switch (2 / 15 / 45 min) with mini scaling; swipe left for the next attribute (up to 2 times), swipe right or "Reschedule" to move one slot.
- Attribute choice: least recently practiced first; one extra turn after 2x "Too hard".
- Timer from the start time (works after leaving the app), screen kept on, metronome for BPM speeds, Deep in 3 phases; a running session resumes after the app is closed.
- Finish screen: difficulty answer, knob up/down after 2 same answers, material cleared prompt, EXP and Lv, weekly win.
- Weekly goal and win, week at risk notice, This Week grid, practice days.
- Reschedule with collision handling (15 min steps, next day after 23:00).
- Sunday check: edit next week's slots, stress score during the trial period; "Same slots" notice when left alone.
- Talent page: material history, knobs (long press to edit), slot edit and delete. Talent rename and delete (removes its records).
- Validation data recorded: seconds to Start, time to add a talent, material edits, opens without practice.
- Not in this stage: baseline test, trials, return card, plateau, recordings (stage 3); companions (stage 4); critical hits and the vault (stage 5).

## 0.1.0 (stage-1)

- Project setup: static app served from `/talent-rpg/` on GitHub Pages.
- Offline cache with quiet updates: the app opens from the cached version, downloads a new version in the background, and switches on the next open. No prompts, no reloads.
- IndexedDB storage with schema version 1 and a step-by-step migration framework (failed migrations roll back completely).
- Persistent storage request on open.
- English copy file with every text from the copy sheet, and a config file with every tunable number.
- 30 companion profiles and event definitions as fixed data.
- Pure Black visual base (theme variables, system fonts, monospace numbers, thin frames).
- Add to Home Screen guide when opened in a Safari tab.
- Home skeleton with top row, system card, and Settings / About your data showing the version number.
