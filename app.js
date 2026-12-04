// Live scoring: sign-in, course, leaderboard, the referee's scorecard, and team management.
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const LIFELINE_STROKES = 5;
const DQ_STROKES = 50;
const FLAGS_FROM_HOLE = 7; // Lifeline / DQ only available on holes 7-9

const state = {
  session: null,
  isReferee: false,
  teams: [],
  players: [],
  holes: [],
  notes: new Map(),       // hole -> referee-only note
  scores: new Map(),      // "playerId:hole" -> { player_id, hole, strokes, penalties }
  teamScores: new Map(),  // "teamId:hole" -> { team_id, hole, strokes }
  hole: 1,
  editingHole: false,
  trackPlayer: null,      // player id shown on the Tracking tab, or null for all teams
  channel: null,
};

const $ = (id) => document.getElementById(id);
const scoreKey = (playerId, hole) => `${playerId}:${hole}`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HOLE_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const SAVE_ERROR = 'Couldn\'t save — check connection';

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
  $('manage-tab').hidden = !state.isReferee;
  if (!state.isReferee && ($('tab-scorecard').classList.contains('active') || $('tab-manage').classList.contains('active'))) {
    showTab('leaderboard', document.querySelector('.nav-tab'));
  }

  if (!wasSignedIn) {
    await loadAll();
    subscribe();
  } else {
    renderAll();
  }
}

/* ── DATA ── */

async function loadAll() {
  const [s, ts] = await Promise.all([
    sb.from('scores').select('*'),
    sb.from('team_scores').select('*'),
    loadMeta(false),
  ]);
  if (s.error || ts.error) return showLoadError();
  state.scores = new Map(s.data.map((r) => [scoreKey(r.player_id, r.hole), r]));
  state.teamScores = new Map(ts.data.map((r) => [scoreKey(r.team_id, r.hole), r]));
  renderAll();
}

// Teams, players, holes, and notes: the things the referee edits outside the scorecard.
async function loadMeta(render = true) {
  const [t, p, h, n] = await Promise.all([
    sb.from('teams').select('*').order('id'),
    sb.from('players').select('*').order('team_id').order('sort'),
    sb.from('holes').select('*').order('number'),
    sb.from('hole_notes').select('*'),
  ]);
  if (t.error || p.error || h.error || n.error) return showLoadError();
  state.teams = t.data;
  state.players = p.data;
  state.holes = h.data;
  state.notes = new Map(n.data.map((r) => [r.hole, r.note]));
  if (render) renderAll();
}

function showLoadError() {
  $('leaderboard').innerHTML = '<div class="empty error">Couldn\'t reach the scoreboard. Check your connection and refresh.</div>';
}

let metaReloadTimer = null;
function reloadMetaSoon() {
  clearTimeout(metaReloadTimer);
  metaReloadTimer = setTimeout(() => loadMeta(), 300);
}

function subscribe() {
  state.channel = sb.channel('pub-golf-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'scores' }, ({ eventType, new: row, old }) => {
      const k = eventType === 'DELETE' ? scoreKey(old.player_id, old.hole) : scoreKey(row.player_id, row.hole);
      if (pendingSaves.has('p:' + k)) return; // local edit in flight wins
      if (eventType === 'DELETE') state.scores.delete(k);
      else state.scores.set(k, row);
      renderAll();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'team_scores' }, ({ eventType, new: row, old }) => {
      const k = eventType === 'DELETE' ? scoreKey(old.team_id, old.hole) : scoreKey(row.team_id, row.hole);
      if (pendingSaves.has('t:' + k)) return;
      if (eventType === 'DELETE') state.teamScores.delete(k);
      else state.teamScores.set(k, row);
      renderAll();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'teams' }, reloadMetaSoon)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'players' }, reloadMetaSoon)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'holes' }, reloadMetaSoon)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'hole_notes' }, reloadMetaSoon)
    .subscribe((status) => {
      $('live-pill').classList.toggle('off', status !== 'SUBSCRIBED');
      $('live-pill').textContent = status === 'SUBSCRIBED' ? '● Live' : '○ Reconnecting';
      if (status === 'SUBSCRIBED') loadAll(); // catch anything missed while disconnected
    });
}

/* ── SCORING ── */

const playersOf = (teamId) => state.players.filter((p) => p.team_id === teamId);
// The Reserve team holds players but isn't scored.
const scoredTeams = () => state.teams.filter((t) => !t.reserve);
// No score may be more than one hole ahead: scores count up to one hole past the last
// hole that has scores on every hole before it. Anything further out (a mis-tap on hole 9
// while the group is on hole 2) is ignored everywhere and can't be entered.
let openHoleMemo = { scores: null, teamScores: null, size: -1, value: 1 };
function lastOpenHole() {
  const size = state.scores.size * 1000 + state.teamScores.size;
  const m = openHoleMemo;
  if (m.scores === state.scores && m.teamScores === state.teamScores && m.size === size) return m.value;
  const holesWithScores = new Set([...state.scores.values(), ...state.teamScores.values()].map((s) => s.hole));
  let reached = 0;
  while (reached < 9 && holesWithScores.has(reached + 1)) reached++;
  openHoleMemo = { scores: state.scores, teamScores: state.teamScores, size, value: Math.min(9, reached + 1) };
  return openHoleMemo.value;
}
const holeOpen = (hole) => hole <= lastOpenHole();
const scoreOf = (playerId, hole) => (holeOpen(hole) ? state.scores.get(scoreKey(playerId, hole)) : undefined);
const teamScoreOf = (teamId, hole) => (holeOpen(hole) ? state.teamScores.get(scoreKey(teamId, hole)) : undefined);
const pointsOf = (s) => (s ? s.strokes + s.penalties : 0);
const holeByNumber = (n) => state.holes.find((h) => h.number === n);
const parText = (h) => (h && h.par ? ` · Par ${h.par}` : '');

// A player against par over the holes they've played up to thruHole: "E", "+3", "−1".
function playerToPar(playerId, thruHole = 9) {
  let diff = 0;
  let played = false;
  HOLE_NUMBERS.filter((n) => n <= thruHole).forEach((n) => {
    const s = scoreOf(playerId, n);
    const h = holeByNumber(n);
    if (s && h && h.par) { diff += pointsOf(s) - h.par; played = true; }
  });
  if (!played) return '';
  return diff === 0 ? 'E' : diff > 0 ? `+${diff}` : `−${-diff}`;
}

function teamHoleTotal(teamId, hole) {
  const rows = playersOf(teamId).map((p) => scoreOf(p.id, hole)).filter(Boolean);
  const team = teamScoreOf(teamId, hole);
  if (!rows.length && !team) return null;
  return rows.reduce((sum, r) => sum + pointsOf(r), 0) + (team ? team.strokes + (team.penalties || 0) : 0);
}

function teamSummary(team) {
  let total = 0;
  let played = 0;
  for (const h of HOLE_NUMBERS) {
    const t = teamHoleTotal(team.id, h);
    if (t !== null) { total += t; played++; }
  }
  if (team.disqualified) total += DQ_STROKES;
  if (team.lifeline_used) total -= LIFELINE_STROKES;
  return { team, total, played };
}

function standings() {
  const rows = scoredTeams().map(teamSummary).sort((a, b) => a.total - b.total || b.played - a.played);
  let rank = 0;
  rows.forEach((r, i) => {
    if (i === 0 || r.total !== rows[i - 1].total) rank = i + 1;
    r.rank = rank;
  });
  return rows;
}

// Hole 9 drink pick: the lowest-placed team within 5 strokes of the leader,
// or the 2nd-place team if nobody is that close. If the picking spot is tied,
// the referee decides ('referee'). Null until scoring starts.
const DRINK_PICK_WINDOW = 5;
function drinkPicker() {
  const rows = standings();
  if (rows.length < 2 || !rows.some((r) => r.played > 0)) return null;
  const leader = rows[0];
  const close = rows.slice(1).filter((r) => r.total - leader.total <= DRINK_PICK_WINDOW);
  const pick = close.length ? close[close.length - 1] : rows[1];
  if (rows.some((r) => r !== pick && r.total === pick.total)) return 'referee';
  return pick.team;
}

const drinkPickBanner = () => {
  const pick = drinkPicker();
  if (!pick) return '';
  const who = pick === 'referee'
    ? `<strong>Tie: ${esc(JUDGE)} decides</strong>`
    : `${teamDot(pick)}<strong>${esc(pick.name)}</strong>`;
  return `<div class="drink-pick">🍹 Hole 9 drink pick right now: ${who}</div>`;
};

const teamDot = (team) => (team.color
  ? `<span class="team-dot" style="background:${esc(team.color)}"></span>`
  : '<span class="team-dot no-color"></span>');
// Profile photo, or a blank profile picture for players without one.
const avatar = (p, extraClass = '') => p.photo_url
  ? `<img class="avatar${extraClass}" src="${esc(p.photo_url)}" alt="">`
  : `<span class="avatar avatar-blank${extraClass}" aria-hidden="true"></span>`;
const playerNames = (teamId) => playersOf(teamId).map((p) => esc(p.name)).join(', ');

/* ── RENDER ── */

function renderAll() {
  renderCourse();
  renderMap();
  renderRulesHoles();
  renderLeaderboard();
  renderIndividualBoard();
  renderHoleTable();
  renderTeams();
  renderTracking();
  if (state.isReferee) {
    renderScorecard();
    renderManage();
  }
}

function renderCourse() {
  $('holes-grid').innerHTML = state.holes.map((h) => {
    const final = h.number === 9;
    const v = venue(h);
    return `
      <div class="hole-card${final ? ' final-hole' : ''}" onclick="openModal(${h.number})">
        ${v.photo ? `
        <div class="hole-photo">
          <img src="${esc(v.photo)}" alt="${esc(v.name)}" loading="lazy">
          ${v.credit ? `<span class="hole-photo-credit">Photo: ${esc(v.credit)}</span>` : ''}
        </div>` : ''}
        <div class="hole-header">
          <span class="hole-number">Hole ${h.number}${parText(h)}</span>
          ${h.badge ? `<span class="hole-badge ${final ? 'badge-final' : 'badge-std'}">${esc(h.badge)}</span>` : ''}
        </div>
        <div class="hole-name">${esc(v.name)}</div>
        <div class="hole-address">${esc(v.address)}</div>
        ${backupLine(h) ? `<div class="hole-backup${v.backup ? ' on' : ''}">${esc(backupLine(h))}</div>` : ''}
        ${h.number === 1 ? `<div class="hole-time-row"><span class="hole-time">🏁 Tee Off ${esc(TEE_TIME)}</span></div>` : ''}
        <div class="info-label">Drink</div>
        <div class="hole-drink">🍺 ${esc(h.drink)}</div>
        ${h.rule ? `<div class="info-label">Rule</div><div class="hole-rule">${esc(h.rule)}</div>` : ''}
        ${h.number === RACE_HOLE ? raceTableHtml() : ''}
      </div>`;
  }).join('');
}

/* ── MAP ── */

let courseMap = null;
const mapLayers = { markers: new Map(), route: null, leg: null };
let mapHole = null;      // hole the map is focused on
let mapStripKey = '';    // skip rebuilding the cards when nothing about them changed

// Pin position per hole, following backups. Two holes at the same bar (e.g. 3 and 4 both
// at 300 S Summit) get nudged apart so both pins stay tappable.
function pinPoints() {
  const used = [];
  return state.holes.flatMap((h) => {
    const v = venue(h);
    if (v.lat == null || v.lng == null) return [];
    const shared = used.filter((u) => u.lat === v.lat && u.lng === v.lng).length;
    used.push({ lat: v.lat, lng: v.lng });
    return [{ h, lat: v.lat, lng: v.lng + shared * 0.00012 }];
  });
}
const pinOf = (n) => pinPoints().find((p) => p.h.number === n);

// The map opens on the furthest hole anyone has a score on.
function lastScoredHole() {
  let last = 0;
  state.scores.forEach((s) => { if (holeOpen(s.hole)) last = Math.max(last, s.hole); });
  state.teamScores.forEach((s) => { if (holeOpen(s.hole)) last = Math.max(last, s.hole); });
  return last || 1;
}

const pinIcon = (h, active) => L.divIcon({
  className: '',
  html: `<div class="map-pin${h.number === 9 ? ' final' : ''}${active ? ' active' : ''}">${h.number}</div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

function renderMap() {
  renderMapStrip();
  const pts = pinPoints();
  $('course-map').hidden = typeof L === 'undefined' || !pts.length;
  if ($('course-map').hidden) return;

  if (!courseMap) {
    courseMap = L.map('course-map', { scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(courseMap);
    courseMap.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lng])), { padding: [30, 30] });
  }

  const line = pts.map((p) => [p.lat, p.lng]);
  if (mapLayers.route) mapLayers.route.setLatLngs(line);
  else mapLayers.route = L.polyline(line, { color: '#1e4d2b', weight: 3, dashArray: '1 9', lineCap: 'round' }).addTo(courseMap);

  const seen = new Set();
  pts.forEach(({ h, lat, lng }) => {
    seen.add(h.number);
    const icon = pinIcon(h, h.number === mapHole);
    const existing = mapLayers.markers.get(h.number);
    if (existing) { existing.setLatLng([lat, lng]); existing.setIcon(icon); return; }
    const marker = L.marker([lat, lng], { icon, title: `Hole ${h.number}: ${venue(h).name}` })
      .addTo(courseMap)
      .on('click', () => focusHole(h.number, true));
    mapLayers.markers.set(h.number, marker);
  });
  mapLayers.markers.forEach((m, n) => { if (!seen.has(n)) { m.remove(); mapLayers.markers.delete(n); } });
  if (mapHole) drawLeg(mapHole);
}

// Highlights the walk from the previous hole to the focused one.
function drawLeg(n) {
  const from = pinOf(n - 1);
  const to = pinOf(n);
  const line = from && to ? [[from.lat, from.lng], [to.lat, to.lng]] : [];
  if (mapLayers.leg) mapLayers.leg.setLatLngs(line);
  else if (courseMap) mapLayers.leg = L.polyline(line, { color: '#c07830', weight: 5, dashArray: '1 10', lineCap: 'round' }).addTo(courseMap);
}

function renderMapStrip() {
  const key = JSON.stringify(state.holes.map((h) => [h.number, venue(h), backupLine(h), h.drink]));
  if (key === mapStripKey) return;
  mapStripKey = key;
  $('map-strip').innerHTML = state.holes.map((h) => {
    const v = venue(h);
    return `
    <div class="map-card${h.number === 9 ? ' final' : ''}${h.number === mapHole ? ' active' : ''}" data-map-hole="${h.number}">
      <div class="map-card-top"><span class="map-card-num">${h.number}</span>Hole ${h.number} of 9${parText(h)}</div>
      <div class="map-card-name">${esc(v.name)}</div>
      <div class="map-card-addr">${esc(v.address)}</div>
      ${backupLine(h) ? `<div class="hole-backup${v.backup ? ' on' : ''}">${esc(backupLine(h))}</div>` : ''}
      <div class="map-card-drink">🍺 ${esc(h.drink)}</div>
      <div class="map-card-actions">
        <a class="map-card-link" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(v.address)}" target="_blank" rel="noopener">Directions</a>
        <button class="map-card-link" data-details="${h.number}">Details</button>
      </div>
    </div>`;
  }).join('');
  if (mapHole) scrollStripTo(mapHole, false);
}

function scrollStripTo(n, smooth) {
  const card = document.querySelector(`.map-card[data-map-hole="${n}"]`);
  if (!card) return;
  const strip = $('map-strip');
  strip.scrollTo({ left: card.offsetLeft - (strip.clientWidth - card.clientWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
}

function focusHole(n, scrollCard) {
  const h = holeByNumber(n);
  if (!h) return;
  mapHole = n;
  if (scrollCard) scrollStripTo(n, true);
  document.querySelectorAll('.map-card').forEach((c) => c.classList.toggle('active', Number(c.dataset.mapHole) === n));
  $('map-prev').disabled = n <= 1;
  $('map-next').disabled = n >= state.holes.length;
  if (!courseMap) return;
  mapLayers.markers.forEach((m, num) => {
    const mh = holeByNumber(num);
    if (mh) m.setIcon(pinIcon(mh, num === n));
    m.setZIndexOffset(num === n ? 1000 : 0);
  });
  drawLeg(n);
  const pin = pinOf(n);
  if (pin) courseMap.flyTo([pin.lat, pin.lng], 17, { duration: 0.6 });
}

// Called by showTab: a map built while its tab was hidden has no size until now.
function onMapShown() {
  renderMap();
  requestAnimationFrame(() => {
    if (courseMap) courseMap.invalidateSize();
    focusHole(lastScoredHole(), true);
  });
}

let stripScrollTimer = null;
$('map-strip').addEventListener('scroll', () => {
  clearTimeout(stripScrollTimer);
  stripScrollTimer = setTimeout(() => {
    const strip = $('map-strip');
    const middle = strip.scrollLeft + strip.clientWidth / 2;
    let nearest = null;
    let best = Infinity;
    strip.querySelectorAll('.map-card').forEach((c) => {
      const d = Math.abs(c.offsetLeft + c.clientWidth / 2 - middle);
      if (d < best) { best = d; nearest = Number(c.dataset.mapHole); }
    });
    if (nearest && nearest !== mapHole) focusHole(nearest, false);
  }, 120);
});

$('map-strip').addEventListener('click', (e) => {
  const details = e.target.closest('[data-details]');
  if (details) return openModal(Number(details.dataset.details));
  const card = e.target.closest('[data-map-hole]');
  if (card && Number(card.dataset.mapHole) !== mapHole) focusHole(Number(card.dataset.mapHole), true);
});

$('map-prev').addEventListener('click', () => focusHole(Math.max(1, (mapHole || 1) - 1), true));
$('map-next').addEventListener('click', () => focusHole(Math.min(state.holes.length, (mapHole || 1) + 1), true));

function renderRulesHoles() {
  $('rules-holes').innerHTML = state.holes.map((h) => `
    <div class="rule-item"><div class="rule-icon">${h.number}.</div><div class="rule-text"><strong>${esc(venue(h).name)}</strong>${h.par ? ` (par ${h.par})` : ''} —${h.rule ? esc(h.rule) : 'House rules only'}${backupLine(h) ? `<br><span class="rule-backup">${esc(backupLine(h))}</span>` : ''}${h.number === RACE_HOLE ? raceTableHtml() : ''}</div></div>`
  ).join('');
}

function renderLeaderboard() {
  const rows = standings();
  if (!rows.length) { $('leaderboard').innerHTML = '<div class="empty">No teams yet.</div>'; return; }
  const anyScores = rows.some((r) => r.played > 0);
  $('leaderboard').innerHTML = drinkPickBanner() + rows.map((r) => {
    const leader = anyScores && r.rank === 1;
    return `
      <div class="lb-row${leader ? ' leader' : ''}${r.team.disqualified ? ' dq' : ''}">
        <div class="lb-rank">${r.rank}</div>
        <div class="lb-team">
          <div class="lb-names">${teamDot(r.team)}${esc(r.team.name)}</div>
          <div class="lb-meta">${playerNames(r.team.id)} · ${r.played ? `Thru ${r.played}` : 'Not started'}${r.team.lifeline_used ? '<span class="lb-tag lifeline">Lifeline −5</span>' : ''}${r.team.disqualified ? '<span class="lb-tag dq">DQ +50</span>' : ''}</div>
        </div>
        <div class="lb-total">${r.total}</div>
      </div>`;
  }).join('');
}

/* ── INDIVIDUAL LEADERBOARD ── */

const INDIVIDUAL_TOP = 5;
let showAllIndividuals = false;

// Players on scored teams with at least one score, lowest total first; ties share a rank.
function individualStandings() {
  const rows = fieldPlayers()
    .map((p) => ({ p, total: playerTotal(p.id), played: playerHoleSeries(p.id).filter((v) => v !== null).length }))
    .filter((r) => r.played > 0)
    .sort((a, b) => a.total - b.total || b.played - a.played || a.p.name.localeCompare(b.p.name));
  let rank = 0;
  rows.forEach((r, i) => {
    if (i === 0 || r.total !== rows[i - 1].total) rank = i + 1;
    r.rank = rank;
  });
  return rows;
}

// Individual standings only mean something once hole 1 is finished.
const pastFirstHole = () => holeIsDone(1) || [...state.scores.values()].some((s) => s.hole >= 2 && holeOpen(s.hole));

function renderIndividualBoard() {
  if (!pastFirstHole()) {
    $('indiv-board').innerHTML = '<div class="empty">Individual standings start after hole 1.</div>';
    return;
  }
  const rows = individualStandings();
  const shown = showAllIndividuals ? rows : rows.slice(0, INDIVIDUAL_TOP);
  const more = rows.length > INDIVIDUAL_TOP;
  const team = (p) => state.teams.find((t) => t.id === p.team_id);
  $('indiv-board').innerHTML = `
    <div class="ib-card${more ? ' expandable' : ''}"${more ? ' data-indiv-toggle role="button" tabindex="0"' : ''} aria-expanded="${showAllIndividuals}">
      ${shown.map((r) => `
        <div class="ib-row${r.rank === 1 ? ' leader' : ''}">
          <span class="ib-rank">${rows.filter((o) => o.rank === r.rank).length > 1 ? `T${r.rank}` : r.rank}</span>
          ${avatar(r.p, ' avatar-sm')}
          <span class="ib-name">${esc(r.p.name)}<small>${team(r.p) ? `${teamDot(team(r.p))}${esc(team(r.p).name)} · ` : ''}Thru ${r.played}</small></span>
          <span class="ib-par">${playerToPar(r.p.id)}</span>
          <span class="ib-total">${r.total}</span>
        </div>`).join('')}
      ${more ? `<div class="ib-toggle">${showAllIndividuals ? 'Show top 5 ▲' : `Show full leaderboard (${rows.length}) ▼`}</div>` : ''}
    </div>`;
}

function toggleIndividuals() {
  showAllIndividuals = !showAllIndividuals;
  renderIndividualBoard();
}
$('indiv-board').addEventListener('click', (e) => { if (e.target.closest('[data-indiv-toggle]')) toggleIndividuals(); });
$('indiv-board').addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-indiv-toggle]')) { e.preventDefault(); toggleIndividuals(); }
});

function renderHoleTable() {
  const head = `<tr><th>Team</th>${HOLE_NUMBERS.map((h) => `<th>${h}</th>`).join('')}<th>Tot</th></tr>`;
  const body = standings().map((r) => {
    const cells = HOLE_NUMBERS.map((h) => {
      const t = teamHoleTotal(r.team.id, h);
      return t === null ? '<td class="blank">·</td>' : `<td>${t}</td>`;
    }).join('');
    return `<tr><td>${teamDot(r.team)}${esc(r.team.name)}</td>${cells}<td class="tot">${r.total}</td></tr>`;
  }).join('');
  $('hole-table').innerHTML = head + body;
}

function renderTeams() {
  const line = (p) => `<div class="player-line">${avatar(p)}<span${p.name.startsWith('Player ') ? ' class="tbd"' : ''}>${esc(p.name)}</span></div>`;
  const free = playersOf(null);
  $('teams-grid').innerHTML = state.teams.map((t) =>
    `<div class="team-card"><div class="team-number">${teamDot(t)}${esc(t.name)}</div><div class="team-names">${playersOf(t.id).map(line).join('')}</div></div>`
  ).join('') + (free.length
    ? `<div class="team-card free-agents"><div class="team-number">No team</div><div class="team-names">${free.map(line).join('')}</div></div>`
    : '');
  const playing = scoredTeams().reduce((n, t) => n + playersOf(t.id).length, 0);
  $('teams-hint').textContent = `${scoredTeams().length} teams · ${playing} players · 9 holes · one champion`;
}

function holeIsDone(hole) {
  const active = scoredTeams().flatMap((t) => playersOf(t.id));
  return active.length > 0 && active.every((p) => scoreOf(p.id, hole));
}

function renderScorecard() {
  // If the open hole moved back (e.g. scores were cleared), don't leave the referee on a locked hole.
  if (!holeOpen(state.hole)) state.hole = lastOpenHole();
  $('hole-picker').innerHTML = HOLE_NUMBERS.map((h) =>
    holeOpen(h)
      ? `<button class="hole-chip${h === state.hole ? ' active' : ''}${holeIsDone(h) ? ' done' : ''}" data-hole="${h}">${h}</button>`
      : `<button class="hole-chip locked" disabled title="Score hole ${lastOpenHole()} first" aria-label="Hole ${h}, locked until hole ${lastOpenHole()} is scored">${h}</button>`
  ).join('');

  renderHoleInfo();

  const showFlags = state.hole >= FLAGS_FROM_HOLE;
  $('scorecard').innerHTML = scoredTeams().map((t) => {
    const holeTotal = teamHoleTotal(t.id, state.hole);
    const team = teamScoreOf(t.id, state.hole);
    const players = playersOf(t.id).map((p) => {
      const s = scoreOf(p.id, state.hole);
      return `
        <div class="sc-player">
          <span class="sc-name">${avatar(p, ' avatar-sm')}<span class="sc-name-text">${esc(p.name)}</span></span>
          ${stepper('Strokes', `data-player="${p.id}" data-field="strokes"`, s ? s.strokes : 0, '')}
          ${stepper('Penalty', `data-player="${p.id}" data-field="penalties"`, s ? s.penalties : 0, ' pen')}
        </div>`;
    }).join('');
    return `
      <div class="sc-team${t.disqualified ? ' dq' : ''}">
        <div class="sc-team-head">
          <span class="sc-team-name">${teamDot(t)}${esc(t.name)}</span>
          <span class="sc-team-total">This hole <strong>${holeTotal ?? '–'}</strong> · Total <strong>${teamSummary(t).total}</strong></span>
        </div>
        <div class="sc-player sc-teamstrokes">
          <span class="sc-name">Team</span>
          ${stepper('Team', `data-team="${t.id}" data-field="team" data-team-field="strokes"`, team ? team.strokes : 0, '')}
          ${stepper('Penalty', `data-team="${t.id}" data-field="team" data-team-field="penalties"`, team ? team.penalties || 0 : 0, ' pen')}
        </div>
        ${players}
        ${showFlags ? `
        <div class="sc-toggles">
          <button class="toggle lifeline${t.lifeline_used ? ' on' : ''}" data-team="${t.id}" data-flag="lifeline_used">🏁 Lifeline −5</button>
          <button class="toggle dq${t.disqualified ? ' on' : ''}" data-team="${t.id}" data-flag="disqualified">🚫 Disqualified +50</button>
        </div>` : ''}
      </div>`;
  }).join('');
}

function renderHoleInfo() {
  const h = holeByNumber(state.hole);
  const info = $('hole-info');
  if (!h) { info.innerHTML = ''; return; }
  // Don't wipe the form mid-edit when a realtime update arrives.
  if (state.editingHole && info.querySelector('#hole-form')) return;
  info.className = 'hole-info' + (h.number === 9 ? ' final' : '');
  const note = state.notes.get(h.number);

  if (state.editingHole) {
    info.innerHTML = `
      <form class="hole-form" id="hole-form">
        <label class="field-label" for="hf-name">Name</label>
        <input class="field" id="hf-name" value="${esc(h.name)}" required>
        <label class="field-label" for="hf-address">Address</label>
        <input class="field" id="hf-address" value="${esc(h.address)}">
        <label class="field-label" for="hf-drink">Drink</label>
        <input class="field" id="hf-drink" value="${esc(h.drink)}">
        ${'par' in h ? `
        <label class="field-label" for="hf-par">Par</label>
        <input class="field" id="hf-par" type="number" min="1" max="20" inputmode="numeric" value="${h.par}">` : ''}
        ${'photo_url' in h ? `
        <label class="field-label" for="hf-photo">Photo${h.photo_url ? ' (choose one to replace it)' : ''}</label>
        <input class="field" id="hf-photo" type="file" accept="image/*">
        ${h.photo_url ? '<label class="hf-check"><input type="checkbox" id="hf-photo-remove"> Remove the current photo</label>' : ''}` : ''}
        <label class="field-label" for="hf-badge">Badge</label>
        <input class="field" id="hf-badge" value="${esc(h.badge)}">
        <label class="field-label" for="hf-rule">Rule</label>
        <textarea class="field" id="hf-rule" rows="3">${esc(h.rule)}</textarea>
        ${'use_backup' in h ? `
        <label class="field-label" for="hf-backup-name">Backup bar (if we can't get in)</label>
        <input class="field" id="hf-backup-name" value="${esc(h.backup_name)}" placeholder="Leave blank for no backup">
        <label class="field-label" for="hf-backup-address">Backup address</label>
        <input class="field" id="hf-backup-address" value="${esc(h.backup_address)}">` : ''}
        <label class="field-label" for="hf-note">Referee note</label>
        <textarea class="field" id="hf-note" rows="2" placeholder="Only the referee sees this">${esc(note)}</textarea>
        <div class="form-actions">
          <button type="submit" class="primary-btn">Save</button>
          <button type="button" class="secondary-btn" data-cancel-edit>Cancel</button>
        </div>
      </form>`;
    return;
  }

  const everyHole = EVERY_HOLE_RULES.map((r) => `${r.icon} ${esc(r.text)}`).join(' · ');
  const v = venue(h);
  const backupBtn = h.backup_name
    ? `<button class="hole-edit-btn backup-btn${v.backup ? ' on' : ''}" data-toggle-backup>${v.backup ? `↩ Back to ${esc(h.name)}` : `↪ Can't get in? Switch to ${esc(h.backup_name)}`}</button>`
    : '';
  info.innerHTML = `
    <strong>Hole ${h.number} · ${esc(v.name)}${parText(h)}</strong><br>
    ${esc(v.address)}<br>
    ${backupLine(h) ? `<span class="rule-backup">${esc(backupLine(h))}</span><br>` : ''}
    🍺 ${esc(h.drink)}
    ${h.rule ? `<br>${esc(h.rule)}` : ''}
    <br>Every hole: ${everyHole}
    ${h.number === RACE_HOLE ? raceTableHtml() : ''}
    ${h.number === 9 ? drinkPickBanner() : ''}
    ${note ? `<div class="hole-note">🔒 Referee only: ${esc(note)}</div>` : ''}
    <div class="hole-actions">
      ${backupBtn}
      <button class="hole-edit-btn" data-edit-hole>✏️ Edit hole</button>
    </div>`;
}

function stepper(label, dataAttrs, value, extraClass) {
  return `
    <div class="stepper${extraClass}">
      <span class="stepper-label">${label}</span>
      <div class="stepper-row">
        <button ${dataAttrs} data-delta="-1" aria-label="${label} minus">−</button>
        <span class="stepper-val">${value}</span>
        <button ${dataAttrs} data-delta="1" aria-label="${label} plus">+</button>
      </div>
    </div>`;
}

function renderManage(force = false) {
  const root = $('manage');
  // Don't rebuild under the referee's cursor; explicit actions pass force.
  if (!force && root.contains(document.activeElement)) return;
  const teams = state.teams.map((t) => `
    <div class="mg-team-head">
      <input class="field mg-team-name" data-team-name="${t.id}" value="${esc(t.name)}" aria-label="Team name">
      ${t.reserve
        ? '<span class="mg-reserve-tag">Not scored</span>'
        : `<input type="color" class="mg-color" data-team-color="${t.id}" value="${esc(t.color)}" aria-label="Team colour">`}
    </div>`).join('');
  // Every player is their own person: one A–Z list, each with any team (or none).
  const players = [...state.players].sort((a, b) => a.name.localeCompare(b.name)).map((p) => `
    <div class="mg-player">
      <button class="mg-photo" data-photo="${p.id}" aria-label="Change photo for ${esc(p.name)}">${avatar(p, ' avatar-sm')}<span class="mg-photo-badge" aria-hidden="true">📷</span></button>
      <input class="field mg-player-name" data-player-name="${p.id}" value="${esc(p.name)}" aria-label="Player name">
      <select class="field mg-move" data-move="${p.id}" aria-label="Team for ${esc(p.name)}">${teamOptions(p.team_id)}</select>
      <button class="mg-remove" data-remove="${p.id}" aria-label="Remove ${esc(p.name)}">✕</button>
    </div>`).join('');
  root.innerHTML = `
    <div class="mg-section-title">Teams</div>
    <div class="mg-team">${teams}</div>
    <div class="mg-section-title">Players · ${state.players.length}</div>
    <div class="mg-team">
      ${players}
      <div class="mg-add mg-add-player">
        <input class="field" id="mg-new-name" placeholder="New player name" aria-label="New player name">
        <select class="field mg-move" id="mg-new-team" aria-label="Team for new player">${teamOptions(lastAddTeam)}</select>
        <button class="small-btn" data-add>Add</button>
      </div>
    </div>`;
}

// "" means no team (a free agent).
let lastAddTeam = null;
const teamOptions = (selected) =>
  `<option value=""${selected == null ? ' selected' : ''}>No team</option>`
  + state.teams.map((t) => `<option value="${t.id}"${t.id === selected ? ' selected' : ''}>${esc(t.name)}</option>`).join('');
const teamIdFrom = (value) => (value === '' ? null : Number(value));

/* ── REFEREE ACTIONS ── */

const pendingSaves = new Map(); // "p:playerId:hole" | "t:teamId:hole" -> timeout id

function setSaveStatus(text, isError) {
  $('save-status').textContent = text;
  $('save-status').classList.toggle('err', !!isError);
}

function setManageStatus(text, isError) {
  $('manage-status').textContent = text;
  $('manage-status').classList.toggle('err', !!isError);
}

function changeScore(playerId, field, delta) {
  const hole = state.hole;
  if (!holeOpen(hole)) return;
  const k = scoreKey(playerId, hole);
  const cur = state.scores.get(k) || { player_id: playerId, hole, strokes: 0, penalties: 0 };
  state.scores.set(k, { ...cur, [field]: Math.max(0, cur[field] + delta) });
  renderAll();

  setSaveStatus('Saving…');
  const pk = 'p:' + k;
  clearTimeout(pendingSaves.get(pk));
  pendingSaves.set(pk, setTimeout(async () => {
    const row = state.scores.get(k);
    const { error } = await sb.from('scores').upsert({
      player_id: playerId, hole, strokes: row.strokes, penalties: row.penalties, updated_at: new Date().toISOString(),
    });
    pendingSaves.delete(pk);
    setSaveStatus(error ? SAVE_ERROR : 'Saved ✓', !!error);
    if (error) loadAll();
  }, 400));
}

// field: 'strokes' (relay placings, bets) or 'penalties' (team penalty strokes).
function changeTeamScore(teamId, field, delta) {
  const hole = state.hole;
  if (!holeOpen(hole)) return;
  const k = scoreKey(teamId, hole);
  const cur = state.teamScores.get(k) || { team_id: teamId, hole, strokes: 0, penalties: 0 };
  state.teamScores.set(k, { ...cur, [field]: Math.max(0, (cur[field] || 0) + delta) });
  renderAll();

  setSaveStatus('Saving…');
  const pk = 't:' + k;
  clearTimeout(pendingSaves.get(pk));
  pendingSaves.set(pk, setTimeout(async () => {
    const row = state.teamScores.get(k);
    const { error } = await sb.from('team_scores').upsert({
      team_id: teamId, hole, strokes: row.strokes, penalties: row.penalties || 0, updated_at: new Date().toISOString(),
    });
    pendingSaves.delete(pk);
    setSaveStatus(error ? SAVE_ERROR : 'Saved ✓', !!error);
    if (error) loadAll();
  }, 400));
}

async function toggleTeamFlag(teamId, flag) {
  const team = state.teams.find((t) => t.id === teamId);
  const value = !team[flag];
  state.teams = state.teams.map((t) => (t.id === teamId ? { ...t, [flag]: value } : t));
  renderAll();
  const { error } = await sb.from('teams').update({ [flag]: value }).eq('id', teamId);
  setSaveStatus(error ? SAVE_ERROR : 'Saved ✓', !!error);
  if (error) loadMeta();
}

async function saveHole(e) {
  e.preventDefault();
  const number = state.hole;
  const fields = {
    name: $('hf-name').value.trim(),
    address: $('hf-address').value.trim(),
    drink: $('hf-drink').value.trim() || 'TBD',
    badge: $('hf-badge').value.trim(),
    rule: $('hf-rule').value.trim(),
  };
  if (!fields.name) return;
  const note = $('hf-note').value.trim();
  const prev = holeByNumber(number);
  if (prev && 'par' in prev) {
    const par = Number($('hf-par').value);
    if (Number.isInteger(par) && par > 0) fields.par = par;
  }
  if (prev && 'photo_url' in prev) {
    const file = $('hf-photo').files[0];
    const remove = $('hf-photo-remove')?.checked;
    if (file) {
      setSaveStatus('Uploading photo…');
      const url = await uploadHolePhoto(number, file);
      if (!url) { setSaveStatus('Couldn\'t upload the photo — check connection', true); return; }
      Object.assign(fields, { photo_url: url, photo_credit: null });
    } else if (remove) {
      Object.assign(fields, { photo_url: null, photo_credit: null });
    }
    if ('photo_url' in fields) removeStoredPhoto(prev.photo_url);
  }
  if (prev && 'use_backup' in prev) {
    fields.backup_name = $('hf-backup-name').value.trim() || null;
    fields.backup_address = $('hf-backup-address').value.trim() || null;
    if (!fields.backup_name) fields.use_backup = false;
  }

  // New address → move the map pin. Skipped if the lat/lng columns don't exist yet.
  let pinMissed = false;
  if (prev && 'lat' in prev && fields.address !== prev.address) {
    setSaveStatus('Finding on map…');
    const spot = await geocode(fields.address);
    if (spot) Object.assign(fields, spot);
    else pinMissed = true;
  }
  if (prev && 'use_backup' in prev && fields.backup_address && fields.backup_address !== prev.backup_address) {
    setSaveStatus('Finding backup on map…');
    const spot = await geocode(fields.backup_address);
    if (spot) Object.assign(fields, { backup_lat: spot.lat, backup_lng: spot.lng });
    else pinMissed = true;
  }

  state.holes = state.holes.map((h) => (h.number === number ? { ...h, ...fields } : h));
  state.notes.set(number, note);
  state.editingHole = false;
  renderAll();

  setSaveStatus('Saving…');
  const [h, n] = await Promise.all([
    sb.from('holes').update(fields).eq('number', number),
    sb.from('hole_notes').upsert({ hole: number, note }),
  ]);
  const error = h.error || n.error;
  setSaveStatus(error ? SAVE_ERROR : pinMissed ? 'Saved ✓ (address not found on map, pin not moved)' : 'Saved ✓', !!error);
  if (error) loadMeta();
}

async function toggleBackup() {
  const number = state.hole;
  const h = holeByNumber(number);
  if (!h || !h.backup_name) return;
  const use_backup = !h.use_backup;
  state.holes = state.holes.map((x) => (x.number === number ? { ...x, use_backup } : x));
  renderAll();
  setSaveStatus('Saving…');
  const { error } = await sb.from('holes').update({ use_backup }).eq('number', number);
  setSaveStatus(error ? SAVE_ERROR : 'Saved ✓', !!error);
  if (error) loadMeta();
}

// Shrinks a phone photo to at most 1200px wide, uploads it, and returns its public URL.
async function uploadHolePhoto(holeNumber, file) {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 1200 / bitmap.width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
    const path = `holes/${holeNumber}-${Date.now()}.jpg`;
    const { error } = await sb.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    return error ? null : sb.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
  } catch {
    return null;
  }
}

// OpenStreetMap's free geocoder; fine for the odd referee edit.
async function geocode(address) {
  try {
    const q = /greenville/i.test(address) ? address : `${address}, Greenville NC`;
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`);
    const [hit] = await res.json();
    return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
  } catch {
    return null;
  }
}

// Writes from the Manage tab: apply locally, save, reload on failure.
async function manageWrite(request) {
  renderAll();
  renderManage(true);
  setManageStatus('Saving…');
  const { error } = await request;
  setManageStatus(error ? SAVE_ERROR : 'Saved ✓', !!error);
  if (error) loadMeta();
}

function renameTeam(teamId, name) {
  if (!name) return renderManage(true);
  state.teams = state.teams.map((t) => (t.id === teamId ? { ...t, name } : t));
  manageWrite(sb.from('teams').update({ name }).eq('id', teamId));
}

function recolorTeam(teamId, color) {
  state.teams = state.teams.map((t) => (t.id === teamId ? { ...t, color } : t));
  manageWrite(sb.from('teams').update({ color }).eq('id', teamId));
}

function renamePlayer(playerId, name) {
  if (!name) return renderManage(true);
  state.players = state.players.map((p) => (p.id === playerId ? { ...p, name } : p));
  manageWrite(sb.from('players').update({ name }).eq('id', playerId));
}

const nextSort = (teamId) => Math.max(-1, ...playersOf(teamId).map((p) => p.sort)) + 1;

function movePlayer(playerId, teamId) {
  const sort = nextSort(teamId);
  state.players = state.players.map((p) => (p.id === playerId ? { ...p, team_id: teamId, sort } : p));
  manageWrite(sb.from('players').update({ team_id: teamId, sort }).eq('id', playerId));
}

function removePlayer(playerId) {
  const player = state.players.find((p) => p.id === playerId);
  if (!confirm(`Remove ${player.name}? Their scores are deleted too.`)) return;
  state.players = state.players.filter((p) => p.id !== playerId);
  for (const k of [...state.scores.keys()]) if (k.startsWith(playerId + ':')) state.scores.delete(k);
  manageWrite(sb.from('players').delete().eq('id', playerId));
}

async function addPlayer() {
  const name = $('mg-new-name').value.trim();
  const teamId = teamIdFrom($('mg-new-team').value);
  lastAddTeam = teamId;
  if (!name) return;
  setManageStatus('Saving…');
  const { data, error } = await sb.from('players').insert({ team_id: teamId, name, sort: nextSort(teamId) }).select().single();
  setManageStatus(error ? SAVE_ERROR : 'Saved ✓', !!error);
  if (error) return loadMeta();
  state.players = [...state.players, data];
  renderAll();
  renderManage(true);
  $('mg-new-name').focus();
}

$('hole-picker').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-hole]');
  if (!chip) return;
  state.hole = Number(chip.dataset.hole);
  state.editingHole = false;
  renderScorecard();
});

$('hole-info').addEventListener('click', (e) => {
  if (e.target.closest('[data-toggle-backup]')) toggleBackup();
  else if (e.target.closest('[data-edit-hole]')) { state.editingHole = true; renderHoleInfo(); $('hf-name').focus(); }
  else if (e.target.closest('[data-cancel-edit]')) { state.editingHole = false; renderHoleInfo(); }
});
$('hole-info').addEventListener('submit', saveHole);

$('scorecard').addEventListener('click', (e) => {
  const step = e.target.closest('[data-delta]');
  if (step) {
    const delta = Number(step.dataset.delta);
    if (step.dataset.field === 'team') return changeTeamScore(Number(step.dataset.team), step.dataset.teamField, delta);
    return changeScore(Number(step.dataset.player), step.dataset.field, delta);
  }
  const flag = e.target.closest('[data-flag]');
  if (flag) return toggleTeamFlag(Number(flag.dataset.team), flag.dataset.flag);
});

$('manage').addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.teamName) return renameTeam(Number(el.dataset.teamName), el.value.trim());
  if (el.dataset.teamColor) return recolorTeam(Number(el.dataset.teamColor), el.value);
  if (el.dataset.playerName) return renamePlayer(Number(el.dataset.playerName), el.value.trim());
  if (el.dataset.move) return movePlayer(Number(el.dataset.move), teamIdFrom(el.value));
  if (el.id === 'mg-new-team') lastAddTeam = teamIdFrom(el.value);
});

$('manage').addEventListener('click', (e) => {
  const photo = e.target.closest('[data-photo]');
  if (photo) return openPhotoEditor(Number(photo.dataset.photo));
  const remove = e.target.closest('[data-remove]');
  if (remove) return removePlayer(Number(remove.dataset.remove));
  const add = e.target.closest('[data-add]');
  if (add) return addPlayer();
});

$('manage').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'mg-new-name') { e.preventDefault(); addPlayer(); }
  else if (e.target.matches('input')) e.target.blur(); // commits name edits via change
});

/* ── TRACKING ── */

// Neon on black, assigned by team order so a team keeps its line colour. The first four
// pass the colour-blind separation and contrast checks on this surface; they are brighter
// than the usual lightness band on purpose. Lines are also labelled by name.
const SERIES_COLORS = ['#00e5ff', '#ff2fd2', '#b6ff3b', '#ff9f1c', '#b388ff', '#ff5c5c'];
const CHART_SURFACE = '#050806';
const DRAW_IN_MS = 1400; // the lines draw themselves in over this long
let trackingChart = null;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function runningTotals(perHole) {
  let sum = 0;
  return perHole.map((v) => (v === null ? null : (sum += v)));
}

const teamHoleSeries = (teamId) => HOLE_NUMBERS.map((h) => teamHoleTotal(teamId, h));
const playerHoleSeries = (playerId) => HOLE_NUMBERS.map((h) => {
  const s = scoreOf(playerId, h);
  return s ? pointsOf(s) : null;
});
const playerTotal = (playerId) => playerHoleSeries(playerId).reduce((sum, v) => sum + (v ?? 0), 0);

// Names each line at its last point, so identity never relies on colour alone.
const endLabels = {
  id: 'endLabels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    ctx.save();
    ctx.font = '600 11px Inter, sans-serif';
    ctx.fillStyle = '#e8f0ea';
    ctx.textBaseline = 'middle';
    const labels = [];
    chart.data.datasets.forEach((ds, i) => {
      const meta = chart.getDatasetMeta(i);
      if (meta.hidden || ds.background) return;
      const last = ds.data.reduce((idx, v, j) => (v === null ? idx : j), -1);
      if (last < 0) return;
      const pt = meta.data[last];
      // "Clubhouse leaders · A & B" goes on two lines so it fits beside the point.
      labels.push({ lines: ds.label.split(' · '), x: pt.x + 9, y: pt.y });
    });
    const LINE = 12;
    // Close scores put line ends on top of each other; push labels apart.
    labels.sort((a, b) => a.y - b.y).forEach((l, i, all) => {
      if (i > 0) {
        const prev = all[i - 1];
        const minY = prev.y + prev.lines.length * LINE + 1;
        if (l.y < minY) l.y = minY;
      }
      // Near the right edge (hole 8-9), draw it to the left of the point instead.
      const width = Math.max(...l.lines.map((t) => ctx.measureText(t).width));
      const fits = l.x + width <= chart.width - 4;
      ctx.textAlign = fits ? 'left' : 'right';
      const x = fits ? l.x : Math.max(width + 2, l.x - 18);
      const y = fits ? l.y : l.y - l.lines.length * LINE;
      l.lines.forEach((t, j) => ctx.fillText(t, x, y + j * LINE));
    });
    ctx.restore();
  },
};

// Keep the blinking end dots on their points when the chart changes size.
const pulseTracker = {
  id: 'pulseTracker',
  resize() { requestAnimationFrame(placePulses); },
};

function lineDataset(label, data, color) {
  return {
    label, data,
    borderColor: color, backgroundColor: color,
    borderWidth: 2.5, tension: 0, spanGaps: true,
    pointRadius: 3, pointHoverRadius: 6,
    pointBackgroundColor: color, pointBorderColor: CHART_SURFACE, pointBorderWidth: 1.5,
  };
}

// Everyone playing for a scored team.
const fieldPlayers = () => scoredTeams().flatMap((t) => playersOf(t.id));

const FIELD_GREY = 'rgba(255,255,255,0.16)';
const LEADER_GOLD = '#ffc928';

// Everyone tied on the lowest total among players with a score; [] before scoring.
function clubhouseLeaders() {
  const scored = fieldPlayers().filter((p) => playerHoleSeries(p.id).some((v) => v !== null));
  if (!scored.length) return [];
  const best = Math.min(...scored.map((p) => playerTotal(p.id)));
  return scored.filter((p) => playerTotal(p.id) === best);
}

// Names the leader, or both on a two-way tie; three or more tied gets no names.
function leaderLabel(leaders) {
  if (leaders.length === 1) return `Clubhouse leader · ${leaders[0].name}`;
  if (leaders.length === 2) return `Clubhouse leaders · ${leaders[0].name} & ${leaders[1].name}`;
  return 'Clubhouse leaders';
}

// One player's running total (neon) against every other player (faint grey) and the
// clubhouse leader (gold). Grey lines are background only: no label, dot or tooltip.
function playerVsFieldDatasets(player) {
  const leaders = clubhouseLeaders();
  const leader = leaders[0];
  const isLeader = leaders.some((p) => p.id === player.id);
  const others = fieldPlayers().filter((p) => p.id !== player.id && (isLeader || p.id !== leader?.id)).map((p) => ({
    ...lineDataset(p.name, runningTotals(playerHoleSeries(p.id)), FIELD_GREY),
    borderWidth: 1.5, pointRadius: 0, pointHoverRadius: 0, background: true,
  }));
  const sets = [...others];
  if (leader && !isLeader) sets.push(lineDataset(leaderLabel(leaders), runningTotals(playerHoleSeries(leader.id)), LEADER_GOLD));
  sets.push(lineDataset(isLeader ? leaderLabel(leaders) : player.name, runningTotals(playerHoleSeries(player.id)), isLeader ? LEADER_GOLD : SERIES_COLORS[0]));
  return sets;
}

// Rank among players with at least one score; lowest total is 1st, ties share a rank.
function playerRank(playerId) {
  const scored = fieldPlayers()
    .filter((p) => playerHoleSeries(p.id).some((v) => v !== null))
    .map((p) => ({ id: p.id, total: playerTotal(p.id) }))
    .sort((a, b) => a.total - b.total);
  const me = scored.find((r) => r.id === playerId);
  if (!me) return null;
  return { rank: scored.findIndex((r) => r.total === me.total) + 1, of: scored.length };
}

const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

const lastIndex = (data) => data.reduce((idx, v, j) => (v === null ? idx : j), -1);

// A blinking dot at the end of each line, on the last hole with a score.
function placePulses() {
  const layer = $('pulse-layer');
  if (!trackingChart || !layer) return;
  layer.innerHTML = trackingChart.data.datasets.map((ds, i) => {
    const meta = trackingChart.getDatasetMeta(i);
    const last = lastIndex(ds.data);
    if (meta.hidden || ds.background || ds.noPulse || last < 0 || !meta.data[last]) return '';
    const { x, y } = meta.data[last].getProps(['x', 'y'], true);
    return `<span class="pulse" style="left:${x}px;top:${y}px;--c:${ds.borderColor}"></span>`;
  }).join('');
}

function clearPulses() { $('pulse-layer').innerHTML = ''; }

// Chart.js "progressive line": each point appears after the one before it.
function drawInAnimation() {
  const step = DRAW_IN_MS / HOLE_NUMBERS.length;
  // Chart.js also asks this for whole lines (type 'dataset'), which have no previous point.
  const previousY = (ctx) => {
    const prev = ctx.type === 'data' && ctx.index > 0 && ctx.chart.getDatasetMeta(ctx.datasetIndex).data[ctx.index - 1];
    return prev ? prev.getProps(['y'], true).y : ctx.chart.scales.y.getPixelForValue(0);
  };
  const delay = (key) => (ctx) => {
    if (ctx.type !== 'data' || ctx[key]) return 0;
    ctx[key] = true;
    return ctx.index * step;
  };
  return {
    x: { type: 'number', easing: 'linear', duration: step, from: NaN, delay: delay('xStarted') },
    y: { type: 'number', easing: 'linear', duration: step, from: previousY, delay: delay('yStarted') },
    onProgress: clearPulses,
    onComplete: placePulses,
  };
}

// replay: draw the lines in from scratch (opening the tab, switching views).
// Otherwise live updates just move the lines.
function renderTracking(replay = false) {
  const player = state.players.find((p) => p.id === state.trackPlayer);
  if (state.trackPlayer && !player) state.trackPlayer = null;

  $('tracking-back').hidden = !player;
  $('tracking-back-big').hidden = !player;
  $('tracking-title').textContent = player ? `Tracking · ${player.name}` : 'Tracking';
  const thru = lastScoredHole();
  const thruText = state.scores.size || state.teamScores.size ? ` Thru hole ${thru}.` : '';
  $('tracking-hint').textContent = (player
    ? `${player.name}'s running total against every player in the field. Lower is better.`
    : 'Each team\'s running total after every hole. Tap a player to see their scores.') + thruText;
  $('tracking-note').textContent = player
    ? 'Grey lines are the other players; gold is the clubhouse leader (lowest total). Score = strokes + penalties. Team strokes (relay, bets) count toward the team, not the player.'
    : 'Lines count strokes, penalties and team strokes. Lifeline −5 and DQ +50 show on the leaderboard total. For the numbers, see Leaderboard → Hole by Hole.';

  const datasets = player
    ? playerVsFieldDatasets(player)
    : scoredTeams().map((t, i) => lineDataset(t.name, runningTotals(teamHoleSeries(t.id)), SERIES_COLORS[i % SERIES_COLORS.length]));

  const anyData = datasets.some((d) => d.data.some((v) => v !== null));
  $('tracking-empty').hidden = anyData;
  drawTrackingChart(datasets, replay);
  renderTrackingDetail(player);
  renderTrackingPlayers();
}

// Called by showTab: draw the lines in every time the tab opens.
function onTrackingShown() {
  requestAnimationFrame(() => renderTracking(true));
}

function drawTrackingChart(datasets, replay) {
  if (typeof Chart === 'undefined') return; // chart library failed to load; tables still work
  if (trackingChart && !replay) {
    trackingChart.data.datasets = datasets;
    trackingChart.update('none');
    placePulses();
    return;
  }
  if (trackingChart) trackingChart.destroy();
  clearPulses();
  Chart.defaults.font.family = 'Inter, sans-serif';
  Chart.defaults.color = '#8fa597';
  trackingChart = new Chart($('tracking-chart'), {
    type: 'line',
    data: { labels: HOLE_NUMBERS.map(String), datasets },
    plugins: [endLabels, pulseTracker],
    options: {
      maintainAspectRatio: false,
      animation: reducedMotion ? { onComplete: placePulses } : drawInAnimation(),
      layout: { padding: { right: 64, top: 8 } },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top', align: 'start',
          labels: {
            usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, color: '#d7e3da',
            filter: (item, data) => !data.datasets[item.datasetIndex].background,
          },
        },
        tooltip: {
          filter: (item) => !item.dataset.background,
          callbacks: {
            title: (items) => {
              const h = holeByNumber(Number(items[0].label));
              return `Hole ${items[0].label}${h ? ` · ${venue(h).name}` : ''}`;
            },
          },
        },
      },
      scales: {
        x: { title: { display: true, text: 'Hole' }, grid: { display: false }, border: { color: 'rgba(255,255,255,0.15)' } },
        y: { beginAtZero: true, title: { display: true, text: 'Strokes' }, ticks: { precision: 0 }, grid: { color: 'rgba(255,255,255,0.07)' }, border: { display: false } },
      },
    },
  });
}

function renderTrackingDetail(player) {
  if (!player) { $('tracking-detail').innerHTML = ''; return; }
  const team = state.teams.find((t) => t.id === player.team_id);
  const rank = playerRank(player.id);
  let running = 0;
  const rows = HOLE_NUMBERS.map((h) => {
    const s = scoreOf(player.id, h);
    const hole = holeByNumber(h);
    if (s) running += pointsOf(s);
    return `<tr>
      <td>${h}</td><td class="bar">${hole ? esc(venue(hole).name) : ''}</td>
      <td>${s ? s.strokes : '<span class="blank">·</span>'}</td>
      <td>${s ? s.penalties : '<span class="blank">·</span>'}</td>
      <td class="tot">${s ? pointsOf(s) : '<span class="blank">·</span>'}</td>
      <td>${s ? running : '<span class="blank">·</span>'}</td>
    </tr>`;
  }).join('');
  $('tracking-detail').innerHTML = `
    <div class="track-profile">
      ${avatar(player, ' avatar-lg')}
      <div>
        <div class="track-name">${esc(player.name)}</div>
        <div class="track-team">${team ? `${teamDot(team)}${esc(team.name)}` : 'No team'}</div>
      </div>
      <div class="track-total"><span>Total</span>${playerTotal(player.id)}${rank ? `<em>${ordinal(rank.rank)} of ${rank.of}${playerToPar(player.id) ? ` · ${playerToPar(player.id)}` : ''}</em>` : ''}</div>
    </div>
    <div class="table-scroll"><table class="hole-table track-table">
      <tr><th>#</th><th>Bar</th><th>Strokes</th><th>Pen.</th><th>Score</th><th>Total</th></tr>
      ${rows}
    </table></div>`;
}

function renderTrackingPlayers() {
  const group = (title, players) => `
    <div class="track-group">
      <div class="track-group-title">${title}</div>
      <div class="track-chips">
        ${players.map((p) => `
          <button class="track-player${p.id === state.trackPlayer ? ' active' : ''}" data-track="${p.id}">
            ${avatar(p, ' avatar-sm')}<span class="track-player-name">${esc(p.name)}</span><span class="track-player-total">${playerTotal(p.id)}</span>
          </button>`).join('')}
      </div>
    </div>`;
  const free = playersOf(null);
  $('tracking-players').innerHTML = state.teams.map((t) => group(`${teamDot(t)}${esc(t.name)}`, playersOf(t.id))).join('')
    + (free.length ? group('No team', free) : '');
}

$('tracking-players').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-track]');
  if (!btn) return;
  state.trackPlayer = Number(btn.dataset.track);
  renderTracking(true);
  $('tab-tracking').scrollIntoView({ behavior: 'smooth' });
});

function backToTeamGraph() {
  state.trackPlayer = null;
  renderTracking(true);
}
$('tracking-back').addEventListener('click', backToTeamGraph);
$('tracking-back-big').addEventListener('click', backToTeamGraph);

/* ── PLAYER PHOTOS (referee) ── */

const PHOTO_BUCKET = 'player-photos';
const PHOTO_SIZE = 320; // px, square; matches the photos already in assets/players
let photoPlayer = null;
let cropper = null;

function openPhotoEditor(playerId) {
  photoPlayer = state.players.find((p) => p.id === playerId);
  if (!photoPlayer) return;
  resetCropper();
  $('photo-title').textContent = photoPlayer.name;
  $('photo-status').textContent = '';
  $('photo-file').value = '';
  $('photo-crop').hidden = true;
  $('photo-hint').hidden = true;
  $('photo-save').disabled = true;
  $('photo-remove').hidden = !photoPlayer.photo_url;
  $('photo-overlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closePhotoEditor() {
  resetCropper();
  photoPlayer = null;
  $('photo-overlay').classList.remove('open');
  document.body.style.overflow = '';
}

function resetCropper() {
  if (cropper) { cropper.destroy(); cropper = null; }
  const img = $('photo-img');
  if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
  img.removeAttribute('src');
}

$('photo-file').addEventListener('change', () => {
  const file = $('photo-file').files[0];
  if (!file || typeof Cropper === 'undefined') return;
  resetCropper();
  const img = $('photo-img');
  img.onload = () => {
    $('photo-crop').hidden = false;
    $('photo-hint').hidden = false;
    // Fixed circle; the photo moves and zooms underneath it.
    cropper = new Cropper(img, {
      aspectRatio: 1,
      viewMode: 1,
      dragMode: 'move',
      autoCropArea: 0.85,
      cropBoxMovable: false,
      cropBoxResizable: false,
      toggleDragModeOnDblclick: false,
      guides: false,
      center: false,
      background: false,
    });
    $('photo-save').disabled = false;
  };
  img.src = URL.createObjectURL(file);
});

$('photo-save').addEventListener('click', async () => {
  if (!cropper || !photoPlayer) return;
  const player = photoPlayer;
  $('photo-save').disabled = true;
  $('photo-status').textContent = 'Uploading…';
  const canvas = cropper.getCroppedCanvas({ width: PHOTO_SIZE, height: PHOTO_SIZE, fillColor: '#ffffff', imageSmoothingQuality: 'high' });
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  // A new file name each time, so phones never show a cached old photo.
  const path = `${player.id}-${Date.now()}.jpg`;
  const up = await sb.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (up.error) return photoFailed();
  const url = sb.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
  const { error } = await sb.from('players').update({ photo_url: url }).eq('id', player.id);
  if (error) return photoFailed();
  removeStoredPhoto(player.photo_url);
  setPlayerPhoto(player.id, url);
  closePhotoEditor();
  setManageStatus('Photo saved ✓');
});

$('photo-remove').addEventListener('click', async () => {
  if (!photoPlayer || !confirm(`Remove ${photoPlayer.name}'s photo?`)) return;
  const player = photoPlayer;
  const { error } = await sb.from('players').update({ photo_url: null }).eq('id', player.id);
  if (error) return photoFailed();
  removeStoredPhoto(player.photo_url);
  setPlayerPhoto(player.id, null);
  closePhotoEditor();
  setManageStatus('Photo removed ✓');
});

$('photo-close').addEventListener('click', closePhotoEditor);
$('photo-overlay').addEventListener('click', (e) => { if (e.target === $('photo-overlay')) closePhotoEditor(); });

function photoFailed() {
  $('photo-status').textContent = 'Couldn\'t save the photo. Check your connection and try again.';
  $('photo-save').disabled = !cropper;
}

function setPlayerPhoto(playerId, url) {
  state.players = state.players.map((p) => (p.id === playerId ? { ...p, photo_url: url } : p));
  renderAll();
  renderManage(true);
}

// Only uploads live in the bucket; the original photos in assets/players are left alone.
function removeStoredPhoto(url) {
  const marker = `/object/public/${PHOTO_BUCKET}/`;
  if (url && url.includes(marker)) sb.storage.from(PHOTO_BUCKET).remove([url.split(marker)[1]]);
}
