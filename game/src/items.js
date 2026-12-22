// Six original harbor items, dealt by race position: leaders draw defence,
// the back of the pack draws comebacks, so nobody is out of the race.

export const ITEMS = {
  gust: {
    name: 'GUST ORB', hint: 'E — BOOST',
    blurb: 'A pocket of harbor wind: instant boost.',
    icon: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="15" fill="#37e0ff"/><path d="M14 24a10 10 0 0 1 17-7M34 24a10 10 0 0 1-17 7" stroke="#0d4a5f" stroke-width="4" fill="none" stroke-linecap="round"/></svg>',
  },
  shield: {
    name: 'BUBBLE SHIELD', hint: 'E — SHIELD UP',
    blurb: 'A soap bubble that eats one hit.',
    icon: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="rgba(127,227,255,.45)" stroke="#bdf1ff" stroke-width="3"/><circle cx="17" cy="16" r="5" fill="#ffffff"/></svg>',
  },
  anchor: {
    name: 'ANCHOR DROP', hint: 'E — DROP ANCHOR',
    blurb: 'Drop a harbor anchor for whoever follows.',
    icon: '<svg viewBox="0 0 48 48"><g stroke="#dfe9f2" stroke-width="4.5" fill="none" stroke-linecap="round"><circle cx="24" cy="9" r="4.5"/><path d="M24 14v26M13 20h22M8 31c1 8 8 12 16 12s15-4 16-12"/></g><path d="M8 31l-2-8 9 3M40 31l2-8-9 3" fill="#dfe9f2"/></svg>',
  },
  gull: {
    name: 'SEAGULL SCOUT', hint: 'E — SEND GULL',
    blurb: 'A gull harasses the racer just ahead.',
    icon: '<svg viewBox="0 0 48 48"><path d="M4 20c8-9 16-10 20-2 4-8 12-7 20 2-8-3-14-2-20 4-6-6-12-7-20-4z" fill="#fdfbf4"/><circle cx="24" cy="27" r="6" fill="#fdfbf4"/><path d="M29 27l9 3-9 3z" fill="#ffb84d"/></svg>',
  },
  tide: {
    name: 'TIDE SURGE', hint: 'E — SURGE!',
    blurb: 'The whole tide pushes you: long comeback boost.',
    icon: '<svg viewBox="0 0 48 48"><path d="M6 34c6-14 16-20 26-18-6 2-9 6-9 11 6-5 13-4 19 2-10 8-24 10-36 5z" fill="#2ec4b6"/><path d="M6 41c8-4 24-4 36 0" stroke="#bdf1ff" stroke-width="4" fill="none" stroke-linecap="round"/></svg>',
  },
  magnet: {
    name: 'MAGNET SAIL', hint: 'E — RAISE SAIL',
    blurb: 'Draws sun tokens in and lifts top speed.',
    icon: '<svg viewBox="0 0 48 48"><path d="M24 4v34" stroke="#dfe9f2" stroke-width="4"/><path d="M24 6l16 26H24z" fill="#ffd98a"/><path d="M22 12L10 32h12z" fill="#ff6fb5"/></svg>',
  },
};

// Position-weighted deal. Position 1..8, returns an item key.
export function rollItem(position, rand = Math.random) {
  const table = position <= 2
    ? [['shield', 4], ['anchor', 3], ['gust', 2], ['magnet', 1]]
    : position <= 5
      ? [['gust', 3], ['shield', 2], ['anchor', 2], ['gull', 2], ['magnet', 2]]
      : [['tide', 4], ['gust', 3], ['gull', 3], ['magnet', 2], ['shield', 1]];
  const total = table.reduce((sum, [, w]) => sum + w, 0);
  let roll = rand() * total;
  for (const [key, w] of table) {
    roll -= w;
    if (roll <= 0) return key;
  }
  return 'gust';
}
