// Navigation hub. main.js fills these functions in; screens call them at runtime.
// (Keeps screens from importing each other.)

export const app = {
  home: () => {}, // Today
  tab: () => {}, // tab(name): 'today' | 'talents' | 'world' | 'me'
  back: () => {}, // back arrow of a page: the tab it was opened from
  refresh: () => {}, // refresh({ force }): draw the current screen again
  welcome: () => {},
  addTalent: () => {},
  setup: () => {}, // setup(talentId): Set up for a talent from before data v5
  toMeasured: () => {}, // toMeasured(talentId): Grows by, Count -> Measured (5.8.6)
  growsBy: () => {}, // growsBy(talentId): the Grows by panel on the talent page (5.8.6)
  talent: () => {}, // talent(id, { openChecks })
  targetStep: () => {},
  challenge: () => {}, // challenge intro
  challengeBack: () => {},
  challengeRun: () => {},
  challengeResult: () => {},
  needsWork: () => {},
  records: () => {}, // records(talentId): the Records page (5.8.1)
  talentPage: () => {}, // talentPage(talentId, 'log' | 'recordings')
  mastered: () => {}, // mastered(talentId): the Mastered page (5.8.4)
  dimension: () => {}, // dimension(dim): a part's page (5.18); 'sleep' opens the sleep page
  finish: () => {},
  companion: () => {},
  vaultRules: () => {},
  appearance: () => {},
  guide: () => {},
  howItWorks: () => {},
  settings: () => {},
  history: () => {},
  room: () => {},
  keepsakes: () => {},
  growing: () => {},
};
