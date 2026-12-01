import { randomUUID } from 'crypto';
import { writeFileSync } from 'fs';

const YEAR = 2027;
const TIEBREAKER_QUESTION = 'Guess the grand total of all of this years film scores combined.';

// rank (seed) · division (bracket) · title · release date, as pasted.
const RAW = `
1	1	Avengers: Secret Wars	12/17/2027
1	2	Spider-Man: Beyond the Spider-Verse	6/18/2027
1	3	A Minecraft Movie Squared	7/23/2027
1	4	Frozen 3	11/24/2027
2	1	The Legend of Zelda	4/30/2027
2	2	Star Wars: Starfighter	5/28/2027
2	3	Star Wars Episode IV: A New Hope (50th Anniversary Re-Release)	2/19/2026
2	4	Lord of the Rings: The Hunt for Gollum	12/17/2027
3	1	How to Train your Dragon 2	6/11/2027
3	2	Narnia: The Magicians Nephew	2/12/2027
3	3	Man of Tomorrow	7/9/2027
3	4	The Bluey Movie	8/6/2027
4	1	Sonic the Hedgehog 4	3/19/2027
4	2	The Mummy: Book of the Dead	10/15/2027
4	3	Godzilla x Kong: Supernova	3/26/2027
4	4	Gatto	3/5/2027
5	1	Not Alone	4/16/2027
5	2	Demon Slayer: Infinity Castle Part 2	9/17/2027
5	3	Shrek 5	6/30/2027
5	4	Anything but Ghosts	5/7/2027
6	1	Blair Witch Project	9/24/2027
6	2	A Quiet Place Part III	7/30/2027
6	3	The Thomas Crowne Affair	3/5/2027
6	4	TMNT Mutant Mayhem Sequel	8/13/2027
7	1	Spaceballs: The New One	4/23/2027
7	2	The New Simpsons Movie	9/3/2027
7	3	The Resurrection of the Christ: Part One	5/6/2027
7	4	Paranormal Activity 8	5/21/2027
8	1	The Exorcist: Martyrs	3/12/2027
8	2	Jason	8/13/2027
8	3	Charlie vs the Chocolate Factory	11/5/2027
8	4	CoComelon: The Movie	2/19/2027
9	1	The Haunting of Hotel Transylvania	10/8/2027
9	2	Ocean's Eleven Prequel	6/25/2027
9	3	John Rambo	6/4/2027
9	4	The Conjuring: First Communion	9/10/2027
10	1	24 Jump Street	12/10/2027
10	2	Crawl 2	7/16/2027
10	3	Shiver	8/13/2027
10	4	The Beekeeper 2	1/15/2027
11	1	Karoshi	2/5/2027
11	2	Untitlted The Daniels Film	11/19/2027
11	3	Snoop	8/6/2027
11	4	The Great Beyond	10/1/2027
12	1	Children of Blood and Bone	1/15/2027
12	2	The Revenge of La Llorona	2/26/2027
12	3	Bad Fairies	5/21/2027
12	4	Ice Age: Boiling Point	2/5/2027
13	1	Panic Carefully	4/9/2027
13	2	Buds	12/22/2027
13	3	Jason Statham Stole my Bike	8/6/2027
13	4	Remain	2/5/2027
14	1	Skeletons	6/4/2027
14	2	Sleepover	10/8/2027
14	3	Treasure Island	11/11/2027
14	4	Day Drinker	3/26/2027
15	1	River	1/15/2027
15	2	Possession	6/11/2027
15	3	Monitor	4/16/2027
15	4	Slayground	1/29/2027
16	1	The Third Parent	1/22/2027
16	2	Seasons	11/12/2027
16	3	The Comeback King	2/5/2027
16	4	Animal Friends	1/22/2027
`;

// Assumed corrections, flagged to the user for confirmation:
//  - the Star Wars re-release is dated 2026 in a 2027 season (spec: dates must
//    fall in the season's year); assumed a typo for 2/19/2027
//  - "Untitlted" is a typo for "Untitled"
const TITLE_FIXES = { 'Untitlted The Daniels Film': 'Untitled The Daniels Film' };
const DATE_FIXES = { 'Star Wars Episode IV: A New Hope (50th Anniversary Re-Release)': '2/19/2027' };

const esc = (s) => s.replace(/'/g, "''");

function toIso(mdy) {
  const [m, d, y] = mdy.split('/').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new Error(`Impossible date: ${mdy}`);
  }
  if (y !== YEAR) throw new Error(`Date outside ${YEAR}: ${mdy}`);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const rows = RAW.trim().split('\n').map((line) => {
  const m = line.match(/^(\d+)\s+(\d+)\s+(.+?)\s+(\d{1,2}\/\d{1,2}\/\d{4})$/);
  if (!m) throw new Error(`Unparseable row: ${line}`);
  let [, seed, bracket, title, date] = m;
  date = DATE_FIXES[title] ?? date;
  title = TITLE_FIXES[title] ?? title;
  return { seed: +seed, bracket: +bracket, title, date: toIso(date) };
});

if (rows.length !== 64) throw new Error(`Expected 64 rows, got ${rows.length}`);
for (let b = 1; b <= 4; b++) {
  const seeds = rows.filter((r) => r.bracket === b).map((r) => r.seed).sort((a, c) => a - c);
  if (seeds.join() !== Array.from({ length: 16 }, (_, i) => i + 1).join()) {
    throw new Error(`Bracket ${b} seeds are not exactly 1-16: ${seeds.join(',')}`);
  }
}

const seasonId = randomUUID();
let sql = `-- ${YEAR} season: ${rows.length} films\n\n`;
sql += `insert into public.seasons (id, year, state, tiebreaker_question) values\n`;
sql += `  ('${seasonId}', ${YEAR}, 'setup', '${esc(TIEBREAKER_QUESTION)}');\n\n`;
sql += `insert into public.films (season_id, title, bracket, seed, release_date) values\n`;
sql += rows.map((r) => `  ('${seasonId}', '${esc(r.title)}', ${r.bracket}, ${r.seed}, '${r.date}')`).join(',\n') + ';\n';

writeFileSync('import/2027-season-import.sql', sql);
console.log(`Wrote import/2027-season-import.sql — season ${seasonId}, ${rows.length} films, all brackets seeded 1-16.`);
