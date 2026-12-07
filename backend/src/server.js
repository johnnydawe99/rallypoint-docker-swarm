import http from 'node:http';
import { pool, initializeDatabase, listMatches, createMatch, updateMatch, deleteMatch } from './db.js';
import { validateMatch } from './validation.js';

const port = Number(process.env.PORT || 3000);

function send(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  let content = '';
  for await (const chunk of request) {
    content += chunk;
    if (content.length > 65536) throw Object.assign(new Error('A kérés túl nagy.'), { status: 413 });
  }
  try { return JSON.parse(content); }
  catch { throw Object.assign(new Error('Érvénytelen JSON.'), { status: 400 }); }
}

await initializeDatabase();
const server = http.createServer(async (request, response) => {
  try {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (request.method === 'GET' && path === '/health') {
      await pool.query('SELECT 1');
      return send(response, 200, { status: 'ok' });
    }
    if (request.method === 'GET' && path === '/api/matches') return send(response, 200, await listMatches());
    if (request.method === 'POST' && path === '/api/matches') {
      const match = validateMatch(await readJson(request));
      return send(response, 201, await createMatch(match));
    }
    const idMatch = path.match(/^\/api\/matches\/([1-9]\d*)$/);
    if (idMatch && request.method === 'PUT') {
      const match = validateMatch(await readJson(request));
      const updated = await updateMatch(idMatch[1], match);
      return send(response, updated ? 200 : 404, updated || { error: 'A mérkőzés nem található.' });
    }
    if (idMatch && request.method === 'DELETE') {
      const deleted = await deleteMatch(idMatch[1]);
      return send(response, deleted ? 200 : 404, deleted ? { success: true } : { error: 'A mérkőzés nem található.' });
    }
    return send(response, 404, { error: 'Az útvonal nem található.' });
  } catch (error) {
    if (error.status) {
      return send(response, error.status || 400, { error: error.message });
    }
    console.error(error);
    return send(response, 500, { error: 'Belső szerverhiba.' });
  }
});
server.listen(port, '0.0.0.0', () => console.log(`API: ${port}`));
