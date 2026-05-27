
const CATS = {
  personal: { label: 'Personal', color: '#C44DFF', bg: 'rgba(196,77,255,.18)',   icon: 'ti-user'          },
  work:     { label: 'Work',     color: '#FF6B9D', bg: 'rgba(255,107,157,.18)',  icon: 'ti-briefcase'     },
  health:   { label: 'Health',   color: '#6BCB77', bg: 'rgba(107,203,119,.18)',  icon: 'ti-heart'         },
  learning: { label: 'Learning', color: '#FFD93D', bg: 'rgba(255,217,61,.18)',   icon: 'ti-book'          },
  shopping: { label: 'Shopping', color: '#4DC9FF', bg: 'rgba(77,201,255,.18)',   icon: 'ti-shopping-cart' },
  other:    { label: 'Other',    color: '#FF8C42', bg: 'rgba(255,140,66,.18)',   icon: 'ti-dots'          },
};
 
/* ── Priority definitions ─────────────────────────────────── */
const PRI = {
  critical: { label: 'Critical', color: '#FF4444', bg: 'rgba(255,68,68,.18)',    order: 0 },
  high:     { label: 'High',     color: '#FF8C42', bg: 'rgba(255,140,66,.18)',   order: 1 },
  normal:   { label: 'Normal',   color: '#7B73A8', bg: 'rgba(123,115,168,.18)', order: 2 },
  low:      { label: 'Low',      color: '#4DC9FF', bg: 'rgba(77,201,255,.18)',   order: 3 },
};
 
/* ── State ────────────────────────────────────────────────── */
let tasks     = JSON.parse(localStorage.getItem('cosmos_tasks_v2') || '[]');
let filter    = 'all';
let catFilter = 'all';
let sortBy    = 'newest';
let searchQ   = '';
let editId    = null;
let dragId    = null;
 
/* ── Persistence ──────────────────────────────────────────── */
function save() {
  localStorage.setItem('cosmos_tasks_v2', JSON.stringify(tasks));
}
 
/* ── Helpers ──────────────────────────────────────────────── */
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}
 
function parseDate(s) {
  if (!s) return null;
  const [y, m, d] = s.split('-');
  return new Date(y, m - 1, d);
}
 
function isOverdue(t) {
  if (t.done || !t.due) return false;
  const d = parseDate(t.due);
  return d && d < new Date(new Date().toDateString());
}
 
function isToday(t) {
  if (!t.due) return false;
  return t.due === new Date().toISOString().slice(0, 10);
}
 
function fmtDue(s) {
  if (!s) return null;
  return parseDate(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
 
function escHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}
 
/* ── Toast ────────────────────────────────────────────────── */
function showToast(msg) {
  const toast = document.getElementById('toast');
  document.getElementById('toast-msg').textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2200);
}
 
/* ── Stats & Progress ─────────────────────────────────────── */
function updateStats() {
  const total  = tasks.length;
  const done   = tasks.filter(t => t.done).length;
  const active = total - done;
  const over   = tasks.filter(isOverdue).length;
  const pct    = total ? Math.round(done / total * 100) : 0;
 
  document.getElementById('k-total').textContent  = total;
  document.getElementById('k-active').textContent = active;
  document.getElementById('k-done').textContent   = done;
  document.getElementById('k-over').textContent   = over;
 
  document.getElementById('prog-pct').textContent    = pct + '%';
  document.getElementById('prog-fill').style.width   = pct + '%';
  document.getElementById('kf-active').style.width   = total ? Math.round(active / total * 100) + '%' : '0%';
  document.getElementById('kf-done').style.width     = total ? pct + '%' : '0%';
  document.getElementById('kf-over').style.width     = total ? Math.round(over  / total * 100) + '%' : '0%';
 
  /* Milestone dots */
  const mw = document.getElementById('mdots');
  mw.innerHTML = '';
  [25, 50, 75, 100].forEach(m => {
    const dot = document.createElement('div');
    dot.className  = 'mdot';
    dot.title      = m + '% milestone';
    dot.style.cssText = `
      background: ${pct >= m ? '#4DC9FF' : '#2A1F5A'};
      width:  ${pct >= m ? 10 : 6}px;
      height: ${pct >= m ? 10 : 6}px;
    `;
    mw.appendChild(dot);
  });
}
 
/* ── Category filter pills ────────────────────────────────── */
function buildCatRow() {
  const row = document.getElementById('cat-row');
  row.innerHTML = '';
 
  /* "All" pill */
  const allPill = document.createElement('div');
  allPill.className   = 'cpill' + (catFilter === 'all' ? ' sel-cat' : '');
  allPill.style.borderColor = catFilter === 'all' ? 'var(--a2)' : 'transparent';
  allPill.innerHTML   = '<span class="cpill-dot" style="background:var(--a2)"></span>All';
  allPill.onclick     = () => { catFilter = 'all'; render(); };
  row.appendChild(allPill);
 
  /* One pill per category */
  Object.entries(CATS).forEach(([key, cat]) => {
    const pill = document.createElement('div');
    pill.className        = 'cpill' + (catFilter === key ? ' sel-cat' : '');
    pill.style.borderColor = catFilter === key ? cat.color : 'transparent';
    pill.innerHTML        = `<span class="cpill-dot" style="background:${cat.color}"></span>${cat.label}`;
    pill.onclick          = () => { catFilter = key; render(); };
    row.appendChild(pill);
  });
}
 
/* ── Filter + Sort pipeline ───────────────────────────────── */
function getVisible() {
  let list = [...tasks];
 
  /* Search */
  if (searchQ) {
    list = list.filter(t =>
      t.text.toLowerCase().includes(searchQ) ||
      (t.note || '').toLowerCase().includes(searchQ)
    );
  }
 
  /* Category */
  if (catFilter !== 'all') list = list.filter(t => t.cat === catFilter);
 
  /* Status filter */
  if      (filter === 'active')  list = list.filter(t => !t.done);
  else if (filter === 'done')    list = list.filter(t =>  t.done);
  else if (filter === 'starred') list = list.filter(t =>  t.star);
  else if (filter === 'overdue') list = list.filter(isOverdue);
 
  /* Sort */
  if      (sortBy === 'oldest') list.sort((a, b) => a.created - b.created);
  else if (sortBy === 'due')    list.sort((a, b) => {
    if (!a.due && !b.due) return 0;
    if (!a.due) return 1;
    if (!b.due) return -1;
    return a.due.localeCompare(b.due);
  });
  else if (sortBy === 'pri')   list.sort((a, b) => PRI[a.pri].order - PRI[b.pri].order);
  else if (sortBy === 'alpha') list.sort((a, b) => a.text.localeCompare(b.text));
  else                         list.sort((a, b) => b.created - a.created); /* newest */
 
  return list;
}
 
/* ── Build a single task card element ─────────────────────── */
function buildCard(t) {
  const cat     = CATS[t.cat]  || CATS.other;
  const pri     = PRI[t.pri]   || PRI.normal;
  const ov      = isOverdue(t);
  const tod     = isToday(t);
  const subs    = t.subs || [];
  const doneSubs = subs.filter(s => s.done).length;
  const dueFmt  = fmtDue(t.due);
 
  const card = document.createElement('div');
  card.className   = 'task-card' + (t.done ? ' done-card' : '');
  card.dataset.id  = t.id;
  card.draggable   = true;
 
  /* ---- Inner HTML ---- */
  card.innerHTML = `
    <div class="tc-accent" style="background:linear-gradient(90deg,${cat.color},${pri.color})"></div>
    <div class="tc-body">
      <div class="tc-top">
 
        <!-- Checkbox -->
        <div class="check-box${t.done ? ' checked' : ''}" data-id="${t.id}"
             style="${t.done ? 'background:linear-gradient(135deg,' + cat.color + ',' + pri.color + ')' : ''}">
          <i class="ti ti-check"></i>
        </div>
 
        <!-- Content -->
        <div class="tc-content">
          ${editId === t.id
            ? `<input class="tc-edit-inp" id="edit-i"
                      value="${t.text.replace(/"/g, '&quot;')}"
                      data-id="${t.id}">`
            : `<div class="tc-title${t.done ? ' struck' : ''}">${escHtml(t.text)}</div>`
          }
          ${t.note ? `<div class="tc-note">${escHtml(t.note)}</div>` : ''}
          <div class="tc-tags">
            <span class="tc-cat" style="background:${cat.bg};color:${cat.color}">
              <i class="ti ${cat.icon}" style="font-size:10px"></i>${cat.label}
            </span>
            <span class="tc-pri" style="background:${pri.bg};color:${pri.color}">${pri.label}</span>
            ${dueFmt
              ? `<span class="tc-due${ov ? ' overdue' : tod ? ' today' : ''}">
                   <i class="ti ti-calendar-event" style="font-size:9px"></i>
                   ${ov ? 'Overdue: ' : tod ? 'Today: ' : ''}${dueFmt}
                 </span>`
              : ''
            }
          </div>
        </div>
 
        <!-- Action buttons (visible on hover) -->
        <div class="tc-actions">
          <button class="act drag-a"                        title="Drag to reorder"><i class="ti ti-grip-vertical"></i></button>
          <button class="act star-a${t.star ? ' starred' : ''}" data-id="${t.id}" title="Star">   <i class="ti ti-star"></i></button>
          <button class="act edit-a"  data-id="${t.id}"    title="Edit">           <i class="ti ti-pencil"></i></button>
          <button class="act del-a"   data-id="${t.id}"    title="Delete">         <i class="ti ti-trash"></i></button>
        </div>
 
      </div><!-- /.tc-top -->
 
      <!-- Bottom row: date + subtasks -->
      <div class="tc-bottom">
        <div class="tc-date">
          <i class="ti ti-clock" style="font-size:10px"></i>
          ${new Date(t.created).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
        </div>
        ${subs.length
          ? `<div class="tc-subtasks">
               <i class="ti ti-list-check" style="font-size:10px"></i>
               ${doneSubs}/${subs.length} subtasks
               ${subs.slice(0, 6).map(s =>
                 `<span class="sub-pill${s.done ? ' done-sub' : ''}"></span>`
               ).join('')}
             </div>`
          : '<div></div>'
        }
      </div>
 
    </div><!-- /.tc-body -->
  `;
 
  /* ---- Drag-and-drop ---- */
  card.addEventListener('dragstart', () => {
    dragId = t.id;
    setTimeout(() => card.classList.add('dragging'), 0);
  });
 
  card.addEventListener('dragend', () => {
    card.classList.remove('dragging');
    dragId = null;
    document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
  });
 
  card.addEventListener('dragover', e => {
    e.preventDefault();
    if (dragId !== t.id) card.classList.add('drag-over');
  });
 
  card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
 
  card.addEventListener('drop', e => {
    e.preventDefault();
    card.classList.remove('drag-over');
    if (dragId && dragId !== t.id) {
      const fromIdx = tasks.findIndex(x => x.id === dragId);
      const toIdx   = tasks.findIndex(x => x.id === t.id);
      if (fromIdx > -1 && toIdx > -1) {
        const [moved] = tasks.splice(fromIdx, 1);
        tasks.splice(toIdx, 0, moved);
        save();
        render();
      }
    }
  });
 
  return card;
}
 
/* ── Main render ──────────────────────────────────────────── */
function render() {
  buildCatRow();
  updateStats();
 
  const list    = document.getElementById('task-list');
  const visible = getVisible();
  list.innerHTML = '';
 
  if (!visible.length) {
    const emptyIcons = { all: '🚀', active: '🎉', done: '🎊', starred: '⭐', overdue: '⏰' };
    const emptyMsgs  = {
      all:     'No tasks yet — launch your first mission above!',
      active:  'All missions complete! 🎉',
      done:    'Nothing done yet — get going!',
      starred: 'Star tasks to pin them here ⭐',
      overdue: "No overdue tasks — you're on track!",
    };
    list.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">${emptyIcons[filter] || '🚀'}</div>
        <div class="empty-msg">${emptyMsgs[filter] || 'Nothing here'}</div>
      </div>`;
    return;
  }
 
  visible.forEach(t => list.appendChild(buildCard(t)));
 
  /* Re-focus inline edit input if active */
  if (editId) {
    const inp = document.getElementById('edit-i');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }
}
 
/* ── Add task ─────────────────────────────────────────────── */
function addTask() {
  const taskInp = document.getElementById('task-inp');
  const text    = taskInp.value.trim();
  if (!text) return;
 
  const note    = document.getElementById('note-inp').value.trim();
  const cat     = document.getElementById('cat-sel').value;
  const pri     = document.getElementById('pri-sel').value;
  const due     = document.getElementById('due-inp').value || null;
  const subRaw  = document.getElementById('subtask-inp').value;
  const subs    = subRaw
    ? subRaw.split(',').map(s => s.trim()).filter(Boolean).map(s => ({ text: s, done: false }))
    : [];
 
  tasks.unshift({
    id:      uid(),
    text,
    note,
    cat,
    pri,
    due,
    subs,
    done:    false,
    star:    false,
    created: Date.now(),
  });
 
  save();
 
  /* Clear inputs */
  taskInp.value                                   = '';
  document.getElementById('note-inp').value       = '';
  document.getElementById('due-inp').value        = '';
  document.getElementById('subtask-inp').value    = '';
 
  render();
  showToast('Task launched 🚀');
}
 
/* ── Event listeners ──────────────────────────────────────── */
 
/* Add task */
document.getElementById('add-btn').addEventListener('click', addTask);
document.getElementById('task-inp').addEventListener('keydown', e => {
  if (e.key === 'Enter') addTask();
});
 
/* Search */
document.getElementById('search-inp').addEventListener('input', e => {
  searchQ = e.target.value.toLowerCase().trim();
  render();
});
 
/* Sort */
document.getElementById('sort-sel').addEventListener('change', e => {
  sortBy = e.target.value;
  render();
});
 
/* Status filters */
document.querySelectorAll('.fbtn').forEach(btn => {
  btn.addEventListener('click', () => {
    filter = btn.dataset.f;
    document.querySelectorAll('.fbtn').forEach(b => b.classList.remove('act'));
    btn.classList.add('act');
    render();
  });
});
 
/* Clear done */
document.getElementById('clear-done').addEventListener('click', () => {
  const n = tasks.filter(t => t.done).length;
  tasks = tasks.filter(t => !t.done);
  save();
  render();
  if (n) showToast(`Cleared ${n} completed task${n > 1 ? 's' : ''}`);
});
 
/* Delegated click handler for task list actions */
document.getElementById('task-list').addEventListener('click', e => {
  const checkBox = e.target.closest('.check-box');
  const editBtn  = e.target.closest('.edit-a');
  const delBtn   = e.target.closest('.del-a');
  const starBtn  = e.target.closest('.star-a');
 
  if (checkBox) {
    const t = tasks.find(x => x.id === checkBox.dataset.id);
    if (t) { t.done = !t.done; save(); render(); showToast(t.done ? '✅ Marked done' : '↩ Marked active'); }
  }
 
  if (editBtn) {
    editId = editId === editBtn.dataset.id ? null : editBtn.dataset.id;
    render();
  }
 
  if (delBtn) {
    const idx = tasks.findIndex(x => x.id === delBtn.dataset.id);
    if (idx > -1) { tasks.splice(idx, 1); save(); render(); showToast('Task deleted'); }
  }
 
  if (starBtn) {
    const t = tasks.find(x => x.id === starBtn.dataset.id);
    if (t) { t.star = !t.star; save(); render(); showToast(t.star ? '⭐ Starred' : 'Unstarred'); }
  }
});
 
/* Inline edit — keyboard */
document.getElementById('task-list').addEventListener('keydown', e => {
  if (!e.target.matches('.tc-edit-inp')) return;
  if (e.key === 'Enter') {
    const v = e.target.value.trim();
    if (v) { const t = tasks.find(x => x.id === e.target.dataset.id); if (t) t.text = v; }
    editId = null; save(); render(); showToast('✏️ Updated');
  }
  if (e.key === 'Escape') { editId = null; render(); }
});
 
/* Inline edit — blur to save */
document.getElementById('task-list').addEventListener('blur', e => {
  if (!e.target.matches('.tc-edit-inp')) return;
  const v = e.target.value.trim();
  if (v) { const t = tasks.find(x => x.id === e.target.dataset.id); if (t) t.text = v; }
  editId = null; save(); render();
}, true);
 
/* ── Date badge ───────────────────────────────────────────── */
document.getElementById('date-badge').textContent =
  new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
 
/* ============================================================
   AURORA CANVAS ANIMATION
   ============================================================ */
(function initAurora() {
  const canvas = document.getElementById('aurora');
  const ctx    = canvas.getContext('2d');
  let W, H, pts = [];
 
  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
 
  function initPoints() {
    pts = [
      { x: W * .15, y: H * .20, r: Math.min(W, H) * .50, vx:  .20, vy:  .10, hue: 270 },
      { x: W * .75, y: H * .15, r: Math.min(W, H) * .42, vx: -.15, vy:  .12, hue: 310 },
      { x: W * .50, y: H * .70, r: Math.min(W, H) * .45, vx:  .11, vy: -.15, hue: 190 },
      { x: W * .85, y: H * .60, r: Math.min(W, H) * .35, vx: -.18, vy: -.09, hue:  50 },
    ];
  }
 
  function loop() {
    ctx.clearRect(0, 0, W, H);
 
    pts.forEach(p => {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      g.addColorStop(0, `hsla(${p.hue}, 80%, 60%, 0.22)`);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
 
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < -p.r / 2 || p.x > W + p.r / 2) p.vx *= -1;
      if (p.y < -p.r / 2 || p.y > H + p.r / 2) p.vy *= -1;
      p.hue = (p.hue + 0.07) % 360;
    });
 
    requestAnimationFrame(loop);
  }
 
  window.addEventListener('resize', () => { resize(); initPoints(); });
  resize();
  initPoints();
  loop();
})();
 
/* ── Initial render ───────────────────────────────────────── */
render();
 