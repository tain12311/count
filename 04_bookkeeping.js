/* ============================================================
   js/04_bookkeeping.js  ·  記帳功能
   ============================================================
   包含：
     renderTxList()       渲染記帳列表
     renderHomeTx()       渲染首頁近期交易
     changeMonth(dir)     切換月份
     setManageMode(bool)  切換管理模式（顯示/隱藏刪除鈕）
     toggleManageMode()   點「管理」按鈕
     openEditTx(key,idx)  開啟編輯介面
     deleteTx(key,idx)    刪除一筆記帳
     showAddRecord()      開啟新增記帳介面
     setRecordType(t)     切換支出/收入/轉帳
     selectCat(el)        選擇分類
     inputNum(v)          數字鍵盤輸入
     saveRecord()         儲存（新增或更新）
   ============================================================ */

/* ── 月份切換 ── */
function changeMonth(dir) {
  currentMonth += dir;
  if (currentMonth > 11) { currentMonth = 0; currentYear++; }
  if (currentMonth < 0)  { currentMonth = 11; currentYear--; }
  const names = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  const ml = document.getElementById('month-label');
  if (ml) ml.textContent = currentYear + '年 ' + names[currentMonth];
  setManageMode(false);
  renderTxList();
  saveAll();
}

/* ── 管理模式 ── */
function setManageMode(on) {
  manageMode = on;
  const list = document.getElementById('tx-list');
  if (list) list.classList.toggle('manage-mode', on);
  const btn = document.getElementById('manage-toggle-btn');
  if (btn) {
    btn.classList.toggle('active', on);
    btn.innerHTML = on
      ? '<i class="ti ti-check"></i> 完成'
      : '<i class="ti ti-edit"></i> 管理';
  }
}
function toggleManageMode() { setManageMode(!manageMode); }

/* ── 刪除一筆記帳 ── */
function deleteTx(key, idx) {
  if (!txStore[key]) return;
  const name = txStore[key][idx]?.name || '';
  txStore[key].splice(idx, 1);
  saveAll();
  renderTxList();
  renderDashboard();           // ← 同步更新儀表板
  // ★ 修復 Bug 2：刪除後同步更新分析圖表
  if (chartsInit.analysis) {
    chartsInit.analysis = false;
    destroyAllCharts();
    chartsInit = {};
  }
  showToast('🗑 已刪除「' + name + '」');
}

/* ── 渲染單筆記帳 HTML ── */
function renderTxItem(tx, key, idx) {
  const m   = CAT_META[tx.cat] || CAT_META['其他'];
  const pos = tx.amount >= 0;
  return `
  <div class="tx-item" data-idx="${idx}">
    <div class="tx-icon-wrap" style="background:${m.bg}">
      <i class="ti ${m.icon}" style="color:${m.color}"></i>
    </div>
    <div style="flex:1;min-width:0;cursor:pointer" onclick="openEditTx('${key}',${idx})">
      <div class="tx-name">${tx.name}</div>
      <div class="tx-meta">${tx.date} · ${tx.cat} · ${tx.payway}</div>
    </div>
    <div class="tx-amt ${pos ? 'profit' : 'loss'}">
      ${pos ? '+' : ''}NT$${Math.abs(tx.amount).toLocaleString()}
    </div>
    <button class="del-btn" onclick="deleteTx('${key}',${idx})" title="刪除">
      <i class="ti ti-trash"></i>
    </button>
  </div>`;
}

/* ── 渲染記帳列表 ── */
function renderTxList() {
  const key  = getTxKey();
  const data = getCurrentTxData();

  // 更新月份統計
  const income  = data.filter(t => t.amount > 0).reduce((s,t) => s + t.amount, 0);
  const expense = data.filter(t => t.amount < 0).reduce((s,t) => s + Math.abs(t.amount), 0);
  const bi = document.getElementById('book-income');
  const be = document.getElementById('book-expense');
  if (bi) bi.textContent = 'NT$' + income.toLocaleString();
  if (be) be.textContent = 'NT$' + expense.toLocaleString();

  const list = document.getElementById('tx-list');
  if (!list) return;
  list.classList.toggle('manage-mode', manageMode);

  if (!data.length) {
    list.innerHTML = `
      <div style="text-align:center;padding:40px;color:var(--t2);font-size:13px">
        本月尚無記錄<br>
        <small style="color:var(--t3)">點擊右下角 + 新增第一筆</small>
      </div>`;
    return;
  }
  list.innerHTML = data.map((tx, i) => renderTxItem(tx, key, i)).join('');
}

/* ── 渲染首頁近期交易（取最近 5 筆）── */
function renderHomeTx() {
  const el = document.getElementById('home-tx-list');
  if (!el) return;
  // 找最近有資料的月份
  const latestKey = Object.keys(txStore).sort().reverse()[0] || getTxKey();
  const data = (txStore[latestKey] || []).slice(0, 5);
  el.innerHTML = data.map(tx => {
    const m   = CAT_META[tx.cat] || CAT_META['其他'];
    const pos = tx.amount >= 0;
    return `
    <div class="tx-item">
      <div class="tx-icon-wrap" style="background:${m.bg}">
        <i class="ti ${m.icon}" style="color:${m.color}"></i>
      </div>
      <div style="flex:1;min-width:0">
        <div class="tx-name">${tx.name}</div>
        <div class="tx-meta">${tx.date} · ${tx.cat}</div>
      </div>
      <div class="tx-amt ${pos ? 'profit' : 'loss'}">
        ${pos ? '+' : ''}NT$${Math.abs(tx.amount).toLocaleString()}
      </div>
    </div>`;
  }).join('');
}

/* ── 開啟編輯介面 ── */
function openEditTx(key, idx) {
  editKey  = key;
  editIdx2 = idx;
  const tx = txStore[key][idx];

  // 填入現有資料
  recordType    = tx.type || 'expense';
  currentAmount = String(Math.abs(tx.amount));
  document.getElementById('amount-display').textContent = 'NT$ ' + Math.abs(tx.amount).toLocaleString();
  setRecordType(recordType);

  // 設定分類
  document.querySelectorAll('.cat-item').forEach(c => {
    c.classList.toggle('on', c.dataset.cat === tx.cat);
  });

  // 填入付款方式、備註
  const pw = document.getElementById('rec-payway'); if (pw) pw.value = tx.payway || '現金';
  const nt = document.getElementById('rec-note');   if (nt) nt.value = tx.name   || '';

  // 切換 overlay 標題到「修改」模式
  document.getElementById('rec-sheet-title').textContent = '✏️ 修改紀錄';
  document.getElementById('rec-save-btn').textContent    = '更新紀錄';
  document.getElementById('overlay-record').classList.add('open');
}

/* ── 開啟新增記帳介面 ── */
function showAddRecord() {
  editKey = null; editIdx2 = null;
  recordType = 'expense'; currentAmount = '';
  document.getElementById('amount-display').textContent = 'NT$ 0';
  setRecordType('expense');
  document.querySelectorAll('.cat-item').forEach((c, i) => c.classList.toggle('on', i === 0));
  const pw = document.getElementById('rec-payway'); if (pw) pw.value = '信用卡';
  const nt = document.getElementById('rec-note');   if (nt) nt.value = '';
  document.getElementById('rec-sheet-title').textContent = '新增紀錄';
  document.getElementById('rec-save-btn').textContent    = '儲存紀錄';
  document.getElementById('overlay-record').classList.add('open');
}

/* ── 支出/收入/轉帳 Tab ── */
function setRecordType(t) {
  recordType = t;
  const map = { expense: 'rt-exp', income: 'rt-inc', transfer: 'rt-trf' };
  const cls = { expense: 't-exp',  income: 't-inc',  transfer: 't-trf'  };
  ['expense', 'income', 'transfer'].forEach(type => {
    const btn = document.getElementById(map[type]); if (!btn) return;
    btn.className = 'type-tab' + (t === type ? ' ' + cls[type] : '');
    btn.style.borderColor = t !== type ? 'var(--border)' : '';
  });
}

/* ── 分類選擇 ── */
function selectCat(el) {
  document.querySelectorAll('.cat-item').forEach(c => c.classList.remove('on'));
  el.classList.add('on');
}

/* ── 數字鍵盤 ── */
function inputNum(v) {
  if (v === 'del') {
    currentAmount = currentAmount.slice(0, -1);
  } else if (v === '.' && currentAmount.includes('.')) {
    return;
  } else {
    if (currentAmount === '0') currentAmount = '';
    currentAmount += v;
  }
  document.getElementById('amount-display').textContent = 'NT$ ' + (currentAmount || '0');
}

/* ── 儲存（新增 or 更新）── */
function saveRecord() {
  const amt = parseFloat(currentAmount);
  if (!currentAmount || amt === 0) { showToast('請輸入金額'); return; }

  const cat    = document.querySelector('.cat-item.on')?.dataset?.cat || '其他';
  const payway = document.getElementById('rec-payway')?.value || '現金';
  const note   = document.getElementById('rec-note')?.value || cat;
  const finalAmt = recordType === 'income' ? amt : -amt;

  if (editKey !== null && editIdx2 !== null) {
    /* ── 更新既有紀錄 ── */
    const tx = txStore[editKey][editIdx2];
    tx.name   = note;
    tx.cat    = cat;
    tx.payway = payway;
    tx.amount = finalAmt;
    tx.type   = recordType;
    showToast('✓ 已更新紀錄');
  } else {
    /* ── 新增紀錄 ── */
    const key = getTxKey();
    if (!txStore[key]) txStore[key] = [];
    const mm = String(currentMonth + 1).padStart(2, '0');
    const dd = String(new Date().getDate()).padStart(2, '0');
    txStore[key].unshift({
      id: nextId++, name: note, cat, payway,
      date: mm + '/' + dd, amount: finalAmt, type: recordType
    });
    showToast('✓ 已新增 ' + (recordType === 'income' ? '+' : '-') + 'NT$' + amt.toLocaleString());
  }

  saveAll();
  closeOverlay('overlay-record');
  currentAmount = ''; editKey = null; editIdx2 = null;
  document.getElementById('amount-display').textContent = 'NT$ 0';
  renderTxList();
  renderDashboard();           // ← 同步更新儀表板

  // 新增/編輯後同步更新分析頁（讓圖表下次切換時重算）
  chartsInit.analysis = false;
}

/* ── Overlay 工具 ── */
function closeOverlay(id) { document.getElementById(id).classList.remove('open'); }
function closeIfBg(e, id) { if (e.target.id === id) closeOverlay(id); }

/* ============================================================
   renderDashboard()
   ── 每次新增/編輯/刪除記帳後呼叫，同步更新儀表板數字
   ── 計算「目前月份」的收入、支出、上月對比、預算進度
   ============================================================ */

/* 預算上限（未來可做成可設定）*/
const BUDGET_LIMIT = 50000;

function renderDashboard() {
  /* 取得目前月份資料 */
  const key   = getTxKey();
  const data  = txStore[key] || [];

  const income  = data.filter(t => t.amount > 0).reduce((s,t) => s + t.amount,        0);
  const expense = data.filter(t => t.amount < 0).reduce((s,t) => s + Math.abs(t.amount), 0);

  /* 取得上個月資料，算環比 */
  const prevMonth = currentMonth === 0 ? 11 : currentMonth - 1;
  const prevYear  = currentMonth === 0 ? currentYear - 1 : currentYear;
  const prevKey   = String(prevYear) + String(prevMonth + 1).padStart(2, '0');
  const prevData  = txStore[prevKey] || [];
  const prevInc   = prevData.filter(t => t.amount > 0).reduce((s,t) => s + t.amount,        0);
  const prevExp   = prevData.filter(t => t.amount < 0).reduce((s,t) => s + Math.abs(t.amount), 0);

  /* 環比計算 */
  const incDiff = prevInc  > 0 ? ((income  - prevInc)  / prevInc  * 100).toFixed(1) : null;
  const expDiff = prevExp  > 0 ? ((expense - prevExp)  / prevExp  * 100).toFixed(1) : null;

  /* 更新收入卡 */
  const di  = document.getElementById('dash-income');
  const dis = document.getElementById('dash-income-sub');
  if (di)  di.textContent  = 'NT$' + income.toLocaleString();
  if (dis) dis.textContent = incDiff !== null
    ? (parseFloat(incDiff) >= 0 ? '+' : '') + incDiff + '% vs 上月'
    : '— vs 上月';

  /* 更新支出卡 */
  const de  = document.getElementById('dash-expense');
  const des = document.getElementById('dash-expense-sub');
  if (de)  de.textContent  = 'NT$' + expense.toLocaleString();
  if (des) des.textContent = expDiff !== null
    ? (parseFloat(expDiff) >= 0 ? '+' : '') + expDiff + '% vs 上月'
    : '— vs 上月';

  /* 更新預算執行卡 */
  const pct     = Math.min(expense / BUDGET_LIMIT * 100, 100).toFixed(1);
  const remain  = Math.max(BUDGET_LIMIT - expense, 0);
  const budTxt  = document.getElementById('dash-budget-txt');
  const budFill = document.getElementById('dash-budget-fill');
  const budPct  = document.getElementById('dash-budget-pct');
  const budRem  = document.getElementById('dash-budget-rem');
  if (budTxt)  budTxt.textContent  = 'NT$' + expense.toLocaleString() + ' / ' + BUDGET_LIMIT.toLocaleString();
  if (budFill) budFill.style.width = pct + '%';
  if (budPct)  budPct.textContent  = '已使用 ' + pct + '%';
  if (budRem) {
    budRem.textContent = remain > 0
      ? '剩餘 NT$' + remain.toLocaleString()
      : '⚠️ 已超出預算';
    budRem.style.color = remain > 0 ? 'var(--profit)' : 'var(--loss)';
  }

  /* 更新近期交易列表 */
  renderHomeTx();
}

/* ============================================================
   快速記帳面板（Quick Book）
   ── 獨立狀態，不影響主要新增記帳 overlay
   ============================================================ */
let _qbType   = 'expense';
let _qbAmount = '';

function showQuickBook() {
  _qbType = 'expense'; _qbAmount = '';
  document.getElementById('qb-amount-display').textContent = 'NT$ 0';
  document.querySelectorAll('#qb-cats .cat-item').forEach((c,i)=>c.classList.toggle('on',i===0));
  qbSetType('expense');
  document.getElementById('overlay-quickbook').classList.add('open');
}

function qbSetType(t) {
  _qbType = t;
  const expBtn = document.getElementById('qb-exp');
  const incBtn = document.getElementById('qb-inc');
  if (expBtn) { expBtn.className='type-tab'+(t==='expense'?' t-exp':''); expBtn.style.borderColor=t!=='expense'?'var(--border)':''; }
  if (incBtn) { incBtn.className='type-tab'+(t==='income'?' t-inc':'');  incBtn.style.borderColor=t!=='income'?'var(--border)':'';  }
}

function qbSelectCat(el) {
  document.querySelectorAll('#qb-cats .cat-item').forEach(c=>c.classList.remove('on'));
  el.classList.add('on');
}

function qbInput(v) {
  if (v==='del') { _qbAmount=_qbAmount.slice(0,-1); }
  else if (v==='.'&&_qbAmount.includes('.')) return;
  else { if(_qbAmount==='0')_qbAmount=''; _qbAmount+=v; }
  document.getElementById('qb-amount-display').textContent = 'NT$ '+(_qbAmount||'0');
}

function qbSave() {
  const amt = parseFloat(_qbAmount);
  if (!_qbAmount||amt===0) { showToast('請輸入金額'); return; }
  const cat    = document.querySelector('#qb-cats .cat-item.on')?.dataset?.cat || '其他';
  const finalAmt = _qbType==='income' ? amt : -amt;
  const key = getTxKey();
  if (!txStore[key]) txStore[key]=[];
  const mm=String(currentMonth+1).padStart(2,'0');
  const dd=String(new Date().getDate()).padStart(2,'0');
  txStore[key].unshift({
    id:nextId++, name:cat, cat, payway:'快速記帳',
    date:mm+'/'+dd, amount:finalAmt, type:_qbType
  });
  saveAll();
  closeOverlay('overlay-quickbook');
  _qbAmount='';
  document.getElementById('qb-amount-display').textContent='NT$ 0';
  renderTxList(); renderHomeTx(); renderDashboard();
  chartsInit.analysis = false;
  showToast('✓ '+(_qbType==='income'?'+':'-')+'NT$'+amt.toLocaleString()+' 已記錄');
}
