// ═══════════════════════════════════════════════════════════
// DATA: Tutorial Chapters & Prerequisites
// ═══════════════════════════════════════════════════════════
const TUT_CHAPTERS = [
  { id:'start',      icon:'🗺', title:'Start Here',                   tag:'intro' },
  { id:'what',       icon:'💡', title:'What is a Pass?',              tag:'concept' },
  { id:'setup',      icon:'🔧', title:'Setup Your Project',           tag:'hands-on' },
  { id:'first',      icon:'👋', title:'Hello, IR! (first pass)',      tag:'hands-on' },
  { id:'mulzero',    icon:'⚙', title:'Real Pass: MulByZero',         tag:'hands-on' },
  { id:'build',      icon:'▶',  title:'Build & Run',                  tag:'hands-on' },
  { id:'legality',   icon:'⚖', title:'Legality — Is it Safe?',       tag:'advanced' },
  { id:'profitability', icon:'📊', title:'Profitability — Is it Worth it?', tag:'advanced' },
  { id:'loops',      icon:'🔁', title:'Working with Loops',           tag:'advanced' },
  { id:'constprop',  icon:'🔢', title:'Full Example: Const Propagation', tag:'advanced' },
  { id:'analysis',   icon:'🔍', title:'Using Analysis Passes',        tag:'advanced' },
  { id:'test',       icon:'✅', title:'Testing with FileCheck',       tag:'advanced' },
  { id:'jargon',     icon:'📖', title:'Compiler Jargon Guide',        tag:'reference' },
  { id:'next',       icon:'🚀', title:'Next Steps',                   tag:'reference' },
];

const TUT_PREREQS = [
  { id:'pr-ir',        title:'LLVM IR Basics',       icon:'📄', time:'10 min',
    desc:'Learn to read .ll files — the language every pass operates on.' },
  { id:'pr-ssa',       title:'SSA Form',             icon:'🔢', time:'8 min',
    desc:'Why every variable is assigned exactly once, and what phi nodes are.' },
  { id:'pr-model',     title:'LLVM Data Model',      icon:'🏗', time:'8 min',
    desc:'Module → Function → BasicBlock → Instruction hierarchy.' },
  { id:'pr-usedef',    title:'Use-Def Chains',       icon:'🔗', time:'6 min',
    desc:'How LLVM tracks who produces and who consumes each value.' },
  { id:'pr-dominance', title:'Dominance & DomTree',  icon:'🌳', time:'8 min',
    desc:'How the dominator tree ensures definitions reach all uses.' },
  { id:'pr-legality',  title:'Legality Concepts',    icon:'⚖', time:'8 min',
    desc:'NSW/NUW flags, fast-math flags, side effects — when transforms are safe.' },
  { id:'pr-cpp',       title:'C++ You Need',         icon:'©', time:'10 min',
    desc:'auto, range-for, lambdas, dyn_cast — the C++17 idioms LLVM uses.' },
  { id:'pr-cmake',     title:'CMake Basics',          icon:'📦', time:'5 min',
    desc:'Just enough CMake to build an out-of-tree LLVM plugin.' },
];

// ─── PREREQUISITE DEEP-DIVE CONTENT ──────────────────────
function getChapterContent(id) {
  const tpl = document.getElementById('tpl-' + id);
  return tpl ? tpl.innerHTML : '<p>Not found</p>';
}
function getPrereqContent(id) {
  const tpl = document.getElementById('tpl-' + id);
  return tpl ? tpl.innerHTML : '<p>Not found</p>';
}

// ── Tutorial CSS ──────────────────────────────────────────
