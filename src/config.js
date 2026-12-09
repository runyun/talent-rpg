// All tunable numbers in one place (spec section 9). Adjust after the trial period.

export const CONFIG = Object.freeze({
  // The five parts of you (spec 6.1); the last four are the practice parts with talents.
  dimensions: ['sleep', 'physical', 'mental', 'social', 'spiritual'],
  practiceDimensions: ['physical', 'mental', 'social', 'spiritual'],

  // Ring Lv (spec 6.21): talent-days in the last 14 days (practice parts), on-time nights (sleep).
  // lvFrom[lv - 1] = the least count for that Lv.
  dimLv: {
    days: 14,
    practiceFrom: [1, 3, 5, 7, 10],
    sleepFrom: [1, 5, 8, 11, 13],
    graceDays: 2, // 2 counted days after the last practice (spec 6.21)
  },

  // Ring counts (spec 6.1): at most 2 a day for each talent, the second 3 hours or more later.
  ringCount: { perTalentDay: 2, gapHours: 3 },

  // Talent slots per practice part (spec 6.13): 1 at first, +1 when a talent there first reaches C.
  talentSlots: { start: 1, max: 3 },

  // Today's target (spec 6.4): 2 passes in a row = one step toward the goal, 2 misses = one step back.
  target: { passesToStepUp: 2, missesToStepDown: 2 },

  // Step slider on Add talent page 3 (spec 5.6.2): 5-50 steps to the goal, default gap / 12.
  stepSlider: { minSteps: 5, maxSteps: 50, defaultSteps: 12 },

  // Rank cut points as a share of all steps (spec 6.3): E D C B A S.
  ranks: ['E', 'D', 'C', 'B', 'A', 'S'],
  rankShares: [0, 1 / 12, 3 / 12, 6 / 12, 9 / 12, 1],

  // Count talents (spec 6.26): the goal is how many times (12 at least, 30 by default); ranks at
  // the same shares of the goal; after S one more star every ceil(goal / 4) times; at most 2 a day
  // count (the second 3 hours later, as ringCount). The estimate on the goal page is 3 a week.
  // K17: Easy on the last 10 starts against the 10 before (3 more = HINT, 5 = CLEAR). The feel
  // tile of the finish screen: 3 Easy or more in the last 5.
  count: {
    minGoal: 12, defaultGoal: 60, starEvery: 4, perWeek: 3,
    k17: { window: 10, hint: 3, clear: 5 }, easyTile: { last: 5, min: 3 },
  },

  awakenFindStartDays: 7, // dormant this long or longer: Find your start again (spec 6.18)

  checkInDays: 28, // a Mastered talent's Check-in every 28 days (spec 6.24)
  returnAfterDays: 7, // back after 7 days or more without any practice: C3 and TI20 (spec 6.16)
  easeAfterMissed: 2, // scheduled days missed in a row before a talent eases one step (spec 6.16)

  restPerWeek: 1, // Rest today, Sunday to Saturday (spec 6.23)

  stillFixedDays: 14, // Still fixed? 14 days after Fixed; one at a time (spec 6.6)

  plateau: { bounces: 3 }, // same value eased 3 times (spec 7.4)

  mana: { perRank: 15, firstLv: 10 },

  // Bedtime (spec 6.20): minutes from 00:00 (after midnight: 24:00 and later), 15-minute wheel.
  // The morning question from 04:00 (spec 6.20). Each Sunday: median of the last 7 nights (at least
  // 4 recorded); 30 minutes or more off moves the target 15 minutes. The sleep page charts 8 weeks.
  sleep: {
    defaultTarget: 23 * 60 + 30,
    onTimeWithin: 30,
    wheelStep: 15,
    askFromHour: 4,
    adjustMinNights: 4,
    adjustWhenOff: 30,
    adjustStep: 15,
    chartWeeks: 8,
    soonMinutes: 60, firstLvNoteMs: 3000, // "in 45 min" within 60 minutes of the bedtime (5.1 item 2.5)
  },

  vault: {
    // Before data v7 (spec 7.7): draw k at 00:00 on epoch + 3k days (draw 1 = 2026-01-04).
    epoch: '2026-01-01T00:00',
    everyDays: 3,
    // From data v7: every Monday and Thursday at 00:00 (ISO weekdays).
    drawWeekdays: [1, 4],
    numberMax: 14,
    numbersPerTicket: 3,
    prizeMana: 10,
    // Your jackpot share (spec 7.8): 50 now, then 10 on each practice day.
    jackpotNow: 50,
    jackpotPerDay: 10,
    jackpotOdds: '1/364',
    prizeOdds: '33/364',
  },

  prices: {
    theme: 30, finishEffect: 20,
  },

  companions: {
    eventChancePerDay: 1 / 42,
    growthWeeks: { fast: 6, medium: 10, slow: 16 },
    maxRank: 'B',
    maxDownEventsAtOnce: 10,
    longWeekendChancePerDay: 1 / 90,
    typhoonChancePerDay: 1 / 30,
    typhoonMonths: [7, 8, 9],
    attendanceCap: 0.98,
    newTeacherGrowthBoost: 1.5,
    congratsMin: 1,
    congratsMax: 3,
    joinFirst: 3, // spec 7.9.1: 3 at the first meeting
    joinPerLv: 3, // then 1-3 each time a ring first reaches a new Lv
    batchOdds: [0.55, 0.35, 0.1], // 1, 2 or 3 in a batch
    joinDeadline: 18, // everyone has joined by this event
    togetherMilestones: [30, 100, 300], // S544 (spec 7.10.3)
    sleepTogetherChance: 0.4, // S543 on a qualifying night (spec 7.10.2)
    newDays: 7, // S530: joined within 7 days
    highRankWeeksFactor: 2,
    rankLogMax: 10,
    masterDays: 56, // days at the highest rank before mastering a talent (spec 7.9 item 6)
    storyWeeks: [0, 4, 10],
    storyPrice: 10,
    recentDays: 14,
  },

  // Coach (spec 7.14, 7.15): experiments of 14 days, at most 3 at once and 1 per talent.
  coach: {
    days: 14, maxRunning: 3, minPractices: 4, helped: 0.15, helpedWanted: 0.5, bedtimeEarlierMin: 15, dismissWeeks: 8, beforeWeeks: 4,
  },
  breaks: { days: 7, gapDays: 7 }, // Take a break (spec 6.25)

  // Room (spec 7.20, section 9): visits on formal practice days, things left behind for 3 days.
  room: { visitChance: 0.5, giftChance: 0.3, giftDays: 3, shelfMax: 6 },

  feed: { perDay: 5 }, // companion items a day; your milestones are not counted (spec 7.11)

  undoMs: 3000, // Saved · Undo note (spec 5.3.2)
  finishStayMs: 2000, // finish screen stays about 2 s
  finishAnimMs: 1200, // the finish animation, before the 2 s stay with Auto-close on
  animDelayMs: 400, // animations that play when a screen opens start 0.4 s later (spec 3.3)
  noteMs: 2000, // short notes under Today (S321, S325)
  lvDropNoteMs: 3000, // S550, S565 (6.21, 5.1.12)
  dormantNoteMs: 4000, // S548 (6.18)
});
