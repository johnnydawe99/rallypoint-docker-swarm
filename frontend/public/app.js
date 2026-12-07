const $ = selector => document.querySelector(selector);
const state = { matches: [], filter: 'all', search: '', editId: null };

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function dateLabel(value) {
  return new Intl.DateTimeFormat('hu-HU', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

function localInputDate(value) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function setRow(index, set = {}) {
  const row = document.createElement('div');
  row.className = 'set-row';
  row.innerHTML = `<span>${index + 1}. játszma</span><input aria-label="${index + 1}. játszma hazai pont" type="number" min="0" max="99" required value="${set.home ?? ''}"><span class="dash">—</span><input aria-label="${index + 1}. játszma vendég pont" type="number" min="0" max="99" required value="${set.away ?? ''}">${index >= 3 ? '<button class="icon-button remove-set" type="button" aria-label="Játszma törlése">×</button>' : ''}`;
  return row;
}

function renderSetRows(sets = [{}, {}, {}]) {
  $('#sets-list').replaceChildren(...sets.map((set, index) => setRow(index, set)));
  $('#add-set').disabled = sets.length >= 5;
  $('#sets-list').querySelectorAll('input').forEach(input => { input.disabled = $('#sets-panel').hidden; });
}

function setSetsVisible(visible) {
  $('#sets-panel').hidden = !visible;
  $('#sets-list').querySelectorAll('input').forEach(input => { input.disabled = !visible; });
}

function message(text, success = false) {
  const element = $('#form-message');
  element.textContent = text;
  element.classList.toggle('success', success);
  element.hidden = !text;
}

function render() {
  $('#stat-total').textContent = state.matches.length;
  $('#stat-finished').textContent = state.matches.filter(match => match.status === 'finished').length;
  $('#stat-upcoming').textContent = state.matches.filter(match => match.status === 'scheduled').length;
  const matches = state.matches.filter(match => (state.filter === 'all' || match.status === state.filter) && `${match.homeTeam} ${match.awayTeam}`.toLocaleLowerCase('hu').includes(state.search));
  const list = $('#match-list');
  if (!matches.length) {
    list.innerHTML = `<div class="empty"><strong>${state.matches.length ? 'Nincs találat' : 'Még nincs mérkőzés'}</strong>${state.matches.length ? 'Próbálj másik szűrőt vagy keresést.' : 'Add hozzá az első mérkőzést az alábbi űrlapon.'}</div>`;
    return;
  }
  list.innerHTML = matches.map(match => {
    const finished = match.status === 'finished';
    const homeWins = match.sets.filter(set => set.home > set.away).length;
    const awayWins = match.sets.length - homeWins;
    const sets = finished ? match.sets.map(set => `${set.home}:${set.away}`).join(' · ') : '';
    return `<article class="match-card"><div class="match-meta"><strong>${escapeHtml(dateLabel(match.startsAt))}</strong>${escapeHtml(match.venue || 'Helyszín nincs megadva')}</div><div class="teams"><div class="team-line ${finished && homeWins > awayWins ? 'winner' : ''}"><span>${escapeHtml(match.homeTeam)}</span>${finished && homeWins > awayWins ? '<span class="win-mark">●</span>' : ''}</div><div class="team-line ${finished && awayWins > homeWins ? 'winner' : ''}"><span>${escapeHtml(match.awayTeam)}</span>${finished && awayWins > homeWins ? '<span class="win-mark">●</span>' : ''}</div></div><div class="score">${finished ? `<strong>${homeWins} : ${awayWins}</strong><div class="sets-summary">${escapeHtml(sets)}</div>` : '<span class="badge scheduled">TERVEZETT</span>'}</div><div class="match-actions"><button class="icon-button" type="button" data-action="edit" data-id="${match.id}" title="Szerkesztés" aria-label="Szerkesztés">✎</button><button class="icon-button delete" type="button" data-action="delete" data-id="${match.id}" title="Törlés" aria-label="Törlés">×</button></div></article>`;
  }).join('');
}

async function loadMatches() {
  try {
    const response = await fetch('/api/matches', { cache: 'no-store' });
    if (!response.ok) throw new Error('Az adatok nem tölthetők be.');
    state.matches = await response.json();
    render();
  } catch (error) {
    $('#match-list').innerHTML = `<div class="empty"><strong>Kapcsolódási hiba</strong>${escapeHtml(error.message)}</div>`;
  }
}

function resetForm() {
  $('#match-form').reset();
  state.editId = null;
  $('#form-heading').textContent = 'Új mérkőzés';
  $('#submit-button').textContent = 'Mérkőzés mentése →';
  $('#cancel-edit').hidden = true;
  setSetsVisible(false);
  renderSetRows();
  message('');
}

function readForm() {
  const form = $('#match-form');
  const status = new FormData(form).get('status');
  const sets = status === 'finished' ? [...$('#sets-list').children].map(row => {
    const [home, away] = row.querySelectorAll('input');
    return { home: Number(home.value), away: Number(away.value) };
  }) : [];
  return {
    homeTeam: form.elements.homeTeam.value.trim(),
    awayTeam: form.elements.awayTeam.value.trim(),
    venue: form.elements.venue.value.trim(),
    startsAt: new Date(form.elements.startsAt.value).toISOString(),
    status, sets
  };
}

$('#match-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('#submit-button');
  button.disabled = true;
  try {
    const response = await fetch(state.editId ? `/api/matches/${state.editId}` : '/api/matches', {
      method: state.editId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(readForm())
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'A mentés nem sikerült.');
    resetForm();
    await loadMatches();
    message('A mérkőzés sikeresen mentve.', true);
    $('#merkozesek').scrollIntoView({ behavior: 'smooth' });
  } catch (error) { message(error.message); }
  finally { button.disabled = false; }
});

document.querySelectorAll('input[name="status"]').forEach(radio => radio.addEventListener('change', () => {
  setSetsVisible(radio.value === 'finished' && radio.checked);
}));
$('#add-set').addEventListener('click', () => {
  const count = $('#sets-list').children.length;
  if (count < 5) { $('#sets-list').append(setRow(count)); $('#add-set').disabled = count + 1 >= 5; }
});
$('#sets-list').addEventListener('click', event => {
  if (event.target.closest('.remove-set')) renderSetRows([...$('#sets-list').children].filter(row => row !== event.target.closest('.set-row')).map(row => {
    const [home, away] = row.querySelectorAll('input');
    return { home: home.value, away: away.value };
  }));
});
$('#cancel-edit').addEventListener('click', resetForm);
$('#refresh-button').addEventListener('click', loadMatches);
$('#search').addEventListener('input', event => { state.search = event.target.value.toLocaleLowerCase('hu'); render(); });
document.querySelectorAll('.tab').forEach(button => button.addEventListener('click', () => {
  state.filter = button.dataset.filter;
  document.querySelectorAll('.tab').forEach(tab => tab.classList.toggle('selected', tab === button));
  render();
}));
$('#match-list').addEventListener('click', async event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const match = state.matches.find(item => String(item.id) === button.dataset.id);
  if (!match) return;
  if (button.dataset.action === 'delete') {
    if (!confirm(`Biztosan törlöd ezt a mérkőzést?\n${match.homeTeam} – ${match.awayTeam}`)) return;
    try {
      const response = await fetch(`/api/matches/${match.id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('A törlés nem sikerült.');
      await loadMatches();
    } catch (error) { alert(error.message); }
    return;
  }
  state.editId = match.id;
  const form = $('#match-form');
  form.elements.homeTeam.value = match.homeTeam;
  form.elements.awayTeam.value = match.awayTeam;
  form.elements.venue.value = match.venue;
  form.elements.startsAt.value = localInputDate(match.startsAt);
  form.querySelector(`[name="status"][value="${match.status}"]`).checked = true;
  setSetsVisible(match.status === 'finished');
  renderSetRows(match.status === 'finished' ? match.sets : undefined);
  $('#form-heading').textContent = 'Mérkőzés szerkesztése';
  $('#submit-button').textContent = 'Változtatások mentése →';
  $('#cancel-edit').hidden = false;
  message('');
  $('#uj-merkozes').scrollIntoView({ behavior: 'smooth' });
});

renderSetRows();
setSetsVisible(false);
loadMatches();
