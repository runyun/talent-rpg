// The 30 virtual companions (fixed data).
// attendance: base chance of practicing on a day. growth: fast | medium | slow.
// tone: gentle | brief | firedUp (used for congratulations).
// dimension: the companion's part of life, six in each of the five parts (spec 7.9.1, 7.10.1).
// Sleep companions: practicing = in bed on time; preferredTime = their bedtime (spec 7.9).
// next: the 2nd and 3rd talent, taken up after mastering the one before (copy sheet part 8, spec 7.9 item 6).

export const COMPANIONS = Object.freeze([
  { id: 1, dimension: "mental", title: "Early-rising office worker", talent: "Japanese", personality: "Practices before leaving home. Rarely changes.", attendance: 0.9, preferredTime: "06:30", growth: "medium", startRank: "D", tone: "brief", next: ["Kanji writing", "Korean"] },
  { id: 2, dimension: "mental", title: "Night-owl college student", talent: "Guitar", personality: "Often leaves it until midnight. Skips now and then.", attendance: 0.6, preferredTime: "23:30", growth: "fast", startRank: "E", tone: "firedUp", next: ["Piano", "Songwriting"] },
  { id: 3, dimension: "spiritual", title: "Grandma, 40 years in", talent: "Calligraphy", personality: "Hasn't stopped in 40 years.", attendance: 0.98, preferredTime: "05:30", growth: "slow", startRank: "B", tone: "gentle", next: ["Ink painting", "Tea ceremony"] },
  { id: 4, dimension: "mental", title: "Career-switching new developer", talent: "Web development", personality: "Grows fast, gets stuck often.", attendance: 0.75, preferredTime: "21:00", growth: "fast", startRank: "E", tone: "brief", next: ["Mobile apps", "Data analysis"] },
  { id: 5, dimension: "sleep", title: "Shift-work nurse", talent: "Shift-week sleep", personality: "Keeps the same wind-down before every sleep, day or night.", attendance: 0.65, preferredTime: "23:00", growth: "medium", startRank: "D", tone: "gentle", next: ["Steady wake time", "Screen-free wind-down"] },
  { id: 6, dimension: "physical", title: "Grad who lives on the court", talent: "Basketball shooting", personality: "At the court every day.", attendance: 0.8, preferredTime: "17:30", growth: "fast", startRank: "E", tone: "firedUp", next: ["Ball handling", "Vertical jump"] },
  { id: 7, dimension: "sleep", title: "Mom after the kids' bedtime", talent: "Early nights", personality: "Gives herself one quiet hour, then lights out.", attendance: 0.7, preferredTime: "23:00", growth: "medium", startRank: "D", tone: "gentle", next: ["No-phone bedtime", "Steady wake time"] },
  { id: 8, dimension: "social", title: "Commuting engineer", talent: "English speaking", personality: "Practices on the commute. Rests on weekends.", attendance: 0.72, preferredTime: "07:50", growth: "medium", startRank: "C", tone: "brief", next: ["Presentations", "Spanish speaking"] },
  { id: 9, dimension: "spiritual", title: "Lunch-break designer", talent: "Nature sketching", personality: "One sketch in the park every lunch break.", attendance: 0.85, preferredTime: "12:30", growth: "medium", startRank: "C", tone: "gentle", next: ["Watercolor", "Mindful walks"] },
  { id: 10, dimension: "social", title: "Delivery rider between orders", talent: "Korean conversation", personality: "Practices while waiting for orders.", attendance: 0.68, preferredTime: "14:00", growth: "medium", startRank: "E", tone: "firedUp", next: ["Japanese conversation", "Vietnamese conversation"] },
  { id: 11, dimension: "spiritual", title: "Grad student, gone at exams", talent: "Journaling", personality: "Always slows down during exams.", attendance: 0.62, preferredTime: "20:00", growth: "fast", startRank: "D", tone: "brief", next: ["Meditation", "Gratitude letters"] },
  { id: 12, dimension: "social", title: "Chef who writes after closing", talent: "Letters to friends", personality: "Writes to one friend every night after closing.", attendance: 0.66, preferredTime: "00:30", growth: "medium", startRank: "E", tone: "firedUp", next: ["Cooking for neighbors", "Calls with old friends"] },
  { id: 13, dimension: "sleep", title: "Accountant, busy at month-end", talent: "Steady bedtime", personality: "Busy at month-end, but bed by 23:30 anyway.", attendance: 0.7, preferredTime: "23:30", growth: "fast", startRank: "E", tone: "gentle", next: ["Steady wake time", "No caffeine after 2 p.m."] },
  { id: 14, dimension: "mental", title: "Student who can't stop drawing", talent: "Digital illustration", personality: "Long sessions, then a few days off.", attendance: 0.58, preferredTime: "23:00", growth: "medium", startRank: "D", tone: "brief", next: ["Animation", "Comics"] },
  { id: 15, dimension: "mental", title: "Teacher, busiest on school breaks", talent: "Japanese", personality: "Practices most during school breaks.", attendance: 0.78, preferredTime: "20:30", growth: "medium", startRank: "D", tone: "gentle", next: ["Japanese reading", "Spanish"] },
  { id: 16, dimension: "sleep", title: "Traveling salesperson", talent: "Bedtime on the road", personality: "Same bedtime in every city.", attendance: 0.6, preferredTime: "23:00", growth: "medium", startRank: "E", tone: "firedUp", next: ["Same wake time on the road", "Evening walk wind-down"] },
  { id: 17, dimension: "physical", title: "Freelancer with a steady routine", talent: "Running", personality: "Runs before work. Keeps a steady routine.", attendance: 0.88, preferredTime: "07:00", growth: "medium", startRank: "C", tone: "brief", next: ["Trail running", "Strength training"] },
  { id: 18, dimension: "spiritual", title: "Retired uncle, 4 p.m. sharp", talent: "Erhu", personality: "Practices every afternoon at the same time.", attendance: 0.95, preferredTime: "16:00", growth: "slow", startRank: "C", tone: "gentle", next: ["Pipa", "Guqin"] },
  { id: 19, dimension: "spiritual", title: "Weekend-only office worker", talent: "Singing", personality: "Has real time only on weekends.", attendance: 0.64, preferredTime: "21:00", growth: "medium", startRank: "E", tone: "firedUp", next: ["Choir", "Ukulele"] },
  { id: 20, dimension: "mental", title: "CS student before contests", talent: "Algorithms", personality: "Sprints before contests.", attendance: 0.74, preferredTime: "22:00", growth: "medium", startRank: "D", tone: "brief", next: ["Machine learning", "Math olympiad problems"] },
  { id: 21, dimension: "physical", title: "Hairdresser on days off", talent: "Climbing", personality: "Climbs most on salon days off.", attendance: 0.67, preferredTime: "10:00", growth: "medium", startRank: "D", tone: "gentle", next: ["Bouldering", "Yoga"] },
  { id: 22, dimension: "social", title: "Chess fan, one game a day", talent: "Chess club games", personality: "Plays one game a day, at the club or online.", attendance: 0.92, preferredTime: "12:45", growth: "slow", startRank: "B", tone: "brief", next: ["Go club games", "Teaching kids chess"] },
  { id: 23, dimension: "physical", title: "Dancer before showtime", talent: "Street dance", personality: "Sprints before shows.", attendance: 0.7, preferredTime: "19:00", growth: "fast", startRank: "D", tone: "firedUp", next: ["Contemporary dance", "Choreography"] },
  { id: 24, dimension: "sleep", title: "Taxi driver between rides", talent: "Day sleep", personality: "Drives nights, sleeps from nine in the morning.", attendance: 0.8, preferredTime: "09:00", growth: "slow", startRank: "D", tone: "gentle", next: ["Dark-room routine", "Same sleep on days off"] },
  { id: 25, dimension: "spiritual", title: "Beginner at 60", talent: "Meditation", personality: "Started at 60. Very steady.", attendance: 0.9, preferredTime: "08:30", growth: "slow", startRank: "E", tone: "gentle", next: ["Qigong", "Walking meditation"] },
  { id: 26, dimension: "sleep", title: "Researcher who pauses when busy", talent: "Phone-free nights", personality: "Stops for a while when work gets busy.", attendance: 0.6, preferredTime: "22:30", growth: "medium", startRank: "D", tone: "brief", next: ["Morning light walk", "Steady wake time"] },
  { id: 27, dimension: "physical", title: "Early-shift barista", talent: "Latte art", personality: "Pours 10 cups before work.", attendance: 0.85, preferredTime: "07:00", growth: "medium", startRank: "C", tone: "firedUp", next: ["Hand-drip pouring", "Tea pouring"] },
  { id: 28, dimension: "physical", title: "Weekend woodworker", talent: "Woodworking", personality: "Works only on weekends.", attendance: 0.55, preferredTime: "14:00", growth: "slow", startRank: "D", tone: "brief", next: ["Wood carving", "Furniture building"] },
  { id: 29, dimension: "social", title: "Social worker, signing after work", talent: "Sign language", personality: "Practices after work, every day.", attendance: 0.82, preferredTime: "20:00", growth: "medium", startRank: "D", tone: "gentle", next: ["Sign language interpreting", "Active listening"] },
  { id: 30, dimension: "social", title: "Magic club student", talent: "Magic", personality: "Very active in the club during the semester.", attendance: 0.72, preferredTime: "16:30", growth: "fast", startRank: "E", tone: "firedUp", next: ["Stage magic", "Teaching magic to kids"] },
]);

// Companion event definitions (copy sheet part 3). kind: down | up | growth | global | none.
// multiplier: attendance multiplier. days: [min, max] duration.
export const EVENTS = Object.freeze({
  E01: { kind: 'down', multiplier: 0.2, days: [3, 7] },
  E02: { kind: 'down', multiplier: 0.4, days: [3, 10] },
  E03: { kind: 'down', multiplier: 0.3, days: [5, 14] },
  E04: { kind: 'down', multiplier: 0.2, days: [5, 10] },
  E05: { kind: 'down', multiplier: 0.4, days: [7, 14] },
  E06: { kind: 'down', multiplier: 0.5, days: [5, 14] },
  E07: { kind: 'up', multiplier: 1.3, days: [7, 14] },
  E08: { kind: 'up', multiplier: 1.2, days: [14, 14], growthBoost: true },
  E09: { kind: 'up', multiplier: 1.2, days: [7, 7] },
  E10: { kind: 'growth', multiplier: 1, days: [14, 14], growthPaused: true },
  E11: { kind: 'growth', multiplier: 1, days: [1, 1] },
  E12: { kind: 'growth', multiplier: 1, days: [1, 1] },
  E13: { kind: 'growth', multiplier: 1, days: [1, 1] },
  E14: { kind: 'global', multiplier: 0.7, days: [3, 3] },
  E15: { kind: 'global', multiplier: 0.8, days: [1, 1] },
  E16: { kind: 'none' },
  E17: { kind: 'none' },
  E18: { kind: 'growth', multiplier: 1, days: [1, 1] },
});

/** The name of a companion's talent number index (0: the first one, 1 and 2: the next ones). */
export function talentName(c, index = 0) {
  if (!c) return '';
  return index ? c.next[index - 1] : c.talent;
}
