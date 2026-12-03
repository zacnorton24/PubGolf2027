// Live scoring: sign-in, leaderboard, and the referee's scorecard.
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const LIFELINE_STROKES = 5;

const state = {
  session: null,
  isReferee: false,
  teams: [],
  players: [],
  scores: new Map(),   // "playerId:hole" -> { player_id, hole, strokes, penalties }
  hole: 1,
  channel: null,
};

const $ = (id) => document.getElementById(id);
const scoreKey = (playerId, hole) => `${playerId}:${hole}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ── SIGN IN ── */

let loginRole = 'player';

document.querySelectorAll('.role-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    loginRole = btn.dataset.role;
    document.querySelectorAll('.role-btn').forEach((b) => b.classList.toggle('active', b === btn));
    $('login-password').focus();
  });
});

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const submit = $('login-submit');
  submit.disabled = true;
  $('login-error').textContent = '';
  const { error } = await sb.auth.signInWithPassword({
    email: loginRole === 'referee' ? REFEREE_EMAIL : PLAYER_EMAIL,
    password: $('login-password').value,
  });
  submit.disabled = false;
  if (error) $('login-error').textContent = 'Wrong password — try again.';
  else $('login-password').value = '';
});

$('sign-out').addEventListener('click', () => sb.auth.signOut());

sb.auth.onAuthStateChange((_event, session) => {
  // Defer: calling Supabase inside this callback can deadlock the auth lock.
  setTimeout(() => onSession(session), 0);
});

async function onSession(session) {
  const wasSignedIn = !!state.session;
  state.session = session;
  $('login-screen').hidden = !!session;
  $('app').hidden = !session;

  if (!session) {
    state.isReferee = false;
    if (state.channel) { sb.removeChannel(state.channel); state.channel = null; }
    return;
  }

  const { data } = await sb.from('referees').select('email').maybeSingle();
  state.isReferee = !!data;
  $('session-role').textContent = state.isReferee ? '⚖️ Signed in as Referee' : '🏌️ Signed in as Player';
  $('scorecard-tab').hidden = !state.isReferee;
  if (!state.isReferee && $('tab-scorecard').classList.contains('active')) {
    showTab('leaderboard', document.querySelector('.nav-tab'));
  }

  if (!wasSignedIn) {
    await loadAll();
    subscribe();
  }
}

/* ── DATA ── */

async function loadAll() {
  const [t, p, s] = await Promise.all([
    sb.from('teams').select('*').order('id'),
    sb.from('players').select('*').order('team_id').order('sort'),
    sb.from('scores').select('*'),
  ]);
  if (t.error || p.error || s.error) {
    $('leaderboard').innerHTML = '<div class="empty error">Couldn\'t reach the scoreboard. Check your connection and refresh.</div>';
    return;
  }
  state.teams = t.data;
  state.players = p.data;
  state.scores = new Map(s.data.map((r) => [scoreKey(r.player_id, r.hole), r]));
  renderAll();
}

function subscribe() {
  state.channel = sb.channel('pub-golf-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'scores' }, ({ eventType, new: row, old }) => {
      const k = eventType === 'DELETE' ? scoreKey(old.player_id, old.hole) : scoreKey(row.player_id, row.hole);
      if (pendingSaves.has(k)) return; // local edit in flight wins
      if (eventType === 'DELETE') state.scores.delete(k);
      else state.scores.set(k, row);
      renderAll();
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'teams' }, ({ new: row }) => {
      state.teams = state.teams.map((t) => (t.id === row.id ? row : t));
      renderAll();
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'players' }, ({ new: row }) => {
      state.players = state.players.map((p) => (p.id === row.id ? row : p));
      renderAll();
    })
    .subscribe((status) => {
      $('live-pill').classList.toggle('off', status !== 'SUBSCRIBED');
      $('live-pill').textContent = status === 'SUBSCRIBED' ? '● Live' : '○ Reconnecting';
      if (status === 'SUBSCRIBED') loadAll(); // catch anything missed while disconnected
    });
}

/* ── SCORING ── */

const playersOf = (teamId) => state.players.filter((p) => p.team_id === teamId);
const scoreOf = (playerId, hole) => state.scores.get(scoreKey(playerId, hole));
const pointsOf = (s) => (s ? s.strokes + s.penalties : 0);

function teamHoleTotal(teamId, hole) {
  const rows = playersOf(teamId).map((p) => scoreOf(p.id, hole)).filter(Boolean);
  return rows.length ? rows.reduce((sum, r) => sum + pointsOf(r), 0) : null;
}

function teamSummary(team) {
  let total = 0;
  let played = 0;
  for (let h = 1; h <= 9; h++) {
    const t = teamHoleTotal(team.id, h);
    if (t !== null) { total += t; played++; }
  }
  if (team.lifeline_used) total -= LIFELINE_STROKES;
  return { team, total, played };
}

function standings() {
  const rows = state.teams.map(teamSummary);
  const live = rows.filter((r) => !r.team.disqualified).sort((a, b) => a.total - b.total || b.played - a.played);
  const dq = rows.filter((r) => r.team.disqualified);
  let rank = 0;
  live.forEach((r, i) => {
    if (i === 0 || r.total !== live[i - 1].total) rank = i + 1;
    r.rank = rank;
  });
  return [...live, ...dq];
}

const teamNames = (teamId) => playersOf(teamId).map((p) => esc(p.name)).join(' & ');

/* ── RENDER ── */

function renderAll() {
  renderLeaderboard();
  renderHoleTable();
  renderTeams();
  if (state.isReferee) renderScorecard();
}

function renderLeaderboard() {
  const rows = standings();
  if (!rows.length) { $('leaderboard').innerHTML = '<div class="empty">No teams yet.</div>'; return; }
  const anyScores = rows.some((r) => r.played > 0);
  $('leaderboard').innerHTML = rows.map((r) => {
    const dq = r.team.disqualified;
    const leader = anyScores && !dq && r.rank === 1;
    return `
      <div class="lb-row${leader ? ' leader' : ''}${dq ? ' dq' : ''}">
        <div class="lb-rank">${dq ? '–' : r.rank}</div>
        <div class="lb-team">
          <div class="lb-names">${teamNames(r.team.id)}</div>
          <div class="lb-meta">Team ${r.team.id} · ${r.played ? `Thru ${r.played}` : 'Not started'}${r.team.lifeline_used ? '<span class="lb-tag lifeline">Lifeline −5</span>' : ''}${dq ? '<span class="lb-tag dq">DQ</span>' : ''}</div>
        </div>
        <div class="lb-total">${dq ? 'DQ' : r.total}</div>
      </div>`;
  }).join('');
}

function renderHoleTable() {
  const head = `<tr><th>Team</th>${[1,2,3,4,5,6,7,8,9].map((h) => `<th>${h}</th>`).join('')}<th>Tot</th></tr>`;
  const body = standings().map((r) => {
    const cells = [1,2,3,4,5,6,7,8,9].map((h) => {
      const t = teamHoleTotal(r.team.id, h);
      return t === null ? '<td class="blank">·</td>' : `<td>${t}</td>`;
    }).join('');
    return `<tr><td>${teamNames(r.team.id)}</td>${cells}<td class="tot">${r.team.disqualified ? 'DQ' : r.total}</td></tr>`;
  }).join('');
  $('hole-table').innerHTML = head + body;
}

function renderTeams() {
  $('teams-grid').innerHTML = state.teams.map((t) => {
    const names = playersOf(t.id).map((p) => `<span${p.name === 'TBD' ? ' class="tbd"' : ''}>${esc(p.name)}</span>`);
    return `<div class="team-card"><div class="team-number">Team ${t.id}</div><div class="team-names">${names.join('<div class="team-amp">&</div>')}</div></div>`;
  }).join('');
}

function holeIsDone(hole) {
  const active = state.teams.filter((t) => !t.disqualified).flatMap((t) => playersOf(t.id));
  return active.length > 0 && active.every((p) => scoreOf(p.id, hole));
}

function renderScorecard() {
  $('hole-picker').innerHTML = [1,2,3,4,5,6,7,8,9].map((h) =>
    `<button class="hole-chip${h === state.hole ? ' active' : ''}${holeIsDone(h) ? ' done' : ''}" data-hole="${h}">${h}</button>`
  ).join('');

  const h = holes[state.hole];
  $('hole-info').className = 'hole-info' + (h.type === 'waterhole' ? ' waterhole' : h.type === 'final' ? ' final' : '');
  $('hole-info').innerHTML = `<strong>Hole ${state.hole} · ${esc(h.name)}${h.par ? ' · Par 4' : ''}</strong><br>${esc(h.rule)}<br>⚡ ${esc(h.penalty)}`;

  $('scorecard').innerHTML = state.teams.map((t) => {
    const holeTotal = teamHoleTotal(t.id, state.hole);
    const players = playersOf(t.id).map((p) => {
      const s = scoreOf(p.id, state.hole);
      return `
        <div class="sc-player">
          <button class="sc-name" data-rename="${p.id}" title="Tap to rename">${esc(p.name)}</button>
          ${stepper('Strokes', p.id, 'strokes', s ? s.strokes : 0, '')}
          ${stepper('Penalty', p.id, 'penalties', s ? s.penalties : 0, ' pen')}
        </div>`;
    }).join('');
    return `
      <div class="sc-team${t.disqualified ? ' dq' : ''}">
        <div class="sc-team-head">
          <span class="sc-team-title">Team ${t.id}</span>
          <span class="sc-team-total">This hole <strong>${holeTotal ?? '–'}</strong> · Total <strong>${teamSummary(t).total}</strong></span>
        </div>
        ${players}
        <div class="sc-toggles">
          <button class="toggle lifeline${t.lifeline_used ? ' on' : ''}" data-team="${t.id}" data-flag="lifeline_used">🏁 Lifeline −5</button>
          <button class="toggle dq${t.disqualified ? ' on' : ''}" data-team="${t.id}" data-flag="disqualified">🚫 Disqualified</button>
        </div>
      </div>`;
  }).join('');
}

function stepper(label, playerId, field, value, extraClass) {
  return `
    <div class="stepper${extraClass}">
      <span class="stepper-label">${label}</span>
      <div class="stepper-row">
        <button data-player="${playerId}" data-field="${field}" data-delta="-1" aria-label="${label} minus">−</button>
        <span class="stepper-val">${value}</span>
        <button data-player="${playerId}" data-field="${field}" data-delta="1" aria-label="${label} plus">+</button>
      </div>
    </div>`;
}

/* ── REFEREE ACTIONS ── */

const pendingSaves = new Map(); // scoreKey -> timeout id

function setSaveStatus(text, isError) {
  $('save-status').textContent = text;
  $('save-status').classList.toggle('err', !!isError);
}

function changeScore(playerId, field, delta) {
  const hole = state.hole;
  const k = scoreKey(playerId, hole);
  const cur = state.scores.get(k) || { player_id: playerId, hole, strokes: 0, penalties: 0 };
  // Waterhole rule breaks cost 2 strokes each.
  const step = field === 'penalties' && holes[hole].type === 'waterhole' ? 2 : 1;
  state.scores.set(k, { ...cur, [field]: Math.max(0, cur[field] + delta * step) });
  renderAll();

  setSaveStatus('Saving…');
  clearTimeout(pendingSaves.get(k));
  pendingSaves.set(k, setTimeout(async () => {
    const row = state.scores.get(k);
    const { error } = await sb.from('scores').upsert({
      player_id: playerId, hole, strokes: row.strokes, penalties: row.penalties, updated_at: new Date().toISOString(),
    });
    pendingSaves.delete(k);
    setSaveStatus(error ? 'Couldn\'t save — check connection' : 'Saved ✓', !!error);
  }, 400));
}

async function toggleTeamFlag(teamId, flag) {
  const team = state.teams.find((t) => t.id === teamId);
  const value = !team[flag];
  state.teams = state.teams.map((t) => (t.id === teamId ? { ...t, [flag]: value } : t));
  renderAll();
  const { error } = await sb.from('teams').update({ [flag]: value }).eq('id', teamId);
  setSaveStatus(error ? 'Couldn\'t save — check connection' : 'Saved ✓', !!error);
}

async function renamePlayer(playerId) {
  const player = state.players.find((p) => p.id === playerId);
  const name = prompt('Player name', player.name);
  if (!name || !name.trim() || name.trim() === player.name) return;
  state.players = state.players.map((p) => (p.id === playerId ? { ...p, name: name.trim() } : p));
  renderAll();
  const { error } = await sb.from('players').update({ name: name.trim() }).eq('id', playerId);
  setSaveStatus(error ? 'Couldn\'t save — check connection' : 'Saved ✓', !!error);
}

$('hole-picker').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-hole]');
  if (!chip) return;
  state.hole = Number(chip.dataset.hole);
  renderScorecard();
});

$('scorecard').addEventListener('click', (e) => {
  const step = e.target.closest('[data-delta]');
  if (step) return changeScore(Number(step.dataset.player), step.dataset.field, Number(step.dataset.delta));
  const flag = e.target.closest('[data-flag]');
  if (flag) return toggleTeamFlag(Number(flag.dataset.team), flag.dataset.flag);
  const rename = e.target.closest('[data-rename]');
  if (rename) return renamePlayer(Number(rename.dataset.rename));
});
