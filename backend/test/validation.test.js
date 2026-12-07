import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMatch } from '../src/validation.js';

const base = { homeTeam: 'Vasas', awayTeam: 'Békéscsaba', startsAt: '2026-12-07T18:00', venue: 'Budapest' };
test('tervezett mérkőzés', () => assert.equal(validateMatch({ ...base, status: 'scheduled' }).sets.length, 0));
test('szabályos ötjátszmás eredmény', () => {
  const sets = [{ home: 25, away: 20 }, { home: 20, away: 25 }, { home: 25, away: 23 }, { home: 20, away: 25 }, { home: 15, away: 13 }];
  assert.equal(validateMatch({ ...base, status: 'finished', sets }).sets.length, 5);
});
test('túl korán véget érő eredmény elutasítva', () => {
  const sets = [{ home: 25, away: 20 }, { home: 25, away: 20 }, { home: 25, away: 20 }, { home: 25, away: 20 }];
  assert.throws(() => validateMatch({ ...base, status: 'finished', sets }), /véget ér/);
});
test('kétpontos különbség szükséges', () => {
  const sets = [{ home: 25, away: 24 }, { home: 25, away: 20 }, { home: 25, away: 20 }];
  assert.throws(() => validateMatch({ ...base, status: 'finished', sets }), /kétpontos/);
});
test('a játszma a szükséges pontnál véget ér', () => {
  const sets = [{ home: 26, away: 20 }, { home: 25, away: 20 }, { home: 25, away: 20 }];
  assert.throws(() => validateMatch({ ...base, status: 'finished', sets }), /pontosan/);
});
