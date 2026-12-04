// Course constants + the hole detail modal and tab switching. Hole data lives in Supabase (state.holes).
const TEE_TIME = '4:45 PM';
const JUDGE = 'Tolson';
const EVERY_HOLE_RULES = [{ icon: '☝️', text: 'No pointing fingers' }, { icon: '📵', text: 'No phones in the bars' }];
const RACE_HOLE = 4;

// Stand-in for holes without their own photo. CC BY-SA 4.0, so it must stay credited:
// https://commons.wikimedia.org/wiki/File:DZ6_2525_Sunny_day_on_the_green_a_yellow_flag_flutters_as_golfers_line_up_their_next_putt.jpg
const DEFAULT_HOLE_PHOTO = { photo: 'assets/holes/golf-hole.jpg', credit: 'PattayaPatrol / Wikimedia Commons, CC BY-SA 4.0' };

// Where a hole is being played: its backup bar once the referee switches to it.
function venue(h) {
  const v = h.use_backup && h.backup_name
    ? { name: h.backup_name, address: h.backup_address || '', lat: h.backup_lat, lng: h.backup_lng, photo: h.backup_photo_url, credit: null, backup: true }
    : { name: h.name, address: h.address, lat: h.lat, lng: h.lng, photo: h.photo_url, credit: h.photo_credit, backup: false };
  return v.photo ? v : { ...v, ...DEFAULT_HOLE_PHOTO };
}

// One line about the backup bar, or '' if the hole has none.
function backupLine(h) {
  if (!h.backup_name) return '';
  return h.use_backup ? `↪ Moved here from ${h.name}` : `↪ If we can't get in: ${h.backup_name}`;
}

// Hole 4 order race: runner #n who finishes in place p takes (n−1)+p strokes,
// so each runner number down the order adds one stroke.
function raceTableHtml() {
  const racing = state.teams.filter((t) => !t.reserve);
  const teams = Math.max(2, racing.length);
  const runners = Math.max(1, ...racing.map((t) => state.players.filter((p) => p.team_id === t.id).length));
  const place = (n) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
  const cols = Array.from({ length: teams }, (_, i) => i + 1);
  const rows = Array.from({ length: runners }, (_, i) => i + 1).map((o) =>
    `<tr><th scope="row">Runner #${o}</th>${cols.map((p) => `<td>${o - 1 + p}</td>`).join('')}</tr>`).join('');
  return `
    <div class="race-table-wrap">
      <div class="race-table-title">Hole ${RACE_HOLE} strokes · finishing place</div>
      <table class="race-table">
        <tr><th></th>${cols.map((p) => `<th scope="col">${place(p)}</th>`).join('')}</tr>
        ${rows}
      </table>
    </div>`;
}

function openModal(n) {
  const h = state.holes.find((x) => x.number === n);
  if (!h) return;
  document.getElementById('modal-box').className = n === 9 ? 'modal final' : 'modal';
  document.getElementById('m-tag').textContent = `Hole ${n}` + (h.par ? ` · Par ${h.par}` : '') + (h.badge ? ` · ${h.badge}` : '');
  const v = venue(h);
  document.getElementById('m-title').textContent = v.name;
  const photo = document.getElementById('m-photo');
  photo.hidden = !v.photo;
  if (v.photo) { photo.src = v.photo; photo.alt = v.name; } else photo.removeAttribute('src');
  document.getElementById('m-addr').textContent = '📍 ' + v.address + (backupLine(h) ? '\n' + backupLine(h) : '');
  const everyHole = EVERY_HOLE_RULES.map((r) => `${r.icon} ${r.text}`).join('\n');
  document.getElementById('m-rule').textContent = (h.rule || 'House rules only.') + '\n\n' + everyHole;
  document.getElementById('m-drink').textContent = '🍺 ' + h.drink;
  const box = (label, val) => `<div class="modal-box"><div class="modal-box-label">${label}</div><div class="modal-box-val">${val}</div></div>`;
  document.getElementById('m-row').innerHTML = n === 1
    ? box('Tee Time', TEE_TIME) + box('Hole', '1 of 9')
    : box('Hole', `${n} of 9`) + box('Judge', JUDGE);
  document.getElementById('m-penalty').innerHTML = (n === RACE_HOLE ? raceTableHtml() : '')
    + '<div class="modal-penalty">⚡ Breaking a rule: +1 stroke</div>';
  document.getElementById('modal-overlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeModal() { document.getElementById('modal-overlay').classList.remove('open'); document.body.style.overflow = ''; }
function closeOutside(e) { if (e.target === document.getElementById('modal-overlay')) closeModal(); }
function showTab(name, btn) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  btn.classList.add('active');
  window.scrollTo(0,0);
  if (name === 'map' && typeof onMapShown === 'function') onMapShown();
  if (name === 'tracking' && typeof onTrackingShown === 'function') onTrackingShown();
}
