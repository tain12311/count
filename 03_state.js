/* ============================================================
   js/03_state.js  ·  全域狀態 / 頁面切換 / Toast
   ============================================================ */

let currentTab    = 'home';
let recordType    = 'expense';
let currentAmount = '';
let currentMonth  = 5;
let currentYear   = 2026;
let chartsInit    = {};
let lightMode     = false;
let activeHue     = 199;
let colorMode     = 'tw';
let userStocks    = [];
let cashAssets    = [];
let portfolioMigrated = false;
let cashAssetsMigrated = false;
let manageMode    = false;
let editKey       = null;
let editIdx2      = null;
let nextId        = 100;

const txStore = JSON.parse(JSON.stringify(DEFAULT_TX_STORE));

const CAT_META = {
  餐飲:{ icon:'ti-tools-kitchen-2', bg:'rgba(249,115,22,.13)', color:'#f97316' },
  交通:{ icon:'ti-bus',             bg:'rgba(14,165,233,.13)',  color:'#0ea5e9' },
  購物:{ icon:'ti-shopping-bag',    bg:'rgba(16,185,129,.13)',  color:'#10b981' },
  住宅:{ icon:'ti-home',            bg:'rgba(147,51,234,.13)',  color:'#9333ea' },
  醫療:{ icon:'ti-stethoscope',     bg:'rgba(236,72,153,.13)',  color:'#ec4899' },
  娛樂:{ icon:'ti-device-gamepad',  bg:'rgba(217,119,6,.13)',   color:'#d97706' },
  教育:{ icon:'ti-book',            bg:'rgba(124,58,237,.13)',  color:'#7c3aed' },
  其他:{ icon:'ti-dots',            bg:'rgba(107,114,128,.13)', color:'#6b7280' },
  薪資:{ icon:'ti-building-bank',   bg:'rgba(34,197,94,.13)',   color:'#22c55e' },
  投資:{ icon:'ti-chart-line',      bg:'rgba(24,183,201,.13)',  color:'#18B7C9' },
};

const PAGE_TITLES = {
  home:'📊 總覽儀表板', book:'✏️ 記帳本',
  invest:'📈 投資組合', analysis:'🔍 財務分析', me:'⚙️ 設定',
};

/* ── 頁面切換 ── */
function switchTab(name) {
  document.querySelectorAll('.nav-item').forEach(t => t.classList.toggle('active', t.dataset.page === name));
  document.querySelectorAll('.m-tab').forEach(t  => t.classList.toggle('active', t.dataset.page === name));
  document.querySelectorAll('.page').forEach(p   => p.classList.toggle('active', p.id === 'page-' + name));

  const tt = document.getElementById('top-title');
  if (tt) tt.textContent = PAGE_TITLES[name] || '';

  currentTab = name;

  /* 圖表只在首頁初始化；行情引擎由 tickerEngine 自行避免重複啟動。 */
  if (name === 'home') {
    if (!chartsInit.home) { setTimeout(initHomeChart, 120); chartsInit.home = true; }
    tickerEngine.start();
  }

  if (name === 'analysis') {
    chartsInit.analysis = false; // 每次進入重算
    setTimeout(initAnalysisCharts, 120);
    chartsInit.analysis = true;
  }
  if (name === 'book')   { setManageMode(false); renderTxList(); renderHomeTx(); }
  if (name === 'invest') { renderUserStocks(); renderInvestPage(); }
}

/* ── Toast ── */
function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2400);
}

function getTxKey()         { return String(currentYear) + String(currentMonth+1).padStart(2,'0'); }
function getCurrentTxData() { return txStore[getTxKey()] || []; }
