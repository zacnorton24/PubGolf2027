// Course constants + the hole detail modal and tab switching. Hole data lives in Supabase (state.holes).
const TEE_TIME = '4:30 PM';
const JUDGE = 'Tolson';
const EVERY_HOLE_RULES = [{ icon: '☝️', text: 'No pointing fingers' }, { icon: '📵', text: 'No phones in the bars' }];

function openModal(n) {
  const h = state.holes.find((x) => x.number === n);
  if (!h) return;
  document.getElementById('modal-box').className = n === 9 ? 'modal final' : 'modal';
  document.getElementById('m-tag').textContent = `Hole ${n}` + (h.badge ? ` · ${h.badge}` : '');
  document.getElementById('m-title').textContent = h.name;
  document.getElementById('m-addr').textContent = '📍 ' + h.address;
  const everyHole = EVERY_HOLE_RULES.map((r) => `${r.icon} ${r.text}`).join('\n');
  document.getElementById('m-rule').textContent = (h.rule || 'House rules only.') + '\n\n' + everyHole;
  document.getElementById('m-drink').textContent = '🍺 ' + h.drink;
  const box = (label, val) => `<div class="modal-box"><div class="modal-box-label">${label}</div><div class="modal-box-val">${val}</div></div>`;
  document.getElementById('m-row').innerHTML = n === 1
    ? box('Tee Time', TEE_TIME) + box('Hole', '1 of 9')
    : box('Hole', `${n} of 9`) + box('Judge', JUDGE);
  document.getElementById('m-penalty').innerHTML = '<div class="modal-penalty">⚡ Breaking a rule: +1 stroke</div>';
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
}
