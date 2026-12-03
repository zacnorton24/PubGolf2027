// Static course info + the hole detail modal and tab switching from the original page.
const holes = {
  1: { name:"Stratford House", addr:"118 Stratford Rd, Greenville NC 27858", arrive:"5:30 PM", start:"6:00 PM", rule:"🥄 Your teammate must feed you your drinks — hands behind your back.", drink:"🍺 40oz Miller High Life — one per person", type:"standard", par:true, penalty:"Breaking this rule: +1 stroke" },
  2: { name:"Kyle's House", addr:"201 N Summit St, Greenville NC 27858", arrive:null, start:null, rule:"💧 Waterhole — No bathroom. No water. No pointing.", drink:"🍺 Coors", type:"waterhole", par:false, penalty:"⚠️ Waterhole: any rule broken = +2 strokes" },
  3: { name:"Angus Grill", addr:"The Grid, Greenville NC", arrive:null, start:null, rule:"🤚 Left hand only from first sip to last.", drink:"🍺 Team Pitcher — Busch · Order food here if needed", type:"standard", par:false, penalty:"Breaking this rule: +1 stroke" },
  4: { name:"Christy's Pub", addr:"The Grid, Greenville NC", arrive:null, start:null, rule:"🏁 Race Hole — Each team drinks one at a time. 1st to finish = 1 stroke, 2nd = 2 strokes, 3rd = 3, and so on.", drink:"🍺 PBR", type:"standard", par:false, penalty:"Strokes awarded by finishing position" },
  5: { name:"Hardware Bar", addr:"Downtown Greenville NC", arrive:null, start:null, rule:"🤫 Complete silence until your glass is empty.", drink:"🍺 Guinness", type:"standard", par:false, penalty:"Breaking this rule: +1 stroke" },
  6: { name:"Pitt Street Brewing", addr:"Pitt St, Downtown Greenville NC", arrive:null, start:null, rule:"💧 Waterhole — No bathroom. No water.", drink:"🍺 Light Beer — Will picks the brand", type:"waterhole", par:false, penalty:"⚠️ Waterhole: any rule broken = +2 strokes" },
  7: { name:"Nash", addr:"Across from Hardware, Downtown Greenville NC", arrive:null, start:null, rule:"🤬 No cussing — every word is a stroke.", drink:"🍺 Blue Moon", type:"standard", par:false, penalty:"Breaking this rule: +1 stroke per word" },
  8: { name:"Chicken Mac", addr:"Downtown Greenville NC", arrive:null, start:null, rule:"🤝 All teammates must be touching at least one other teammate at all times.", drink:"🍺 Michelob", type:"standard", par:false, penalty:"Breaking this rule: +1 stroke" },
  9: { name:"Hardware Bar", addr:"Downtown Greenville NC · The 19th Hole", arrive:null, start:null, rule:"🚫 No first names for the entire final hole. Titles and nicknames only.", drink:"🍹 Last place team picks — any beer or cocktail", type:"final", par:false, penalty:"Breaking this rule: +1 stroke" }
};

function openModal(n) {
  const h = holes[n];
  const box = document.getElementById('modal-box');
  box.className = 'modal ' + (h.type === 'waterhole' ? 'waterhole' : h.type === 'final' ? 'final' : '');
  document.getElementById('m-tag').textContent = `Hole ${n}${h.par ? ' · Par 4' : ''}${h.type==='waterhole' ? ' · 💧 Waterhole' : h.type==='final' ? ' · 🏆 Final Hole' : ''}`;
  document.getElementById('m-title').textContent = h.name;
  document.getElementById('m-addr').textContent = '📍 ' + h.addr;
  document.getElementById('m-rule').textContent = h.rule;
  document.getElementById('m-drink').textContent = h.drink;
  let rowHTML = '';
  if (h.arrive) {
    rowHTML = `<div class="modal-box"><div class="modal-box-label">Arrive By</div><div class="modal-box-val">${h.arrive}</div></div><div class="modal-box"><div class="modal-box-label">Tee Time</div><div class="modal-box-val">${h.start}</div></div>`;
  } else {
    const typeLabel = h.type==='waterhole' ? '💧 Waterhole' : h.type==='final' ? '🏆 Final' : '⛳ Standard';
    rowHTML = `<div class="modal-box"><div class="modal-box-label">Type</div><div class="modal-box-val">${typeLabel}</div></div><div class="modal-box"><div class="modal-box-label">Hole</div><div class="modal-box-val">${n} of 9</div></div>`;
  }
  document.getElementById('m-row').innerHTML = rowHTML;
  document.getElementById('m-penalty').innerHTML = h.penalty ? `<div class="modal-penalty">⚡ ${h.penalty}</div>` : '';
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
}
