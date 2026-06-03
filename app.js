// ═══════════════════════════════════════════════════════════
// APPLICATION LOGIC
// ═══════════════════════════════════════════════════════════
function rebuildTargetOpts() {
  // For each opt item with a data-opt-id, swap in the target-specific before/after
  document.querySelectorAll('.opt-item[data-opt-id]').forEach(el => {
    const id = el.dataset.optId;
    const overrides = TARGET_OPT_OVERRIDES[id];
    if (!overrides || !overrides[currentTarget]) return;
    const {before, after} = overrides[currentTarget];
    const baPres = el.querySelectorAll('.ba-code pre');
    if (baPres[0]) baPres[0].textContent = before;
    if (baPres[1]) baPres[1].textContent = after;
  });
}

// ═══════════════════════════════════════════════════════════
// PIPELINE RENDERING
// ═══════════════════════════════════════════════════════════
let currentStage = 0;

function buildPipeline() {
  const bar = document.getElementById('pipeline-bar');
  const container = document.getElementById('stages-container');

  STAGES.forEach((s, i) => {
    const chip = document.createElement('div');
    chip.className = 'stage-chip' + (i === 0 ? ' active' : '');
    chip.innerHTML = `<span class="chip-num">STAGE ${i+1}</span><span class="chip-label">${s.label}</span>`;
    chip.onclick = () => showStage(i);
    bar.appendChild(chip);
    if (i < STAGES.length - 1) {
      const arr = document.createElement('div');
      arr.className = 'pipe-arrow';
      arr.textContent = '→';
      bar.appendChild(arr);
    }

    const panel = document.createElement('div');
    panel.className = 'stage-content' + (i === 0 ? ' active' : '');
    panel.id = `stage-${i}`;
    panel.innerHTML = buildStageHTML(s, i);
    container.appendChild(panel);
  });
}

function buildStageHTML(s, i) {
  const mainContent = s.linkerTabs ? buildLinkerContent() : `
    <div class="io-row">
      <div class="code-box">
        <div class="code-box-head"><span class="label badge-in">▶ INPUT — ${s.inputLabel}</span></div>
        <div class="code-body"><pre>${s.input}</pre></div>
      </div>
      <div class="code-box">
        <div class="code-box-head"><span class="label badge-out">◀ OUTPUT — ${s.outputLabel}</span></div>
        <div class="code-body"><pre>${s.output}</pre></div>
      </div>
    </div>`;

  return `
    <div class="stage-left">
      <div class="stage-header">
        <h2>${s.label} <span style="font-size:0.75rem;color:var(--muted);font-family:monospace;font-weight:400">${s.cmd}</span></h2>
        <p>${s.desc}</p>
      </div>
      ${mainContent}
      <div class="nav-row">
        <button class="nav-btn" onclick="showStage(${i-1})" ${i===0?'disabled':''}>← Previous</button>
        <span class="stage-progress">Stage ${i+1} of ${STAGES.length}</span>
        <button class="nav-btn" onclick="showStage(${i+1})" ${i===STAGES.length-1?'disabled':''}>Next →</button>
      </div>
    </div>
    <div class="stage-right">
      <div class="mini-pipeline">
        <h4>Pipeline Progress</h4>
        ${STAGES.map(function(ss,j){return '<div class="mini-stage' + (j===i?' active':j<i?' done':'') + '" onclick="showStage(' + j + ')"><div class="mini-dot"></div><span>' + ss.label + '</span></div>';}).join('')}
      </div>
      <div class="changes-box">
        <h4>✦ What Changed</h4>
        <ul>${s.changes.map(function(c){return '<li>'+c+'</li>';}).join('')}</ul>
      </div>
      <div class="concept-box">
        <div class="concept-title">💡 Key Insight</div>
        <p>${s.concept}</p>
      </div>
    </div>`;
}

function buildLinkerContent() {
  return `
    <div class="link-tabs">
      <button class="link-tab active" onclick="showLinkerTab(0,this)">① Symbol Tables</button>
      <button class="link-tab" onclick="showLinkerTab(1,this)">② Symbol Resolution</button>
      <button class="link-tab" onclick="showLinkerTab(2,this)">③ Section Merging</button>
      <button class="link-tab" onclick="showLinkerTab(3,this)">④ ELF Layout</button>
    </div>
    <div class="link-panel active" id="lp0">
      <div class="code-box"><div class="code-box-head"><span class="label">Symbol Tables per Object File</span></div>
      <div class="code-body"><pre>
<span class="cm">── test.o ─────────────────────────────────────────</span>
<span class="ty">Sym    Value  Sz  Type  Bind    Ndx  Name</span>
   0   0000    0  NOTYPE  LOCAL   UND  (null)
   1   0000    0  FILE    LOCAL   ABS  test.c
   2   <span class="tag-def">0000    8  FUNC    GLOBAL    1  main</span>

<span class="cm">── crt1.o (libc startup) ──────────────────────────</span>
<span class="ty">Sym    Value  Sz  Type  Bind    Ndx  Name</span>
   0   0000    0  NOTYPE  LOCAL   UND  (null)
   1   <span class="tag-def">0000   35  FUNC    GLOBAL    1  _start</span>      <span class="cm">← entry point</span>
   2   <span class="tag-und">0000    0  NOTYPE  GLOBAL  UND  main</span>        <span class="cm">← needs main</span>
   3   <span class="tag-und">0000    0  NOTYPE  GLOBAL  UND  __libc_start_main</span>

<span class="cm">── libc.so (shared library) ───────────────────────</span>
   ...  <span class="tag-def">GLOBAL  FUNC  __libc_start_main</span>  <span class="cm">← provides this</span>
   ...  <span class="tag-def">GLOBAL  FUNC  printf</span>
   ...  <span class="tag-def">GLOBAL  FUNC  exit</span></pre></div></div>
    </div>
    <div class="link-panel" id="lp1">
      <div class="code-box"><div class="code-box-head"><span class="label">Symbol Resolution (2-Pass)</span></div>
      <div class="code-body"><pre>
<span class="cm">Pass 1: Scan object files left to right, build symbol table</span>

  Processing <span class="fn">test.o</span>:
    + DEFINE  <span class="tag-def">main</span>          (GLOBAL, test.o:.text+0x0)

  Processing <span class="fn">crt1.o</span>:
    + DEFINE  <span class="tag-def">_start</span>        (GLOBAL, crt1.o:.text+0x0)
    ? NEED    <span class="tag-und">main</span>          → resolved: test.o
    ? NEED    <span class="tag-und">__libc_start_main</span> → unresolved (will search libs)

  Processing <span class="fn">libc.so</span>:
    + DEFINE  <span class="tag-def">__libc_start_main</span> → resolves crt1.o dependency ✓
    + DEFINE  <span class="tag-def">printf</span>, <span class="tag-def">exit</span>, ...

<span class="cm">Pass 2: Verify all references resolved</span>
  <span class="green">✓</span> main              → test.o:.text+0x0
  <span class="green">✓</span> _start            → crt1.o:.text+0x0
  <span class="green">✓</span> __libc_start_main → libc.so (dynamic)
  <span class="green">All symbols resolved. No undefined references.</span></pre></div></div>
    </div>
    <div class="link-panel" id="lp2">
      <div class="code-box"><div class="code-box-head"><span class="label">Section Merging & Address Assignment</span></div>
      <div class="code-body"><pre>
<span class="cm">Linker script: LOAD_ADDR = 0x400000 (typical x86-64)</span>

<span class="cm">── .text section (executable) ────────────────────────</span>
  Input                Offset   Size
  <span class="fn">crt1.o:.text</span>         <span class="nm">0x401000</span>  0x23  (_start)
  <span class="fn">crti.o:.text</span>         <span class="nm">0x401023</span>  0x10  (frame init)
  <span class="fn">test.o:.text</span>         <span class="nm">0x401040</span>  0x08  (main: endbr64; movl $7,%eax; ret)
  <span class="fn">crtn.o:.text</span>         <span class="nm">0x401048</span>  0x05  (frame fini)
  <span class="fn">libc.so</span> → dynamic PLT stubs

<span class="cm">── .data section (initialized data) ──────────────────</span>
  (empty for our program — no global variables)
  <span class="nm">0x402000</span>  (page-aligned)

<span class="cm">── Symbol table after address assignment ─────────────</span>
<span class="ty">Symbol              Virtual Address   Section</span>
<span class="fn">_start</span>              <span class="nm">0x401000</span>          .text
<span class="fn">main</span>                <span class="nm">0x401040</span>          .text
<span class="fn">__libc_start_main</span>   (dynamic — in libc.so)</pre></div></div>
    </div>
    <div class="link-panel" id="lp3">
      <div class="code-box"><div class="code-box-head"><span class="label">Final ELF Structure</span></div>
      <div class="code-body"><pre>
<span class="cm">── ELF Header ─────────────────────────────────────────</span>
  Magic:    7f 45 4c 46 (<span class="st">\x7fELF</span>)
  Class:    ELF64
  Type:     ET_EXEC (executable)
  Machine:  x86-64
  Entry:    <span class="nm">0x401000</span>  (<span class="fn">_start</span>)
  PHoff:    64         (program header table offset)

<span class="cm">── Program Headers (segments) ─────────────────────────</span>
<span class="ty">Type      Offset   VirtAddr   PhysAddr   FileSiz  MemSiz   Flg  Align</span>
PHDR      0x000040 0x00400040 0x00400040  0x01f8   0x01f8  R    8
INTERP    0x000238 0x00400238 0x00400238  0x001c   0x001c  R    1
<span class="fn">LOAD</span>      0x000000 <span class="nm">0x00400000</span> 0x00400000  0x0548   0x0548  <span class="kw">R E</span>  200000  <span class="cm">← .text (exec)</span>
<span class="fn">LOAD</span>      0x000e10 <span class="nm">0x00600e10</span> 0x00600e10  0x0228   0x0230  <span class="kw">RW</span>   200000  <span class="cm">← .data (rw)</span>
DYNAMIC   0x000e28 0x00600e28 0x00600e28  0x01d0   0x01d0  RW   8
GNU_STACK 0x000000 0x00000000 0x00000000  0x0000   0x0000  RW   10  <span class="cm">← NX stack</span>

<span class="cm">── Execution flow ─────────────────────────────────────</span>
  OS loads binary → maps LOAD segments → dynamic linker
  resolves libc.so → jumps to 0x401000 (_start)
  _start calls __libc_start_main(main, argc, argv, ...)
  __libc_start_main calls main() → returns 7
  exit(7) called → process exits with code 7</pre></div></div>
    </div>`;
}

function showStage(i) {
  if (i < 0 || i >= STAGES.length) return;
  document.querySelectorAll('.stage-chip').forEach((c,j) => c.classList.toggle('active', j===i));
  document.querySelectorAll('.stage-content').forEach((p,j) => p.classList.toggle('active', j===i));
  currentStage = i;
}

function showLinkerTab(idx, btn) {
  btn.closest('.stage-content').querySelectorAll('.link-tab').forEach((t,j) => t.classList.toggle('active', j===idx));
  [0,1,2,3].forEach(j => { const lp = document.getElementById('lp'+j); if(lp) lp.classList.toggle('active', j===idx); });
}

function goToLinker() {
  switchMainTab('pipeline');
  setTimeout(() => showStage(8), 50);
}

// ═══════════════════════════════════════════════════════════
// OPTIMIZATIONS RENDERING
// ═══════════════════════════════════════════════════════════
let activeFilters = new Set();

function buildOpts() {
  const listEl = document.getElementById('opt-list');
  const filterEl = document.getElementById('opt-filter');
  const categories = [...new Set(OPTS.map(g => g.catKey))];

  categories.forEach(k => {
    const g = OPTS.find(g => g.catKey === k);
    const btn = document.createElement('button');
    btn.className = 'flt';
    btn.textContent = g.cat;
    btn.dataset.key = k;
    btn.onclick = () => {
      if (activeFilters.has(k)) { activeFilters.delete(k); btn.classList.remove('on'); }
      else { activeFilters.add(k); btn.classList.add('on'); }
      filterOpts();
    };
    filterEl.appendChild(btn);
  });

  OPTS.forEach(group => {
    const el = document.createElement('div');
    el.className = 'opt-group';
    el.dataset.cat = group.catKey;
    el.innerHTML = `
      <div class="opt-group-header" onclick="this.parentElement.classList.toggle('open')">
        <h3>${group.cat} <span class="cat-badge ${group.catClass}">${group.items.length} passes</span></h3>
        <span class="opt-arrow">▶</span>
      </div>
      <div class="opt-items">${group.items.map((item,i) => buildOptItem(item, group.catKey, i)).join('')}</div>`;
    listEl.appendChild(el);
  });

  updateCount();
}

function buildOptItem(item, catKey, i) {
  const optIdAttr = item.optId ? ` data-opt-id="${item.optId}"` : '';
  // For target-specific items, get initial content from override table
  let bText = item.before, aText = item.after;
  if (item.optId && TARGET_OPT_OVERRIDES[item.optId]?.[currentTarget]) {
    bText = TARGET_OPT_OVERRIDES[item.optId][currentTarget].before;
    aText = TARGET_OPT_OVERRIDES[item.optId][currentTarget].after;
  }
  return `
    <div class="opt-item" data-name="${item.name.toLowerCase()}" data-cat="${catKey}"${optIdAttr}>
      <div class="opt-item-header" onclick="this.parentElement.classList.toggle('open')">
        <div class="opt-name">${item.name}</div>
        <code class="opt-flag">${item.flag}</code>
        <span class="opt-level level-${item.level}">${item.level}</span>
      </div>
      <div class="opt-detail">
        <p>${item.desc}</p>
        <div class="before-after">
          <div class="ba-box ba-before"><div class="ba-head">Before</div><div class="ba-code"><pre>${escHtml(bText)}</pre></div></div>
          <div class="ba-box ba-after"><div class="ba-head">After</div><div class="ba-code"><pre>${escHtml(aText)}</pre></div></div>
        </div>
      </div>
    </div>`;
}

function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function filterOpts() {
  const q = document.getElementById('opt-search-input').value.toLowerCase();
  let visible = 0;
  document.querySelectorAll('.opt-item').forEach(item => {
    const name = item.dataset.name;
    const cat = item.dataset.cat;
    const matchQ = !q || name.includes(q) || item.querySelector('.opt-detail p').textContent.toLowerCase().includes(q) || item.querySelector('.opt-flag').textContent.toLowerCase().includes(q);
    const matchF = activeFilters.size === 0 || activeFilters.has(cat);
    const show = matchQ && matchF;
    item.style.display = show ? '' : 'none';
    if (show) visible++;
  });

  // Show/hide groups based on visible children
  document.querySelectorAll('.opt-group').forEach(g => {
    const anyVis = [...g.querySelectorAll('.opt-item')].some(i => i.style.display !== 'none');
    g.style.display = anyVis ? '' : 'none';
  });
  updateCount(visible);
}

function updateCount(n) {
  const total = document.querySelectorAll('.opt-item').length;
  const count = n !== undefined ? n : total;
  document.getElementById('opt-count').textContent = `${count} of ${total} passes`;
}

// ═══════════════════════════════════════════════════════════
// TAB SWITCHING
// ═══════════════════════════════════════════════════════════
function switchMainTab(tab) {
  document.querySelectorAll('.main-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.hbtn').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + tab).classList.add('active');
  // Find and highlight the matching button by its onclick text
  document.querySelectorAll('.hbtn').forEach(b => {
    if (b.getAttribute('onclick')?.includes(`'${tab}'`)) b.classList.add('active');
  });
}

// ═══════════════════════════════════════════════════════════
// TARGET-SPECIFIC DATA
// Stages 6 (Codegen), 7 (Assembler), 8 (Linker) change per target
// ═══════════════════════════════════════════════════════════
let currentTarget = 'x86';

function setTarget(t) {
  currentTarget = t;
  // Sync dropdown
  const sel = document.getElementById('target-select');
  if (sel && sel.value !== t) sel.value = t;
  // Update pipeline stages (codegen, assembler, IR triple)
  rebuildTargetStages();
  // Update target-specific optimization examples
  rebuildTargetOpts();
}


// ─── TARGET-SPECIFIC LINKER/ELF CONTENT ─────────────────

function rebuildTargetStages() {
  // Update LLVM IR stage (stage 4) — target triple line
  const irStage = STAGES[4];
  const irPanel = document.getElementById('stage-4');
  if (irPanel) {
    // Patch the output pre that contains the target triple
    const pres = irPanel.querySelectorAll('pre');
    pres.forEach(pre => {
      if (pre.innerHTML.includes('target triple')) {
        const base = pre.innerHTML.replace(/target datalayout[\s\S]*?target triple = <span class="st">"[^"]*"<\/span>/,
          TARGET_LLVM_IR[currentTarget]);
        pre.innerHTML = base;
      }
    });
  }

  // Update Codegen stage (stage 6)
  const cg = TARGET_CODEGEN[currentTarget];
  const cgPanel = document.getElementById('stage-6');
  if (cgPanel) {
    // Update cmd
    const h2 = cgPanel.querySelector('h2');
    if (h2) h2.innerHTML = `Codegen <span style="font-size:0.75rem;color:var(--muted);font-family:monospace;font-weight:400">${cg.cmd}</span>`;
    // Update input/output pres
    const pres = cgPanel.querySelectorAll('.code-body pre');
    if (pres[0]) pres[0].innerHTML = cg.input;
    if (pres[1]) pres[1].innerHTML = cg.output;
    // Update changes box
    const ul = cgPanel.querySelector('.changes-box ul');
    if (ul) ul.innerHTML = cg.changes.map(c => `<li>${c}</li>`).join('');
    // Update concept box
    const cp = cgPanel.querySelector('.concept-box p');
    if (cp) cp.innerHTML = cg.concept;
  }

  // Update Assembler stage (stage 7)
  const asmPanel = document.getElementById('stage-7');
  if (asmPanel) {
    const pres = asmPanel.querySelectorAll('.code-body pre');
    if (pres[1]) pres[1].innerHTML = TARGET_ASSEMBLER[currentTarget];
  }

  // Update Linker/ELF stage (stage 8) — all 4 tabs
  const lnk = TARGET_LINKER[currentTarget];
  if (lnk) {
    const lp0 = document.getElementById('lp0');
    const lp1 = document.getElementById('lp1');
    const lp2 = document.getElementById('lp2');
    const lp3 = document.getElementById('lp3');
    if (lp0) { const pre = lp0.querySelector('.code-body pre'); if (pre) pre.innerHTML = lnk.symTables; }
    if (lp1) { const pre = lp1.querySelector('.code-body pre'); if (pre) pre.innerHTML = lnk.symResolution; }
    if (lp2) { const pre = lp2.querySelector('.code-body pre'); if (pre) pre.innerHTML = lnk.sectionMerge; }
    if (lp3) { const pre = lp3.querySelector('.code-body pre'); if (pre) pre.innerHTML = lnk.elfLayout; }
  }

  // Update target info banner
  const banner = document.getElementById('target-info-banner');
  if (banner) {
    const m = TARGET_META[currentTarget];
    const tname = currentTarget === 'x86' ? 'x86-64' : currentTarget === 'riscv' ? 'RISC-V64' : 'AArch64';
    banner.innerHTML = '<span style="color:var(--blue);font-weight:600">' + tname + '</span>' +
      ' &nbsp;·&nbsp; Triple: <code>' + m.triple + '</code>' +
      ' &nbsp;·&nbsp; ABI: <code>' + m.abi + '</code>' +
      ' &nbsp;·&nbsp; Return reg: <code>' + m.retReg + '</code>' +
      ' &nbsp;·&nbsp; Compiler: <code>' + m.cc + '</code>';
  }
}

// ═══════════════════════════════════════════════════════════
// TUTORIAL: WRITING AN LLVM OPTIMIZATION PASS
// ═══════════════════════════════════════════════════════════


// ═══════════════════════════════════════════════════════════
// REDESIGNED TUTORIAL — Beginner-Friendly
// ═══════════════════════════════════════════════════════════

// nav chapters

function buildTutorial() {
  const nav = document.getElementById('tut-nav');

  // Prerequisites section header
  const ph = document.createElement('div');
  ph.className = 'tut-nav-section';
  ph.textContent = 'Prerequisites';
  nav.appendChild(ph);

  TUT_PREREQS.forEach(pr => {
    const el = document.createElement('div');
    el.className = 'tut-nav-item';
    el.id = 'nav-' + pr.id;
    el.innerHTML = `<span class="nav-icon">${pr.icon}</span><span>${pr.title}</span>`;
    el.onclick = () => showPrereq(pr.id);
    nav.appendChild(el);
  });

  // Tutorial chapters section header
  const ch = document.createElement('div');
  ch.className = 'tut-nav-section';
  ch.style.marginTop = '16px';
  ch.textContent = 'Tutorial';
  nav.appendChild(ch);

  TUT_CHAPTERS.forEach(c => {
    const el = document.createElement('div');
    el.className = 'tut-nav-item' + (c.id === 'start' ? ' active' : '');
    el.id = 'nav-' + c.id;
    el.innerHTML = `<span class="nav-icon">${c.icon}</span><span>${c.title}</span>`;
    el.onclick = () => showChapter(c.id);
    nav.appendChild(el);
  });

  showChapter('start');
}

function setNavActive(id) {
  document.querySelectorAll('.tut-nav-item').forEach(el => el.classList.remove('active'));
  const el = document.getElementById('nav-' + id);
  if (el) el.classList.add('active');
}

function showChapter(id) {
  setNavActive(id);
  const content = document.getElementById('tut-content');
  content.innerHTML = getChapterContent(id) || '<p>Coming soon.</p>';
  content.scrollTop = 0;
  if (id === 'start') { renderPrereqGrid(); renderChapterList(); }
}

function renderChapterList() {
  const el = document.getElementById('chapter-list');
  if (!el) return;
  el.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-top:12px';
  el.innerHTML = TUT_CHAPTERS.slice(1).map(function(c) {
    return '<div style="display:flex;align-items:center;gap:12px;padding:10px 14px;background:var(--surface2);border:1px solid var(--border);border-radius:7px;cursor:pointer" onclick="showChapter(\'' + c.id + '\')">' +
      '<span style="font-size:1.1rem">' + c.icon + '</span>' +
      '<div style="flex:1"><div style="font-size:0.87rem;font-weight:600;color:var(--text)">' + c.title + '</div></div>' +
      '<span style="color:var(--muted);font-size:0.75rem;background:var(--surface3);padding:2px 8px;border-radius:10px">' + c.tag + '</span>' +
      '<span style="color:var(--blue);font-size:0.8rem">→</span></div>';
  }).join('');
}

function showPrereq(id) {
  setNavActive(id);
  const pr = TUT_PREREQS.find(p => p.id === id);
  if (!pr) return;
  const body = getPrereqContent(id);
  const content = document.getElementById('tut-content');
  content.innerHTML =
    '<button class="back-btn" onclick="showChapter(\'start\')">← Back to Tutorial</button>' +
    '<h2>' + pr.icon + ' ' + pr.title + '</h2>' +
    '<div style="display:inline-block;font-size:0.72rem;color:var(--muted);background:var(--surface2);border:1px solid var(--border);padding:2px 9px;border-radius:10px;margin-bottom:16px">' + pr.time + ' read</div>' +
    body +
    '<div style="margin-top:28px"><button class="back-btn" onclick="showChapter(\'start\')">← Back to Tutorial</button></div>';
  content.scrollTop = 0;
}

function renderPrereqGrid() {
  const el = document.getElementById('prereq-grid');
  if (!el) return;
  el.className = 'prereq-grid';
  el.innerHTML = TUT_PREREQS.map(pr => `
    <div class="prereq-card" onclick="showPrereq('${pr.id}')">
      <div class="prereq-card-top">
        <span class="prereq-icon">${pr.icon}</span>
        <span class="prereq-title">${pr.title}</span>
        <span class="prereq-time">${pr.time}</span>
      </div>
      <div class="prereq-desc">${pr.desc}</div>
      <div class="prereq-btn">Learn → </div>
    </div>`).join('');
}


// Init

buildPipeline();
buildOpts();
buildTutorial();
rebuildTargetStages();
rebuildTargetOpts();

// ─── Mobile sidebar helpers ───────────────────────────────
function openTutSidebar() {
  const s = document.getElementById('tut-sidebar');
  if (s) { s.classList.add('open'); document.body.style.overflow = 'hidden'; }
}
function closeTutSidebar() {
  const s = document.getElementById('tut-sidebar');
  if (s) { s.classList.remove('open'); document.body.style.overflow = ''; }
}

// Close sidebar when a nav item is clicked on mobile
(function patchNavClose() {
  const orig = window.showChapter;
  window.showChapter = function(id) {
    closeTutSidebar();
    orig(id);
  };
  const origP = window.showPrereq;
  window.showPrereq = function(id) {
    closeTutSidebar();
    origP(id);
  };
})();
