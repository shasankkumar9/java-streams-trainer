(() => {
'use strict';
const $ = (s, root = document) => root.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

// ------------------------------------------------------------------ persistence
const DEFAULTS = { theme: 'dark', fontSize: 15, tabSize: 4, wrap: true, wrapDefaulted: false, lineNumbers: true, autoClose: true, activeLine: true, showTimer: true, hidePatterns: true, sbw: null, pw: null, sbHidden: false, suggestions: 'off', fillParams: true, javaLevel: null };
let store = (() => {
  try { const s = JSON.parse(localStorage.getItem('jst.v1')); const st = { ...DEFAULTS, ...(s && s.settings) };
    if (!st.wrapDefaulted) { st.wrap = true; st.wrapDefaulted = true; }   // wrapping used to be off by default and was saved that way
    if (typeof st.suggestions === 'boolean') st.suggestions = st.suggestions ? 'auto' : 'off';   // old on/off checkbox
    return { settings: st, progress: (s && s.progress) || {}, last: s && s.last }; }
  catch (e) { return { settings: { ...DEFAULTS }, progress: {}, last: null }; }
})();
const save = () => { try { localStorage.setItem('jst.v1', JSON.stringify(store)); } catch (e) { /* private mode etc. */ } };
const prog = id => {
  const p = store.progress[id] || (store.progress[id] = {});
  // progress saved before language levels existed was judged on Java 17+: record it as solved on 17
  if (p.solved && !p.solvedOn) p.solvedOn = { 17: { at: p.solvedAt || Date.now(), sec: p.solveSec != null ? p.solveSec : null } };
  return p;
};
const solvedOn = (p, lvl) => !!(p.solvedOn && p.solvedOn[lvl]);

// ------------------------------------------------------------------ state
let DATA = null, QS = [], LEVELS = [], cur = null, filter = 'all', busy = false;
const EXAMPLES = {};   // question id -> examples (computed lazily by the server)
const level = () => LEVELS.find(l => l.id === +store.settings.javaLevel) || LEVELS[0];
let cm, headMark, footMark, hdrLines = 0, ptab = 'desc';
let timerSec = 0, timerHandle = null, saveT = null, spinT = null;

// ------------------------------------------------------------------ tiny markdown
function md(t) {
  const inline = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  const out = []; let para = [], list = false;
  const flush = () => { if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; } };
  for (const raw of t.split('\n')) {
    const l = raw.trim();
    if (!l) { flush(); if (list) { out.push('</ul>'); list = false; } continue; }
    if (l.startsWith('- ')) { flush(); if (!list) { out.push('<ul>'); list = true; } out.push('<li>' + inline(l.slice(2)) + '</li>'); }
    else para.push(l);
  }
  flush(); if (list) out.push('</ul>');
  return out.join('');
}
function code(text) {
  const pre = h('pre', 'hl cm-s-' + (store.settings.theme === 'dark' ? 'material-darker' : 'eclipse'));
  CodeMirror.runMode(text, 'text/x-java', pre);
  return pre;
}
const fmtTime = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
const today = () => new Date().toDateString();

// ------------------------------------------------------------------ init
async function init() {
  const [cfg, res] = await Promise.all([fetch('/api/config', { cache: 'no-store' }).then(r => r.json()), fetch('/api/questions', { cache: 'no-store' })]);
  LEVELS = cfg.levels;
  if (!LEVELS.some(l => l.id === +store.settings.javaLevel)) store.settings.javaLevel = cfg.defaultLevel;
  DATA = await res.json();
  QS = DATA.questions;

  cm = CodeMirror($('#editor'), {
    mode: 'text/x-java', lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: false, matchBrackets: true,
    autoCloseBrackets: true, styleActiveLine: true, lineWrapping: false, viewportMargin: 30,
    extraKeys: {
      Tab: c => Completion.tab(c) || (c.somethingSelected() ? c.indentSelection('add') : c.replaceSelection(' '.repeat(c.getOption('indentUnit')), 'end')),
      'Ctrl-Space': c => Completion.trigger(c, true),
      Esc: c => { Completion.reset(c); return CodeMirror.Pass; },
      'Shift-Tab': c => c.indentSelection('subtract'),
      'Ctrl-S': saveDraft, 'Cmd-S': saveDraft,
      'Ctrl-/': toggleComment, 'Cmd-/': toggleComment,
      "Ctrl-'": () => runCode('run'), "Cmd-'": () => runCode('run'),
      'Ctrl-Enter': () => runCode('submit'), 'Cmd-Enter': () => runCode('submit'),
    },
  });
  // wrapped lines continue under their own indentation (plus one level) instead of at column 0
  cm.on('renderLine', (c, line, el) => {
    if (!c.getOption('lineWrapping')) return;
    const col = Math.min(CodeMirror.countColumn(line.text, null, c.getOption('tabSize')) + 4, 24), px = col * c.defaultCharWidth();
    el.style.textIndent = -px + 'px';
    el.style.paddingLeft = (4 + px) + 'px';   // 4 = CodeMirror's own line padding
  });
  cm.on('change', () => { clearErrLines(); setSaveState(false); clearTimeout(saveT); saveT = setTimeout(saveDraft, 350); });
  window.addEventListener('beforeunload', () => saveDraft());
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveDraft(); });

  // guess select
  const g = $('#guess');
  g.innerHTML = '<option value="">— which pattern? —</option>' + Object.entries(DATA.patterns).map(([n, name]) => `<option value="${n}">${n}. ${esc(name)}</option>`).join('');
  g.onchange = () => { if (cur) { prog(cur.id).guess = g.value; save(); } };

  Completion.init(cm, {
    mode: () => store.settings.suggestions,
    fill: () => store.settings.fillParams,
    level: () => level().id,
    inBody: pos => pos.line >= hdrLines && footMark && pos.line <= footMark.find().from.line,
  });
  bindUI();
  initLevel();
  applySettings();
  const startId = store.last && QS.find(q => q.id === store.last) ? store.last : (QS.find(q => !prog(q.id).solved) || QS[0]).id;
  openQuestion(startId);
  renderSidebar(); renderProgress();
  try { if (sessionStorage.getItem('jst.reset')) { sessionStorage.removeItem('jst.reset'); toast('All progress was reset'); } } catch (e) { /* private mode etc. */ }
}

// ------------------------------------------------------------------ popups (SweetAlert2, vendored)
// heightAuto: false, or SweetAlert2 resizes <body> and breaks the full-height layout
const ask = (title, text, confirmText, danger) => Swal.fire({
  title, text, icon: danger ? 'warning' : 'question', heightAuto: false,
  showCancelButton: true, confirmButtonText: confirmText, focusCancel: !!danger, reverseButtons: true,
  buttonsStyling: false, customClass: { confirmButton: 'btn ' + (danger ? 'danger' : 'primary'), cancelButton: 'btn ghost' },
}).then(r => r.isConfirmed);
const toast = title => Swal.fire({ toast: true, position: 'bottom-end', icon: 'success', title, showConfirmButton: false, timer: 2200, timerProgressBar: true });

// ------------------------------------------------------------------ UI bindings
function bindUI() {
  $('#runBtn').onclick = () => runCode('run');
  $('#submitBtn').onclick = () => runCode('submit');
  $('#fmtBtn').onclick = () => { formatBody(); toast('Code formatted'); };
  $('#resetBtn').onclick = async () => {
    const q = cur;
    if (!await ask('Restore the starter code?', 'Your current code for this question will be lost.', 'Restore', true)) return;
    delete prog(q.id).draft; save(); loadEditor(q); toast('Starter code restored');
  };
  $('#prevBtn').onclick = () => step(-1);
  $('#nextBtn').onclick = () => step(1);
  $('#menuBtn').onclick = toggleSidebar;
  initResize();
  $('#search').oninput = renderSidebar;
  $('#filters').onclick = e => { const b = e.target.closest('button'); if (!b) return; filter = b.dataset.f; document.querySelectorAll('#filters button').forEach(x => x.classList.toggle('on', x === b)); renderSidebar(); };
  $('#ptabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; ptab = b.dataset.t; renderProblem(); };
  $('#helpBtn').onclick = () => $('#help').showModal();
  // settings tooltips: the popover attribute handles click / Esc / outside click, this only places it by its button
  document.querySelectorAll('.tip').forEach(t => t.addEventListener('toggle', e => {
    if (e.newState !== 'open') return;
    const r = document.querySelector(`[popovertarget="${t.id}"]`).getBoundingClientRect(), below = r.bottom + 6;
    t.style.left = Math.max(8, Math.min(r.left, innerWidth - t.offsetWidth - 8)) + 'px';
    t.style.top = (below + t.offsetHeight > innerHeight - 8 ? Math.max(8, r.top - t.offsetHeight - 6) : below) + 'px';
  }));
  $('#settingsBtn').onclick = () => { syncSettingsForm(); $('#settings').showModal(); };
  for (const k of Object.keys(DEFAULTS)) {
    const el = $('#s_' + k); if (!el) continue;
    el.onchange = el.oninput = () => {
      const v = el.type === 'checkbox' ? el.checked : (el.type === 'range' || k === 'tabSize' ? +el.value : el.value);
      store.settings[k] = v; save(); applySettings(); if (k === 'hidePatterns') renderSidebar(); if (k === 'theme') renderProblem(); if (k === 'suggestions') Completion.reset(cm);
      if (k === 'fontSize') $('#s_fontSizeVal').textContent = v + ' px';
    };
  }
  $('#resetProgress').onclick = async () => {
    $('#settings').close();   // a modal <dialog> sits above everything else, including the popup
    if (!await ask('Reset all progress?', 'This deletes all saved progress, drafts and timers.', 'Delete everything', true)) { $('#settings').showModal(); return; }
    store.progress = {}; store.last = null; save();
    try { sessionStorage.setItem('jst.reset', '1'); } catch (e) { /* private mode etc. */ }
    location.reload();
  };
  $('#timer').onclick = () => { if (timerHandle) stopTimer(); else startTimer(); };
  // splitter
  const sp = $('#split'); let drag = false;
  sp.addEventListener('pointerdown', e => { drag = true; sp.setPointerCapture(e.pointerId); });
  sp.addEventListener('pointermove', e => {
    if (!drag) return; const r = $('#work').getBoundingClientRect();
    $('#results').style.height = Math.min(Math.max(r.bottom - e.clientY, 90), r.height - 220) + 'px'; cm.refresh();
  });
  sp.addEventListener('pointerup', () => { drag = false; });
  document.addEventListener('visibilitychange', () => { /* timer ticks only while visible */ });
  window.addEventListener('keydown', e => { if (e.key === 'Escape') $('#sidebar').classList.remove('open'); });
}

// ------------------------------------------------------------------ panel resize + sidebar toggle
const narrow = () => matchMedia('(max-width: 1400px)').matches;
function toggleSidebar() {
  if (narrow()) { $('#sidebar').classList.toggle('open'); return; }   // overlay drawer on small screens
  store.settings.sbHidden = !store.settings.sbHidden; save(); applySidebar();
}
function applySidebar() { $('#app').classList.toggle('sb-collapsed', !!store.settings.sbHidden); cm && cm.refresh(); }
function initResize() {
  const S = store.settings, root = document.documentElement.style;
  const setVar = (k, v) => v ? root.setProperty('--' + k, v + 'px') : root.removeProperty('--' + k);
  setVar('sbw', S.sbw); setVar('pw', S.pw); applySidebar();
  const drag = (handle, key, calc) => {
    handle.onpointerdown = e => { handle.setPointerCapture(e.pointerId); handle.classList.add('on'); document.body.classList.add('resizing'); };
    handle.onpointermove = e => { if (!handle.hasPointerCapture(e.pointerId)) return; S[key] = Math.round(calc(e.clientX)); setVar(key, S[key]); cm && cm.refresh(); };
    handle.onpointerup = () => { handle.classList.remove('on'); document.body.classList.remove('resizing'); save(); cm && cm.refresh(); };
    handle.ondblclick = () => { S[key] = null; setVar(key, null); save(); cm && cm.refresh(); };
  };
  const app = $('#app');
  drag($('#sbSplit'), 'sbw', x => Math.max(180, Math.min(520, x - app.getBoundingClientRect().left)));
  drag($('#probSplit'), 'pw', x => {
    const left = $('#problem').getBoundingClientRect().left;
    return Math.max(280, Math.min(app.getBoundingClientRect().width - 380, x - left));
  });
}

// ------------------------------------------------------------------ language level
function initLevel() {
  const sel = $('#level');
  sel.innerHTML = LEVELS.map(l => `<option value="${l.id}">${esc(l.label)}</option>`).join('');
  sel.value = level().id;
  sel.hidden = LEVELS.length < 2;
  sel.onchange = () => {
    if (busy) { sel.value = level().id; return; }
    saveDraft();                                  // keep the learner's code ...
    store.settings.javaLevel = +sel.value; save();
    loadEditor(cur);                              // ... only the locked "// Java N" header line changes
    paintLevel(); renderSidebar();
    $('#results').innerHTML = `<div class="placeholder">Switched to <b>${esc(level().label)}</b>. Your code is unchanged — press <b>Run</b> or <b>Submit</b> to compile it at this level.</div>`;
  };
  paintLevel();
}
function paintLevel() {
  const b = $('#levelBadge'), l = level(), ok = cur && solvedOn(prog(cur.id), l.id);
  b.textContent = l.label + (ok ? ' ✓' : '');
  b.classList.toggle('lvl-ok', !!ok);
  b.title = ok ? `Solved on ${l.label}` : `Active language level: javac --release ${l.id}`;
}
const levelHeader = q => '// ' + level().label + '\n' + q.header;   // must match JudgeService.solutionSource

function syncSettingsForm() {
  for (const [k, v] of Object.entries(store.settings)) {
    const el = $('#s_' + k); if (!el) continue;
    if (el.type === 'checkbox') el.checked = v; else el.value = v;
  }
  $('#s_fontSizeVal').textContent = store.settings.fontSize + ' px';
}

function applySettings() {
  const s = store.settings;
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.style.setProperty('--code-size', s.fontSize + 'px');
  cm.setOption('theme', s.theme === 'dark' ? 'material-darker' : 'eclipse');
  cm.setOption('tabSize', +s.tabSize); cm.setOption('indentUnit', +s.tabSize);
  cm.setOption('lineWrapping', !!s.wrap); cm.setOption('lineNumbers', !!s.lineNumbers);
  cm.setOption('autoCloseBrackets', !!s.autoClose); cm.setOption('styleActiveLine', !!s.activeLine);
  $('#timer').hidden = !s.showTimer;
  cm.refresh();
}

// ------------------------------------------------------------------ sidebar / progress
function statusOf(q) { const p = prog(q.id); return p.solved ? 'solved' : (p.attempts ? 'tried' : ''); }

function renderSidebar() {
  const box = $('#list'); box.innerHTML = '';
  const term = $('#search').value.trim().toLowerCase();
  const vis = QS.filter(q => {
    const p = prog(q.id);
    if (filter === 'todo' && p.solved) return false;
    if (filter === 'done' && !p.solved) return false;
    if (filter === 'anchor' && !q.anchor) return false;
    if (term && !(`q${q.id} ${q.id} ${q.title}`.toLowerCase().includes(term))) return false;
    return true;
  });
  if (!vis.length) { box.append(h('div', 'empty', 'No questions match.')); return; }
  const groupOf = q => store.settings.hidePatterns ? 'Questions ' + (Math.floor((q.id - 1) / 10) * 10 + 1) + '–' + (Math.floor((q.id - 1) / 10) * 10 + 10) : `Pattern ${q.pattern} · ${q.patternName}`;
  let last = null;
  for (const q of vis) {
    const gname = groupOf(q);
    if (gname !== last) { box.append(h('div', 'grp', esc(gname))); last = gname; }
    const p = prog(q.id), st = statusOf(q);
    const redo = q.anchor && p.solved && p.solvedAt && Date.now() - p.solvedAt > 7 * 864e5;
    const b = h('button', 'qi ' + st + (cur && cur.id === q.id ? ' active' : ''),
      `<span class="st">${st === 'solved' ? '✓' : st === 'tried' ? '●' : '○'}</span><span class="n">${q.id}</span><span class="t">${esc(q.title)}</span>` +
      (redo ? '<span class="redo" title="Anchor question solved over a week ago — redo it cold">↻</span>' : '') + (q.anchor ? '<span class="star" title="Anchor question">★</span>' : '') +
      (LEVELS.length > 1 && LEVELS.every(l => solvedOn(p, l.id)) ? `<span class="both" title="Solved on ${LEVELS.map(l => l.label).join(' and ')}">${LEVELS.map(l => l.id).join('+')}</span>` : ''));
    b.onclick = () => { openQuestion(q.id); $('#sidebar').classList.remove('open'); };
    box.append(b);
  }
  const act = box.querySelector('.qi.active'); if (act) act.scrollIntoView({ block: 'nearest' });
}

function renderProgress() {
  const solved = QS.filter(q => prog(q.id).solved).length;
  $('#barFill').style.width = (solved / QS.length * 100) + '%';
  $('#progText').textContent = `${solved} / ${QS.length} solved`;
  const t = QS.filter(q => prog(q.id).solved && prog(q.id).solvedAt && new Date(prog(q.id).solvedAt).toDateString() === today()).length;
  const chip = $('#todayChip'); chip.textContent = `Today ${t}/5`; chip.classList.toggle('done', t >= 5);
}

function step(d) { const i = QS.findIndex(q => q.id === cur.id) + d; if (i >= 0 && i < QS.length) openQuestion(QS[i].id); }

// ------------------------------------------------------------------ question view
function openQuestion(id) {
  if (cur) saveDraft();
  cur = QS.find(q => q.id === id);
  store.last = id; save();
  ptab = 'desc';
  const p = prog(id);
  $('#guess').value = p.guess || '';
  timerSec = p.elapsed || 0;
  loadEditor(cur);
  renderProblem();
  $('#results').innerHTML = '<div class="placeholder">Write your stream pipeline in the editable area, then <b>Run</b> (sample tests) or <b>Submit</b> (all tests, incl. hidden).<br><span class="kbd">Ctrl/⌘ + \'</span> run &nbsp; <span class="kbd">Ctrl/⌘ + Enter</span> submit</div>';
  p.solved ? stopTimer() : startTimer();
  paintTimer();
  paintLevel();
  renderSidebar();
}

function renderProblem() {
  const q = cur, p = prog(q.id);
  $('#qNum').textContent = 'Q' + q.id;
  $('#qTitle').textContent = q.title;
  document.querySelectorAll('#ptabs button').forEach(b => b.classList.toggle('on', b.dataset.t === ptab));
  const box = $('#pbody'); box.innerHTML = ''; box.scrollTop = 0;

  if (ptab === 'desc') {
    const tags = h('div', 'tags');
    if (q.anchor) tags.append(h('span', 'tag star', '★ anchor question'));
    if (p.solved || !store.settings.hidePatterns) tags.append(h('span', 'tag', `Pattern ${q.pattern} · ${esc(q.patternName)}`));
    tags.append(h('span', 'tag', '⏱ target 5–8 min'));
    if (!q.requiresStreams) tags.append(h('span', 'tag', 'loop allowed'));
    if (p.solved) tags.append(h('span', 'tag', `✓ solved${p.solveSec != null ? ' in ' + fmtTime(p.solveSec) : ''}`));
    const lv = LEVELS.filter(l => solvedOn(p, l.id)).map(l => l.label);
    if (lv.length) tags.append(h('span', 'tag', `on ${lv.join(' · ')}`));
    box.append(tags);
    box.insertAdjacentHTML('beforeend', md(q.text));
    box.append(h('h3', null, 'Method you implement'));
    const sig = q.header.split('\n').filter(l => l.includes('public static')).join('\n').trim();
    box.append(code(sig.replace(/\{$/, '').trim()));
    if (q.constraints.length) {
      box.append(h('h3', null, 'Constraints'));
      box.insertAdjacentHTML('beforeend', '<ul>' + q.constraints.map(c => `<li>${esc(c)}</li>`).join('') + '</ul>');
    }
    box.append(h('h3', null, 'Examples'));
    const exBox = h('div'); box.append(exBox);
    loadExamples(q, exBox);
    box.append(h('div', 'callout', `<b>${q.cases} test cases</b> — ${q.visible} samples shown on <b>Run</b>, ${q.cases - q.visible} hidden ones added on <b>Submit</b> (edge cases!).`));
  } else if (ptab === 'models') {
    box.append(h('p', null, 'These classes already exist — use them directly (same package, no imports needed).'));
    box.append(code(DATA.models));
  } else {
    if (!p.revealed && !p.solved) {
      const d = h('div', 'locked', '🔒 The answer key is hidden.<br>The playbook says: attempt it first, say the pattern + collector out loud, <i>then</i> check.<br>');
      const b = h('button', 'btn', 'Reveal answer key'); b.onclick = async () => {
        if (!await ask('Reveal the answer key?', 'This shows the pattern and reference solution. Tip: try for the full 5–8 minutes first.', 'Reveal')) return;
        p.revealed = true; save(); renderProblem(); renderSidebar();
      };
      d.append(b); box.append(d);
    } else {
      box.append(h('h3', null, 'Pattern'));
      box.append(h('p', null, `<b>Pattern ${q.pattern}</b> — ${esc(q.patternName)}`));
      box.append(h('h3', null, 'Collector / key idea'));
      box.append(h('p', null, `<code>${esc(q.collector)}</code>`));
      if (q.note) { box.append(h('h3', null, 'Think about it')); box.insertAdjacentHTML('beforeend', '<div class="callout">' + md(q.note) + '</div>'); }
      box.append(h('h3', null, 'Reference solution'));
      const sig = q.header.split('\n').filter(l => l.includes('public static')).join('\n').trim();
      box.append(code(sig + '\n' + q.refBody.split('\n').map(l => '    ' + l).join('\n') + '\n}'));
    }
  }
}

/** Examples come from the reference solution and are computed on first use by the server (then cached). */
function loadExamples(q, into) {
  const paint = list => {
    if (!into.isConnected) return;
    into.innerHTML = '';
    list.forEach((ex, i) => {
      const d = h('div', 'ex');
      d.append(h('div', 'lbl', `Example ${i + 1} — input`)); const a = h('pre'); a.textContent = ex.input; d.append(a);
      d.append(h('div', 'lbl', 'Expected output')); const b = h('pre'); b.textContent = ex.expected; d.append(b);
      into.append(d);
    });
  };
  if (EXAMPLES[q.id]) return paint(EXAMPLES[q.id]);
  into.append(h('div', 'placeholder', 'Computing examples…'));
  fetch('/api/examples?id=' + q.id).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(list => { EXAMPLES[q.id] = list; paint(list); })
    .catch(e => { if (into.isConnected) into.innerHTML = '<div class="placeholder">Could not compute the examples (' + esc(e) + '). Run still works.</div>'; });
}

// ------------------------------------------------------------------ editor
function loadEditor(q) {
  const p = prog(q.id);
  const body = p.draft != null ? p.draft : q.starter.replace(/\n$/, '');
  const header = levelHeader(q);
  hdrLines = (header.match(/\n/g) || []).length;
  cm.operation(() => {
    cm.setValue(header + body + '\n' + q.footer);
    cm.clearHistory();
    const k = body.split('\n').length, lastBody = hdrLines + k - 1;
    const last = cm.lastLine();
    headMark = cm.markText({ line: 0, ch: 0 }, { line: hdrLines, ch: 0 }, { readOnly: true, inclusiveLeft: true, inclusiveRight: false, className: 'ro-text' });
    footMark = cm.markText({ line: lastBody, ch: cm.getLine(lastBody).length }, { line: last, ch: cm.getLine(last).length }, { readOnly: true, inclusiveLeft: false, inclusiveRight: true, className: 'ro-text' });
    for (let i = 0; i < hdrLines; i++) cm.addLineClass(i, 'background', 'ro-line');
    for (let i = lastBody + 1; i <= last; i++) cm.addLineClass(i, 'background', 'ro-line');
    cm.setCursor({ line: lastBody, ch: cm.getLine(lastBody).length });
  });
  cm.scrollIntoView({ line: hdrLines, ch: 0 }, 60);
  cm.refresh();
  setTimeout(() => cm.focus(), 0);
}

function getBody() { return cm.getRange({ line: hdrLines, ch: 0 }, footMark.find().from); }
function saveDraft() {
  if (!cur) return;
  clearTimeout(saveT);
  const p = prog(cur.id); p.draft = getBody(); p.elapsed = timerSec; save();
  setSaveState(true);
}
function setSaveState(saved) {
  const el = $('#saveState'); if (!el) return;
  el.textContent = saved ? '✓ Saved ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Unsaved…';
  el.classList.toggle('amber', !saved);
}

function formatBody() {
  const f = footMark.find().from;
  cm.operation(() => { for (let i = hdrLines; i <= f.line; i++) cm.indentLine(i, 'smart'); });
}

// Toggle `//` on every selected line (or the cursor line). Blank lines are ignored; if all non-blank lines are commented, uncomment.
function toggleComment(c) {
  const lines = new Set();
  c.listSelections().forEach(s => {
    let to = s.to().line;
    if (to > s.from().line && s.to().ch === 0) to--;   // selection ending at column 0 doesn't include that line
    for (let i = s.from().line; i <= to; i++) lines.add(i);
  });
  const nb = [...lines].filter(i => c.getLine(i).trim());
  if (!nb.length) return;
  const un = nb.every(i => /^\s*\/\//.test(c.getLine(i)));
  const indent = Math.min(...nb.map(i => c.getLine(i).search(/\S/)));
  c.operation(() => nb.forEach(i => {
    const t = c.getLine(i);
    if (un) { const m = /^(\s*)\/\/ ?/.exec(t); c.replaceRange(m[1], { line: i, ch: 0 }, { line: i, ch: m[0].length }); }
    else c.replaceRange('// ', { line: i, ch: indent });
  }));
}

function clearErrLines() { cm.eachLine(l => { cm.removeLineClass(l, 'background', 'err-line'); }); }  // no return value: a truthy return stops eachLine after line 1
function markErr(line1) { if (line1 >= 1 && line1 <= cm.lineCount()) cm.addLineClass(line1 - 1, 'background', 'err-line'); }
function gotoLine(line1) { cm.focus(); cm.setCursor({ line: line1 - 1, ch: 0 }); cm.scrollIntoView({ line: line1 - 1, ch: 0 }, 80); }

// ------------------------------------------------------------------ timer
function startTimer() {
  stopTimer(); $('#timer').classList.remove('done');
  timerHandle = setInterval(() => { if (document.hidden) return; timerSec++; paintTimer(); if (timerSec % 5 === 0 && cur) { prog(cur.id).elapsed = timerSec; save(); } }, 1000);
}
function stopTimer() { if (timerHandle) { clearInterval(timerHandle); timerHandle = null; } $('#timer').classList.add('done'); paintTimer(); }
function paintTimer() {
  const t = $('#timer'); t.textContent = '⏱ ' + fmtTime(timerSec);
  t.classList.toggle('amber', timerSec >= 300 && timerSec < 480); t.classList.toggle('red', timerSec >= 480);
  t.title = timerHandle ? 'Target: 5–8 minutes. Click to pause.' : 'Paused / finished. Click to resume.';
}

// ------------------------------------------------------------------ run / submit
async function runCode(mode) {
  if (busy || !cur) return;
  busy = true; setBusy(true); clearErrLines(); saveDraft();
  const q = cur, body = getBody(), lv = level();
  const res = $('#results');
  res.innerHTML = `<div class="spinwrap"><div class="spin"></div><div><b id="spinTxt">Compiling…</b><div id="spinSub" style="font-size:12px">${mode === 'submit' ? 'Submitting: all ' + q.cases + ' test cases (incl. hidden)' : 'Running ' + q.visible + ' sample tests'}</div></div></div>`;
  clearTimeout(spinT); spinT = setTimeout(() => { const t = $('#spinTxt'); if (t) t.textContent = 'Running test cases…'; }, 800);
  let data;
  try {
    const r = await fetch('/api/run', { method: 'POST', headers: { 'X-Requested-With': 'jst', 'X-Question': String(q.id), 'X-Mode': mode, 'X-Java-Level': String(level().id), 'Content-Type': 'text/plain' }, body });
    data = await r.json();
  } catch (e) {
    data = { verdict: 'Network Error', message: 'Could not reach the judge server (is the server still running?) — ' + e };
  }
  clearTimeout(spinT); busy = false; setBusy(false);
  if (cur && cur.id === q.id) renderResult(q, mode, data);
  afterRun(q, mode, data, lv);
}

function setBusy(b) { ['runBtn', 'submitBtn', 'fmtBtn', 'resetBtn'].forEach(id => { $('#' + id).disabled = b; }); $('#submitBtn').textContent = b ? 'Judging…' : 'Submit'; }

function afterRun(q, mode, data, lv) {
  const p = prog(q.id);
  if (mode === 'submit') p.attempts = (p.attempts || 0) + 1;
  else if (!p.attempts) p.attempts = 0.5;   // “tried” marker without counting as a submission
  if (mode === 'submit' && data.verdict === 'Accepted') {
    const first = !p.solved;
    if (first) {
      p.solved = true; p.solvedAt = Date.now(); p.solveSec = timerSec; p.revealed = true;
      p.patternOk = !!p.guess && q.accept.includes(+p.guess);
    }
    p.solvedOn = p.solvedOn || {};
    if (!p.solvedOn[lv.id]) p.solvedOn[lv.id] = { at: Date.now(), sec: timerSec };   // solved on Java 8 / 17 are tracked separately
    if (cur && cur.id === q.id) { if (first) stopTimer(); renderProblem(); paintLevel(); }
  }
  save(); renderSidebar(); renderProgress();
}

function renderResult(q, mode, d) {
  const res = $('#results'); res.innerHTML = ''; res.scrollTop = 0;
  const v = d.verdict || 'Error';

  if (v === 'Compilation Error') {
    res.append(verdictEl('v-bad', '✕', 'Compilation Error', `${(d.errors || []).length} error(s)`));
    (d.errors || []).forEach(e => {
      const b = h('button', 'err', (e.line > 0 ? `<b>line ${e.line}</b> · ` : '') + esc(e.message));
      if (e.line > 0) { markErr(e.line); b.onclick = () => gotoLine(e.line); }
      res.append(b);
      if (e.hint) res.append(h('div', 'err-hint', esc(e.hint)));
    });
    return;
  }
  if (v === 'Internal Error' || v === 'Network Error') { res.append(verdictEl('v-bad', '!', v, '')); res.append(h('div', 'note bad', esc(d.message || ''))); return; }

  const ok = v === 'Accepted', warn = v === 'Constraint Not Met';
  const isRun = mode === 'run';
  const title = ok ? (isRun ? 'Sample tests passed' : 'Accepted') : v;
  const sub = `${d.passed}/${d.total} tests passed · ${(d.timeMs / 1000).toFixed(2)} s`;
  const banner = verdictEl(ok ? 'v-ok' : warn ? 'v-warn' : 'v-bad', ok ? '✓' : warn ? '!' : '✕', title, sub);
  if (ok && !isRun) { const nb = h('button', 'btn primary', 'Next question →'); nb.onclick = () => step(1); banner.append(nb); }
  res.append(banner);

  if (ok && isRun) res.append(h('div', 'note ok', `Looks good on the samples. Press <b>Submit</b> to run all ${q.cases} tests including the hidden edge cases.`));
  if (d.message) res.append(h('div', 'note warn', esc(d.message)));
  if (warn) res.append(h('div', 'note warn', 'The output is correct, but a constraint of this question is not met (see below).'));
  if (ok && !isRun) {
    const p = prog(q.id);
    let pat = '';
    if (p.guess) pat = (q.accept.includes(+p.guess) ? `Pattern guess <b>✓ correct</b>` : `Pattern guess <b>✗</b> (you said ${p.guess}; the playbook says <b>${q.pattern}</b> — ${esc(q.patternName)})`) + ' · ';
    res.append(h('div', 'note ok', `${pat}solved in <b>${fmtTime(prog(q.id).solveSec != null ? prog(q.id).solveSec : timerSec)}</b>. The answer key tab is now unlocked — compare your collector with <code>${esc(q.collector)}</code>.`));
  }

  let firstBad = true;
  (d.tests || []).forEach((t, i) => {
    const pass = t.status === 'PASS', skip = t.status === 'SKIPPED';
    const det = h('details', 'case ' + (pass ? 'pass' : skip ? 'skip' : 'fail'));
    const name = t.hidden ? `Hidden test ${t.idx + 1}` : `Sample ${t.idx + 1}`;
    const label = { PASS: 'Passed', FAIL: 'Wrong answer', RUNTIME_ERROR: 'Runtime error', TLE: 'Time limit exceeded', SKIPPED: 'Skipped' }[t.status] || t.status;
    det.innerHTML = `<summary><span class="ic">${pass ? '✓' : skip ? '–' : '✕'}</span><span>${name}</span>${t.hidden ? '<span class="hid">hidden</span>' : ''}<span>${esc(label)}</span><span class="ms">${t.ms} ms</span></summary>`;
    const showDetail = !pass && !skip, canShow = true; // hidden-test details are shown for now; hide them again later
    if (canShow && !skip) {
      const body = h('div', 'body');
      const add = (lbl, txt, cls) => { body.append(h('div', 'lbl', lbl)); const pre = h('pre', cls); pre.textContent = txt; body.append(pre); };
      if (t.input) add('Input', t.input);
      add('Expected', t.expected, 'exp'); add('Your output', t.actual, pass ? 'exp' : 'act');
      if (t.message) add('Error', t.message, 'act');
      if (t.stdout) add('Your System.out / System.err', t.stdout);
      det.append(body);
    }
    if (showDetail && firstBad) { det.open = true; firstBad = false; }
    const m = /line (\d+)\)/.exec(t.message || ''); if (m && showDetail) markErr(+m[1]);
    res.append(det);
  });

  if ((d.lint || []).length) {
    const c = h('div', 'cons');
    c.append(h('div', 'lbl', 'Constraints'));
    d.lint.forEach(l => c.append(h('div', l.ok ? 'ok' : 'bad', (l.ok ? '✓ ' : '✕ ') + esc(l.message))));
    res.append(c);
  }
}

function verdictEl(cls, icon, title, sub) {
  return h('div', 'verdict ' + cls, `<span class="v">${icon}</span><span class="v">${esc(title)}</span><span class="sub">${esc(sub)}</span>`);
}

init().catch(e => { document.body.innerHTML = '<pre style="padding:20px;color:#f85149">Failed to start: ' + esc(e) + '</pre>'; });
})();
