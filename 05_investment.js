/* ============================================================
   js/05_investment.js
   Portfolio management + Alpha Vantage quote refresh
   ============================================================ */

const ALPHA_VANTAGE_API_KEY = 'SCP6PXQL6TJHJFQ5';
const QUOTE_REFRESH_MS = 60000;
const QUOTES_PER_TICK = 1;
const USD_TWD_RATE = 32;

const PRESET_STOCKS = [
  { sym:'0050',  name:'元大台灣50',       price:180.23, qty:500,    currency:'TWD', assetType:'tw',     basePrice:193.60  },
  { sym:'00878', name:'國泰永續高股息',   price:21.30,  qty:2000,   currency:'TWD', assetType:'tw',     basePrice:24.88   },
  { sym:'2330',  name:'台積電',           price:950.00, qty:100,    currency:'TWD', assetType:'tw',     basePrice:1052.00 },
  { sym:'NVDA',  name:'NVIDIA Corporation', price:102.50, qty:10,  currency:'USD', assetType:'us',     basePrice:148.20  },
  { sym:'00940', name:'元大台灣價值高息', price:15.00,  qty:5000,   currency:'TWD', assetType:'etf',    basePrice:16.32   },
  { sym:'FTGF',  name:'富蘭克林華美基金', price:88.50,  qty:1250,   currency:'TWD', assetType:'fund',   basePrice:96.18   },
  { sym:'BTC',   name:'Bitcoin',          price:95000,  qty:0.0038, currency:'USD', assetType:'crypto', basePrice:104220  },
];

const DEFAULT_CASH_ASSETS = [
  { name:'現金', kind:'cash', institution:'家用現金', amount:50000, note:'' },
  { name:'存款', kind:'deposit', institution:'台灣銀行・永豐銀行', amount:100000, note:'' },
];

const priceCache = {};
PRESET_STOCKS.forEach(s => {
  priceCache[s.sym] = {
    price: s.basePrice,
    prev: s.basePrice,
    source: 'default',
    updatedAt: null,
  };
});

let editingStockIdx = null;
let editingCashAssetIdx = null;

function normalizeHolding(raw) {
  const qty = Number(raw.qty) || 0;
  const price = Number(raw.price ?? raw.cost ?? raw.avg ?? raw.basePrice) || 0;
  const fee = Number(raw.fee) || 0;
  const tax = Number(raw.tax) || 0;
  const total = Number(raw.total) || qty * price + fee + tax;
  const avg = Number(raw.avg) || (qty > 0 ? total / qty : price);
  const sym = String(raw.sym || '').trim().toUpperCase();
  const currency = raw.currency || inferCurrency(sym, raw.assetType);

  return {
    sym,
    name: raw.name || sym,
    qty,
    price,
    fee,
    tax,
    avg,
    total,
    note: raw.note || '',
    date: raw.date || new Date().toISOString().split('T')[0],
    assetType: raw.assetType || inferAssetType(sym, currency),
    currency,
    addedAt: raw.addedAt || new Date().toLocaleDateString('zh-TW'),
  };
}

function inferCurrency(sym, assetType) {
  if (assetType === 'us' || assetType === 'crypto') return 'USD';
  if (assetType === 'etf' && !/^\d+$/.test(sym)) return 'USD';
  if (['NVDA','AAPL','MSFT','TSLA','AMZN','GOOGL','META','BTC','ETH','BNB'].includes(sym)) return 'USD';
  return 'TWD';
}

function inferAssetType(sym, currency) {
  if (['BTC','ETH','BNB'].includes(sym)) return 'crypto';
  if (currency === 'USD' && !/^\d+$/.test(sym)) return 'us';
  if (/^00/.test(sym)) return 'etf';
  return 'tw';
}

function ensurePortfolioData() {
  document.querySelectorAll('.stock-card[data-sym]').forEach(card => card.remove());

  if (!portfolioMigrated) {
    const existing = new Set(userStocks.map(s => `${String(s.sym).toUpperCase()}:${s.assetType || ''}`));
    PRESET_STOCKS.forEach(preset => {
      const key = `${preset.sym}:${preset.assetType}`;
      if (!existing.has(key)) userStocks.push(normalizeHolding(preset));
    });
    portfolioMigrated = true;
    saveAll();
  }

  userStocks = userStocks
    .map(normalizeHolding)
    .filter(s => s.sym && s.qty > 0);

  userStocks.forEach(s => {
    if (!priceCache[s.sym]) {
      priceCache[s.sym] = {
        price: s.basePrice || s.price || s.avg || 0,
        prev: s.basePrice || s.price || s.avg || 0,
        source: 'stored',
        updatedAt: null,
      };
    }
  });
  syncPresetCompatibility();
}

function normalizeCashAsset(raw) {
  const amount = Math.max(0, Number(raw.amount) || 0);
  const kind = raw.kind || 'deposit';
  const name = raw.name || (kind === 'cash' ? '現金' : '存款');
  return {
    id: raw.id || `${kind}-${Math.random().toString(36).slice(2, 9)}`,
    kind,
    name,
    institution: raw.institution || raw.bank || '',
    amount,
    note: raw.note || '',
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

function ensureCashAssets() {
  cashAssets = Array.isArray(cashAssets) ? cashAssets.map(normalizeCashAsset) : [];
  if (!cashAssetsMigrated && cashAssets.length === 0) {
    cashAssets = DEFAULT_CASH_ASSETS.map(normalizeCashAsset);
    cashAssetsMigrated = true;
    saveAll();
  }
  if (!cashAssetsMigrated && cashAssets.length > 0) cashAssetsMigrated = true;
}

function getCashTotal() {
  return cashAssets.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);
}

function getAssetDistributionData() {
  const rows = [];
  const pushRow = (label, value) => {
    const amount = Math.max(0, Math.round(Number(value) || 0));
    if (amount > 0) rows.push([label, amount]);
  };

  pushRow('台股', userStocks.filter(s => s.assetType === 'tw').reduce((sum, s) => {
    const cache = priceCache[s.sym];
    const price = cache?.price ?? s.price;
    const twd = (s.currency ?? 'TWD') === 'USD' ? USD_TWD_RATE : 1;
    return sum + price * s.qty * twd;
  }, 0));
  pushRow('美股', userStocks.filter(s => s.assetType === 'us').reduce((sum, s) => {
    const cache = priceCache[s.sym];
    const price = cache?.price ?? s.price;
    const twd = (s.currency ?? 'TWD') === 'USD' ? USD_TWD_RATE : 1;
    return sum + price * s.qty * twd;
  }, 0));
  pushRow('ETF', userStocks.filter(s => s.assetType === 'etf').reduce((sum, s) => {
    const cache = priceCache[s.sym];
    const price = cache?.price ?? s.price;
    const twd = (s.currency ?? 'TWD') === 'USD' ? USD_TWD_RATE : 1;
    return sum + price * s.qty * twd;
  }, 0));
  pushRow('基金', userStocks.filter(s => s.assetType === 'fund').reduce((sum, s) => {
    const cache = priceCache[s.sym];
    const price = cache?.price ?? s.price;
    const twd = (s.currency ?? 'TWD') === 'USD' ? USD_TWD_RATE : 1;
    return sum + price * s.qty * twd;
  }, 0));
  pushRow('加密', userStocks.filter(s => s.assetType === 'crypto').reduce((sum, s) => {
    const cache = priceCache[s.sym];
    const price = cache?.price ?? s.price;
    const twd = (s.currency ?? 'TWD') === 'USD' ? USD_TWD_RATE : 1;
    return sum + price * s.qty * twd;
  }, 0));
  pushRow('現金', cashAssets.filter(a => (a.kind || 'deposit') === 'cash').reduce((sum, a) => sum + (Number(a.amount) || 0), 0));
  pushRow('存款', cashAssets.filter(a => (a.kind || 'deposit') !== 'cash').reduce((sum, a) => sum + (Number(a.amount) || 0), 0));

  return { labels: rows.map(([label]) => label), values: rows.map(([, value]) => value) };
}

function renderDashboardAssets() {
  const container = document.getElementById('home-asset-list');
  if (!container) return;

  const dist = getAssetDistributionData();
  const total = dist.values.reduce((sum, value) => sum + value, 0);
  const meta = {
    '台股': { icon:'ti-chart-candle', color:'#18B7C9', bg:'rgba(24,183,201,.12)', sub:getAssetSymbols('tw') },
    '美股': { icon:'ti-building-skyscraper', color:'#6366f1', bg:'rgba(99,102,241,.12)', sub:getAssetSymbols('us') },
    'ETF': { icon:'ti-chart-bar', color:'#a855f7', bg:'rgba(168,85,247,.12)', sub:getAssetSymbols('etf') },
    '基金': { icon:'ti-report-money', color:'#ec4899', bg:'rgba(236,72,153,.12)', sub:getAssetSymbols('fund') },
    '加密': { icon:'ti-currency-bitcoin', color:'#f59e0b', bg:'rgba(245,158,11,.12)', sub:getAssetSymbols('crypto') },
    '現金': { icon:'ti-cash', color:'#22c55e', bg:'rgba(34,197,94,.12)', sub:getCashNames('cash') },
    '存款': { icon:'ti-building-bank', color:'#14b8a6', bg:'rgba(20,184,166,.12)', sub:getCashNames('deposit') },
  };

  if (!dist.labels.length) {
    container.innerHTML = `<div style="padding:18px 16px;color:var(--t2);font-size:13px">尚無資產資料</div>`;
    return;
  }

  container.innerHTML = dist.labels.map((label, idx) => {
    const value = dist.values[idx];
    const pct = total > 0 ? value / total * 100 : 0;
    const item = meta[label] || { icon:'ti-wallet', color:'var(--brand)', bg:'var(--brand-subtle)', sub:'' };
    return `
      <div class="asset-item">
        <div class="a-icon" style="background:${item.bg}">
          <i class="ti ${item.icon}" style="color:${item.color}"></i>
        </div>
        <div style="flex:1;min-width:0">
          <div class="a-name">${label}</div>
          <div class="a-sub">${item.sub || '未設定'}</div>
          <div class="a-bar-wrap"><div class="a-bar" style="width:${Math.max(4, Math.min(100, pct)).toFixed(1)}%;background:${item.color}"></div></div>
        </div>
        <div style="text-align:right">
          <div class="a-val">NT$${value.toLocaleString()}</div>
          <div class="a-chg" style="color:var(--t2)">${pct.toFixed(2)}% 占比</div>
        </div>
      </div>`;
  }).join('');
}

function getAssetSymbols(type) {
  const symbols = userStocks
    .filter(s => s.assetType === type)
    .map(s => s.sym)
    .slice(0, 4);
  return symbols.length ? symbols.join('・') : '未設定';
}

function getCashNames(kind) {
  const names = cashAssets
    .filter(a => kind === 'cash' ? (a.kind || 'deposit') === 'cash' : (a.kind || 'deposit') !== 'cash')
    .map(a => a.name)
    .slice(0, 4);
  return names.length ? names.join('・') : '未設定';
}

function renderCashAssets() {
  const containers = [
    document.getElementById('cash-assets-list'),
    document.getElementById('cash-assets-list-invest'),
  ].filter(Boolean);
  const summaryValue = document.getElementById('cash-summary-value');
  const summaryPct = document.getElementById('cash-summary-pct');
  const summaryBar = document.getElementById('cash-summary-bar');

  const cashTotal = getCashTotal();
  if (summaryValue) summaryValue.textContent = 'NT$' + Math.round(cashTotal).toLocaleString();

  const assetTotal = getAssetDistributionData().values.reduce((sum, v) => sum + v, 0);
  const pct = assetTotal > 0 ? (cashTotal / assetTotal * 100) : 0;
  if (summaryPct) summaryPct.textContent = pct.toFixed(2) + '% 占比';
  if (summaryBar) summaryBar.style.width = Math.max(5, Math.min(35, pct)).toFixed(1) + '%';
  renderDashboardAssets();

  if (!containers.length) return;

  if (!cashAssets.length) {
    const emptyHtml = `
      <div style="padding:14px 16px;color:var(--t2);font-size:12px;border-bottom:1px solid var(--border)">
        尚未建立現金或存款
      </div>`;
    containers.forEach(container => { container.innerHTML = emptyHtml; });
    return;
  }

  const html = cashAssets.map((asset, idx) => {
    const icon = asset.kind === 'cash' ? 'ti-cash' : 'ti-building-bank';
    const color = asset.kind === 'cash' ? '#22c55e' : '#18B7C9';
    return `
      <div class="asset-item" data-cash-idx="${idx}">
        <div class="a-icon" style="background:rgba(34,197,94,.12)">
          <svg viewBox="0 0 40 40"><rect x="8" y="8" width="24" height="24" rx="4" fill="rgba(34,197,94,.1)" stroke="rgba(34,197,94,.3)" stroke-width="1"/></svg>
          <i class="ti ${icon}" style="color:${color}"></i>
        </div>
        <div style="flex:1;min-width:0">
          <div class="a-name">${asset.name}</div>
          <div class="a-sub">${asset.institution || '未設定'}${asset.note ? '・' + asset.note : ''}</div>
        </div>
        <div style="text-align:right">
          <div class="a-val">NT$${Math.round(asset.amount).toLocaleString()}</div>
          <div style="display:flex;gap:6px;justify-content:flex-end;margin-top:6px">
            <button class="act-btn edit-btn" onclick="editCashAsset(${idx})" title="編輯"><i class="ti ti-pencil"></i></button>
            <button class="act-btn del-btn-s" onclick="deleteCashAsset(${idx})" title="刪除"><i class="ti ti-trash"></i></button>
          </div>
        </div>
      </div>`;
  }).join('');
  containers.forEach(container => { container.innerHTML = html; });
}

function showCashAssetEditor() {
  editingCashAssetIdx = null;
  document.getElementById('cash-sheet-title').textContent = '新增現金/存款';
  document.getElementById('cash-save-btn').textContent = '儲存';
  document.getElementById('cash-kind').value = 'cash';
  document.getElementById('cash-name').value = '';
  document.getElementById('cash-bank').value = '';
  document.getElementById('cash-amount').value = '';
  document.getElementById('cash-note').value = '';
  document.getElementById('overlay-cashasset').classList.add('open');
}

function editCashAsset(idx) {
  const asset = cashAssets[idx];
  if (!asset) return;
  editingCashAssetIdx = idx;
  document.getElementById('cash-sheet-title').textContent = '編輯現金/存款';
  document.getElementById('cash-save-btn').textContent = '更新';
  document.getElementById('cash-kind').value = asset.kind || 'deposit';
  document.getElementById('cash-name').value = asset.name || '';
  document.getElementById('cash-bank').value = asset.institution || '';
  document.getElementById('cash-amount').value = asset.amount || '';
  document.getElementById('cash-note').value = asset.note || '';
  document.getElementById('overlay-cashasset').classList.add('open');
}

function saveCashAsset() {
  const kind = document.getElementById('cash-kind').value || 'deposit';
  const name = document.getElementById('cash-name').value.trim() || (kind === 'cash' ? '現金' : '存款');
  const institution = document.getElementById('cash-bank').value.trim();
  const amount = parseFloat(document.getElementById('cash-amount').value);
  const note = document.getElementById('cash-note').value.trim();

  if (!amount || amount < 0) { showToast('請輸入有效金額'); return; }

  const asset = normalizeCashAsset({
    id: editingCashAssetIdx !== null ? cashAssets[editingCashAssetIdx].id : undefined,
    kind, name, institution, amount, note,
  });

  if (editingCashAssetIdx !== null) {
    cashAssets[editingCashAssetIdx] = asset;
    showToast('已更新現金/存款');
  } else {
    cashAssets.push(asset);
    showToast('已新增現金/存款');
  }

  editingCashAssetIdx = null;
  cashAssetsMigrated = true;
  saveAll();
  closeOverlay('overlay-cashasset');
  syncPortfolioViews();
}

function deleteCashAsset(idx) {
  if (idx < 0 || idx >= cashAssets.length) return;
  const asset = cashAssets[idx];
  if (!confirm(`確定刪除 ${asset.name}？`)) return;
  cashAssets.splice(idx, 1);
  cashAssetsMigrated = true;
  saveAll();
  syncPortfolioViews();
  showToast('已刪除 ' + asset.name);
}

function syncPortfolioViews() {
  renderUserStocks();
  renderCashAssets();
  renderDashboardAssets();
  renderInvestPage();
  renderDashboard();
  updateDashboardInvest();
  renderHomeTx();
  if (currentTab === 'home' && chartsInit.home) refreshHomeChart();
  if (currentTab === 'analysis') {
    chartsInit.analysis = false;
    setTimeout(() => {
      if (currentTab === 'analysis') {
        initAnalysisCharts();
        chartsInit.analysis = true;
      }
    }, 120);
  }
}

function syncPresetCompatibility() {
  PRESET_STOCKS.length = 0;
  userStocks.forEach(s => {
    PRESET_STOCKS.push({
      ...s,
      cost: s.avg,
      basePrice: priceCache[s.sym]?.price ?? s.price,
    });
  });
}

function fmtPrice(price, currency, decimals) {
  const n = Number(price) || 0;
  const d = decimals ?? (n >= 1000 ? 0 : n >= 10 ? 2 : 4);
  const prefix = currency === 'USD' ? '$' : '';
  return prefix + n.toFixed(d);
}

function fmtMoney(value, currency) {
  const prefix = currency === 'USD' ? '$' : 'NT$';
  return prefix + Math.round(Math.abs(value)).toLocaleString();
}

function calcPnl(cost, price, qty) {
  const costVal = cost * qty;
  const mktVal = price * qty;
  const pnl = mktVal - costVal;
  const pct = costVal > 0 ? (pnl / costVal * 100) : 0;
  return { costVal, mktVal, pnl, pct };
}

function getAlphaGlobalQuoteSymbol(stock) {
  if (stock.assetType === 'crypto') return null;
  if (stock.currency === 'USD') return stock.sym;
  if (/^\d+$/.test(stock.sym)) return `${stock.sym}.TW`;
  return stock.sym;
}

async function fetchGlobalQuote(stock) {
  const symbol = getAlphaGlobalQuoteSymbol(stock);
  if (!symbol) return null;

  const url = new URL('https://www.alphavantage.co/query');
  url.searchParams.set('function', 'GLOBAL_QUOTE');
  url.searchParams.set('symbol', symbol);
  url.searchParams.set('apikey', ALPHA_VANTAGE_API_KEY);

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data.Note || data.Information) throw new Error(data.Note || data.Information);

  const quote = data['Global Quote'];
  const price = Number(quote?.['05. price']);
  const prev = Number(quote?.['08. previous close']) || price;
  if (!Number.isFinite(price) || price <= 0) return null;
  return { price, prev, source: 'alpha', symbol };
}

async function fetchTwseDailyQuote(stock) {
  if (!/^\d+$/.test(stock.sym)) return null;
  const now = new Date();
  const date = String(now.getFullYear()) +
    String(now.getMonth() + 1).padStart(2, '0') +
    String(now.getDate()).padStart(2, '0');
  const url = new URL('https://www.twse.com.tw/exchangeReport/STOCK_DAY');
  url.searchParams.set('response', 'json');
  url.searchParams.set('date', date);
  url.searchParams.set('stockNo', stock.sym);

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`TWSE HTTP ${res.status}`);
  const data = await res.json();
  const rows = Array.isArray(data?.data) ? data.data : [];
  const last = rows[rows.length - 1];
  const price = Number(String(last?.[6] || '').replace(/,/g, ''));
  const prev = priceCache[stock.sym]?.price || price;
  if (!Number.isFinite(price) || price <= 0) return null;
  return { price, prev, source: 'twse-daily', symbol: stock.sym };
}

async function fetchCryptoRate(stock) {
  const url = new URL('https://www.alphavantage.co/query');
  url.searchParams.set('function', 'CURRENCY_EXCHANGE_RATE');
  url.searchParams.set('from_currency', stock.sym);
  url.searchParams.set('to_currency', 'USD');
  url.searchParams.set('apikey', ALPHA_VANTAGE_API_KEY);

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data.Note || data.Information) throw new Error(data.Note || data.Information);

  const rate = data['Realtime Currency Exchange Rate'];
  const price = Number(rate?.['5. Exchange Rate']);
  const prev = priceCache[stock.sym]?.price || price;
  if (!Number.isFinite(price) || price <= 0) return null;
  return { price, prev, source: 'alpha-crypto', symbol: stock.sym };
}

async function fetchQuote(stock) {
  if (stock.assetType === 'crypto') return fetchCryptoRate(stock);
  if (stock.currency === 'USD') return fetchGlobalQuote(stock);
  return fetchTwseDailyQuote(stock);
}

function setTickerStatus(text, updating = false) {
  const status = document.getElementById('ticker-status');
  const badge = document.querySelector('.hero-ticker-badge');
  if (status) status.textContent = text;
  if (badge) badge.classList.toggle('updating', updating);
}

function updateQuoteCache(stock, quote) {
  if (!quote) return false;
  const current = priceCache[stock.sym]?.price || stock.price || stock.avg || quote.price;
  priceCache[stock.sym] = {
    price: quote.price,
    prev: quote.prev || current,
    source: quote.source,
    alphaSymbol: quote.symbol,
    updatedAt: new Date().toISOString(),
  };
  return true;
}

const tickerEngine = {
  timer: null,
  lastUpdate: null,
  inFlight: false,
  lastError: '',
  cursor: 0,

  focusAssetType(type) {
    const uniqueStocks = getUniqueStocks();
    const idx = uniqueStocks.findIndex(stock => stock.assetType === type);
    if (idx >= 0) this.cursor = idx;
  },

  async tick() {
    if (this.inFlight) return;
    this.inFlight = true;
    setTickerStatus('更新中', true);

    const uniqueStocks = getUniqueStocks();

    if (!uniqueStocks.length) {
      this.inFlight = false;
      setTickerStatus('NO DATA', false);
      return;
    }

    const batch = [];
    for (let i = 0; i < Math.min(QUOTES_PER_TICK, uniqueStocks.length); i++) {
      batch.push(uniqueStocks[(this.cursor + i) % uniqueStocks.length]);
    }
    this.cursor = (this.cursor + batch.length) % uniqueStocks.length;

    let updated = 0;
    try {
      const results = await Promise.allSettled(batch.map(stock => fetchQuote(stock)));
      results.forEach((result, idx) => {
        if (result.status === 'fulfilled' && updateQuoteCache(batch[idx], result.value)) updated++;
      });

      this.lastError = updated ? '' : '沒有取得新報價';
      this.lastUpdate = new Date();
    } catch (error) {
      this.lastError = error.message || '行情更新失敗';
    } finally {
      this.inFlight = false;
      setTickerStatus(updated ? 'LIVE' : 'WAIT', false);
      renderUserStocks();
      renderInvestPage();
      renderDashboardAssets();
      updateDashboardInvest();
      if (currentTab === 'home' && chartsInit.home) refreshHomeChart();
      if (!updated && this.lastError) console.warn('[FinFlow] Quote refresh:', this.lastError);
    }
  },

  start() {
    if (this.timer) return;
    this.tick();
    this.timer = setInterval(() => this.tick(), QUOTE_REFRESH_MS);
  },

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  },
};

function getUniqueStocks() {
  const uniqueStocks = [];
  const seen = new Set();
  userStocks.forEach(stock => {
    const key = `${stock.sym}:${stock.assetType}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueStocks.push(stock);
    }
  });
  return uniqueStocks;
}

function renderInvestPage() {
  userStocks.forEach((s, idx) => {
    const card = document.querySelector(`[data-user-idx="${idx}"]`);
    if (!card) return;

    const cache = priceCache[s.sym];
    const price = cache?.price ?? s.price;
    const prev = cache?.prev ?? s.price;
    const diff = price - prev;
    const diffPct = prev > 0 ? diff / prev * 100 : 0;
    const up = diff >= 0;
    const { pnl, pct, mktVal } = calcPnl(s.avg, price, s.qty);
    const cur = s.currency ?? 'TWD';
    const prefix = cur === 'USD' ? '$' : 'NT$';

    const priceEl = card.querySelector('.s-price-val');
    const chgEl = card.querySelector('.s-price-chg');
    const pnlSpan = card.querySelector('.user-pnl');
    const ssVs = card.querySelectorAll('.ss-v');

    if (priceEl) priceEl.textContent = fmtPrice(price, cur);
    if (chgEl) {
      chgEl.textContent = `${up ? '+' : ''}${fmtPrice(diff, cur)} (${up ? '+' : ''}${diffPct.toFixed(2)}%)`;
      chgEl.className = 's-price-chg ' + (up ? 'profit' : 'loss');
    }
    if (ssVs[2]) ssVs[2].textContent = prefix + Math.round(mktVal).toLocaleString();
    if (pnlSpan) {
      pnlSpan.textContent = `${pnl >= 0 ? '+' : '-'}${fmtMoney(pnl, cur)} (${pnl >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
      pnlSpan.className = 'user-pnl pnl-tag ' + (pnl >= 0 ? 'up' : 'dn');
    }
  });
}

function calcTotalInvestPnl() {
  let totalPnl = 0;
  let totalCost = 0;

  userStocks.forEach(s => {
    const cache = priceCache[s.sym];
    const price = cache?.price ?? s.price;
    const twd = (s.currency ?? 'TWD') === 'USD' ? USD_TWD_RATE : 1;
    const { pnl, costVal } = calcPnl(s.avg, price, s.qty);
    totalPnl += pnl * twd;
    totalCost += costVal * twd;
  });

  const pct = totalCost > 0 ? totalPnl / totalCost * 100 : 0;
  return { totalPnl, pct };
}

function updateDashboardInvest() {
  const { totalPnl, pct } = calcTotalInvestPnl();
  const pnlEl = document.getElementById('dash-invest-pnl');
  const subEl = document.getElementById('dash-invest-sub');

  if (pnlEl) {
    pnlEl.textContent = (totalPnl >= 0 ? '+' : '-') + 'NT$' + Math.round(Math.abs(totalPnl)).toLocaleString();
    pnlEl.className = 'stat-card-value ' + (totalPnl >= 0 ? 'profit' : 'loss');
  }
  if (subEl) {
    const timeText = tickerEngine.lastUpdate
      ? `，${tickerEngine.lastUpdate.toLocaleTimeString('zh-TW', { hour:'2-digit', minute:'2-digit' })} 更新`
      : '';
    subEl.textContent = `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}% 投資損益${timeText}`;
    subEl.className = 'stat-card-sub ' + (pct >= 0 ? 'profit' : 'loss');
  }

  updateNetWorthBanner();
}

function calcNetWorth() {
  const cash = getCashTotal();
  let investTWD = 0;
  userStocks.forEach(s => {
    const cache = priceCache[s.sym];
    const price = cache?.price ?? s.price;
    const twd = (s.currency ?? 'TWD') === 'USD' ? USD_TWD_RATE : 1;
    investTWD += price * s.qty * twd;
  });
  return cash + investTWD;
}

let _prevNetWorth = 0;

function updateNetWorthBanner() {
  const nw = calcNetWorth();
  const diff = _prevNetWorth > 0 ? nw - _prevNetWorth : 0;
  const diffPct = _prevNetWorth > 0 ? diff / _prevNetWorth * 100 : 0;

  const bnEl = document.getElementById('banner-net-worth');
  const bcEl = document.getElementById('banner-net-change');
  const sbEl = document.getElementById('home-chart-subtitle');

  if (bnEl) bnEl.textContent = 'NT$' + Math.round(nw).toLocaleString();
  if (sbEl) sbEl.textContent = 'NT$' + Math.round(nw).toLocaleString();
  if (bcEl) {
    if (_prevNetWorth === 0) {
      bcEl.textContent = '等待第一次行情更新';
    } else {
      bcEl.textContent = `${diff >= 0 ? '+' : '-'}NT$${Math.round(Math.abs(diff)).toLocaleString()} (${diff >= 0 ? '+' : ''}${diffPct.toFixed(2)}%)`;
      bcEl.style.color = diff >= 0 ? 'var(--profit)' : 'var(--loss)';
    }
  }

  if (_prevNetWorth === 0) _prevNetWorth = nw;
}

function renderUserStocks() {
  ['tw','us','etf','fund','crypto'].forEach(type => {
    const container = document.getElementById('user-stocks-' + type);
    if (!container) return;

    const filtered = userStocks
      .map((s, globalIdx) => ({ ...s, globalIdx }))
      .filter(s => (s.assetType || 'tw') === type);

    if (!filtered.length) {
      container.innerHTML = '';
      return;
    }

    container.innerHTML = filtered.map(s => {
      const cache = priceCache[s.sym];
      const price = cache?.price ?? s.price;
      const { pnl, pct, mktVal } = calcPnl(s.avg, price, s.qty);
      const up = pnl >= 0;
      const cur = s.currency ?? 'TWD';
      const prefix = cur === 'USD' ? '$' : 'NT$';
      const updatedAt = cache?.updatedAt
        ? new Date(cache.updatedAt).toLocaleTimeString('zh-TW', { hour:'2-digit', minute:'2-digit' })
        : '尚未更新';

      return `
      <div class="stock-card" data-user-idx="${s.globalIdx}">
        <div class="stock-card-glow"></div>
        <div class="stock-header">
          <div class="stock-badge">
            <div class="stock-icon">
              <svg viewBox="0 0 44 44"><rect width="44" height="44" rx="12" fill="var(--brand-subtle)"/></svg>
              <span>${s.sym.slice(0,4)}</span>
            </div>
            <div>
              <div class="s-code">${s.sym}</div>
              <div class="s-name">${s.name}</div>
            </div>
          </div>
          <div class="s-price">
            <div class="s-price-val">${fmtPrice(price, cur)}</div>
            <div class="s-price-chg ${up ? 'profit' : 'loss'}">${updatedAt}</div>
          </div>
        </div>
        <div class="stock-stats">
          <div class="ss-item"><span class="ss-l">持有數量</span><span class="ss-v">${Number(s.qty).toLocaleString()}</span></div>
          <div class="ss-item"><span class="ss-l">平均成本</span><span class="ss-v">${Number(s.avg).toFixed(2)}</span></div>
          <div class="ss-item"><span class="ss-l">市值</span><span class="ss-v">${prefix}${Math.round(mktVal).toLocaleString()}</span></div>
        </div>
        <div class="pnl-bar">
          <span class="user-pnl pnl-tag ${up ? 'up' : 'dn'}">
            ${pnl >= 0 ? '+' : '-'}${fmtMoney(pnl, cur)} (${pnl >= 0 ? '+' : ''}${pct.toFixed(2)}%)
          </span>
          <div style="display:flex;gap:6px">
            <button class="act-btn edit-btn" onclick="editStock(${s.globalIdx})" title="編輯">
              <i class="ti ti-pencil"></i>
            </button>
            <button class="act-btn del-btn-s" onclick="deleteStock(${s.globalIdx})" title="刪除">
              <i class="ti ti-trash"></i>
            </button>
          </div>
        </div>
      </div>`;
    }).join('');
  });
}

function showAddStock() {
  editingStockIdx = null;
  document.getElementById('stock-sheet-title').textContent = '新增持股';
  document.getElementById('stock-save-btn').textContent = '儲存持股';
  ['stock-symbol','stock-name','stock-qty','stock-price','stock-fee','stock-tax','stock-note']
    .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  document.getElementById('stock-date').value = new Date().toISOString().split('T')[0];
  document.querySelectorAll('#asset-type-sel button').forEach((b,i) => {
    b.className = 'type-tab' + (i === 0 ? ' t-trf' : '');
    b.style.borderColor = i === 0 ? '' : 'var(--border)';
  });
  calcStock();
  document.getElementById('overlay-stock').classList.add('open');
}

function editStock(globalIdx) {
  const s = userStocks[globalIdx];
  if (!s) return;
  editingStockIdx = globalIdx;

  document.getElementById('stock-sheet-title').textContent = '編輯持股';
  document.getElementById('stock-save-btn').textContent = '更新持股';
  document.getElementById('stock-symbol').value = s.sym;
  document.getElementById('stock-name').value = s.name;
  document.getElementById('stock-qty').value = s.qty;
  document.getElementById('stock-price').value = s.price;
  document.getElementById('stock-fee').value = s.fee || 0;
  document.getElementById('stock-tax').value = s.tax || 0;
  document.getElementById('stock-note').value = s.note || '';
  document.getElementById('stock-date').value = s.date || new Date().toISOString().split('T')[0];

  document.querySelectorAll('#asset-type-sel button').forEach(b => {
    const match = b.dataset.atype === (s.assetType || 'tw');
    b.className = 'type-tab' + (match ? ' t-trf' : '');
    b.style.borderColor = match ? '' : 'var(--border)';
  });

  calcStock();
  document.getElementById('overlay-stock').classList.add('open');
}

function selectAssetType(btn) {
  document.querySelectorAll('#asset-type-sel button').forEach(b => {
    b.className = 'type-tab';
    b.style.borderColor = 'var(--border)';
  });
  btn.className = 'type-tab t-trf';
  btn.style.borderColor = '';
}

function calcStock() {
  const qty = parseFloat(document.getElementById('stock-qty')?.value) || 0;
  const price = parseFloat(document.getElementById('stock-price')?.value) || 0;
  const fee = parseFloat(document.getElementById('stock-fee')?.value) || 0;
  const tax = parseFloat(document.getElementById('stock-tax')?.value) || 0;
  const total = qty * price + fee + tax;
  const avg = qty > 0 ? total / qty : 0;

  const sym = document.getElementById('stock-symbol')?.value.toUpperCase() || '';
  if (sym && STOCK_NAMES[sym]) document.getElementById('stock-name').value = STOCK_NAMES[sym];

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  setText('calc-total', 'NT$' + Math.round(total).toLocaleString());
  setText('calc-avg', avg.toFixed(2));
  setText('calc-value', 'NT$' + Math.round(qty * price).toLocaleString());
  setText('calc-pnl', '0.00%');
}

function saveStock() {
  const sym = document.getElementById('stock-symbol').value.trim().toUpperCase();
  const name = document.getElementById('stock-name').value.trim() || sym;
  const qty = parseFloat(document.getElementById('stock-qty').value);
  const price = parseFloat(document.getElementById('stock-price').value);
  const fee = parseFloat(document.getElementById('stock-fee').value) || 0;
  const tax = parseFloat(document.getElementById('stock-tax').value) || 0;
  const note = document.getElementById('stock-note').value;
  const date = document.getElementById('stock-date').value;
  const atype = document.querySelector('#asset-type-sel button.t-trf')?.dataset?.atype || 'tw';

  if (!sym) { showToast('請輸入股票代號'); return; }
  if (!qty || qty <= 0) { showToast('請輸入有效數量'); return; }
  if (!price || price <= 0) { showToast('請輸入有效價格'); return; }

  const total = qty * price + fee + tax;
  const entry = normalizeHolding({
    sym, name, qty, price, fee, tax, total, note, date,
    assetType: atype,
    currency: inferCurrency(sym, atype),
    addedAt: new Date().toLocaleDateString('zh-TW'),
  });

  if (editingStockIdx !== null) {
  userStocks[editingStockIdx] = { ...userStocks[editingStockIdx], ...entry };
    showToast('已更新 ' + sym);
  } else {
    userStocks.push(entry);
    showToast('已新增 ' + sym);
  }

  if (!priceCache[sym]) {
    priceCache[sym] = { price, prev: price, source: 'manual', updatedAt: null };
  }
  syncPresetCompatibility();

  editingStockIdx = null;
  saveAll();
  closeOverlay('overlay-stock');
  syncPortfolioViews();
  tickerEngine.tick();
}

function deleteStock(globalIdx) {
  if (globalIdx < 0 || globalIdx >= userStocks.length) return;
  const sym = userStocks[globalIdx].sym;
  if (!confirm(`確定刪除 ${sym} 持股？`)) return;
  userStocks.splice(globalIdx, 1);
  if (!userStocks.some(stock => stock.sym === sym)) delete priceCache[sym];
  syncPresetCompatibility();
  saveAll();
  syncPortfolioViews();
  showToast('已刪除 ' + sym);
}

document.addEventListener('DOMContentLoaded', () => {
  const seg = document.getElementById('seg-invest');
  if (!seg) return;
  seg.addEventListener('click', e => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    document.querySelectorAll('#seg-invest .seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    ['tw','us','etf','fund','crypto','cash'].forEach(t => {
      const el = document.getElementById('inv-' + t);
      if (el) el.style.display = btn.dataset.inv === t ? 'block' : 'none';
    });
    tickerEngine.focusAssetType(btn.dataset.inv);
    tickerEngine.tick();
    renderUserStocks();
    renderInvestPage();
  });
});
