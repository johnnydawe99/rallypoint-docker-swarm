const clean = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit + 1) : '';

export class ValidationError extends Error {
  constructor(message) { super(message); this.status = 400; }
}

export function validateMatch(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ValidationError('Érvénytelen mérkőzésadat.');
  const homeTeam = clean(input.homeTeam, 80);
  const awayTeam = clean(input.awayTeam, 80);
  const venue = clean(input.venue, 120);
  const startsAt = clean(input.startsAt, 40);
  if (!homeTeam || homeTeam.length > 80 || !awayTeam || awayTeam.length > 80) throw new ValidationError('Mindkét csapat neve kötelező (legfeljebb 80 karakter).');
  if (homeTeam.toLocaleLowerCase('hu') === awayTeam.toLocaleLowerCase('hu')) throw new ValidationError('A két csapat neve nem lehet azonos.');
  if (venue.length > 120) throw new ValidationError('A helyszín legfeljebb 120 karakter lehet.');
  if (!startsAt || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(startsAt) || Number.isNaN(Date.parse(startsAt))) throw new ValidationError('Érvényes kezdési időpont szükséges.');
  const status = input.status;
  if (!['scheduled', 'finished'].includes(status)) throw new ValidationError('A mérkőzés állapota hibás.');
  const sets = input.sets ?? [];
  if (!Array.isArray(sets)) throw new ValidationError('A játszmák formátuma hibás.');
  if (status === 'scheduled') {
    if (sets.length) throw new ValidationError('Tervezett mérkőzéshez nem adható meg eredmény.');
    return { homeTeam, awayTeam, venue, startsAt, status, sets: [] };
  }
  if (sets.length < 3 || sets.length > 5) throw new ValidationError('A befejezett mérkőzés 3–5 játszmából áll.');
  let homeWins = 0;
  let awayWins = 0;
  const normalized = sets.map((set, index) => {
    if (!set || !Number.isInteger(set.home) || !Number.isInteger(set.away) || set.home < 0 || set.away < 0 || set.home > 99 || set.away > 99) throw new ValidationError(`${index + 1}. játszma: 0–99 közötti egész pontszámok szükségesek.`);
    const target = index === 4 ? 15 : 25;
    const winnerScore = Math.max(set.home, set.away);
    const loserScore = Math.min(set.home, set.away);
    if (winnerScore !== Math.max(target, loserScore + 2)) throw new ValidationError(`${index + 1}. játszma: legalább ${target} pont és pontosan a győzelemhez szükséges kétpontos különbség kell.`);
    if (homeWins === 3 || awayWins === 3) throw new ValidationError('A mérkőzés a harmadik nyert játszmánál véget ér.');
    if (set.home > set.away) homeWins++;
    else awayWins++;
    return { home: set.home, away: set.away };
  });
  if (Math.max(homeWins, awayWins) !== 3) throw new ValidationError('A győztesnek három játszmát kell nyernie.');
  return { homeTeam, awayTeam, venue, startsAt, status, sets: normalized };
}
