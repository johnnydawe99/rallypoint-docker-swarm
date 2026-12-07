import fs from 'node:fs';
import pg from 'pg';

const password = process.env.DB_PASSWORD_FILE
  ? fs.readFileSync(process.env.DB_PASSWORD_FILE, 'utf8').trim()
  : process.env.DB_PASSWORD;

export const pool = new pg.Pool({
  host: process.env.DB_HOST || 'db',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'volley',
  database: process.env.DB_NAME || 'volley',
  password,
  max: 10,
  connectionTimeoutMillis: 3000
});

export async function initializeDatabase() {
  const sql = `CREATE TABLE IF NOT EXISTS matches (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    home_team VARCHAR(80) NOT NULL,
    away_team VARCHAR(80) NOT NULL,
    venue VARCHAR(120) NOT NULL DEFAULT '',
    starts_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(16) NOT NULL CHECK (status IN ('scheduled', 'finished')),
    sets JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  for (let attempt = 1; attempt <= 30; attempt++) {
    try { await pool.query(sql); return; }
    catch (error) {
      if (attempt === 30) throw error;
      console.warn(`Adatbázis még nem elérhető (${attempt}/30): ${error.message}`);
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
}

const columns = `id, home_team AS "homeTeam", away_team AS "awayTeam", venue,
  starts_at AS "startsAt", status, sets, created_at AS "createdAt"`;

export async function listMatches() {
  const result = await pool.query(`SELECT ${columns} FROM matches ORDER BY starts_at DESC, id DESC LIMIT 500`);
  return result.rows;
}

export async function createMatch(match) {
  const result = await pool.query(`INSERT INTO matches (home_team, away_team, venue, starts_at, status, sets)
    VALUES ($1, $2, $3, $4, $5, $6::jsonb) RETURNING ${columns}`,
    [match.homeTeam, match.awayTeam, match.venue, match.startsAt, match.status, JSON.stringify(match.sets)]);
  return result.rows[0];
}

export async function updateMatch(id, match) {
  const result = await pool.query(`UPDATE matches SET home_team=$2, away_team=$3, venue=$4,
    starts_at=$5, status=$6, sets=$7::jsonb WHERE id=$1 RETURNING ${columns}`,
    [id, match.homeTeam, match.awayTeam, match.venue, match.startsAt, match.status, JSON.stringify(match.sets)]);
  return result.rows[0];
}

export async function deleteMatch(id) {
  const result = await pool.query('DELETE FROM matches WHERE id=$1', [id]);
  return result.rowCount > 0;
}
