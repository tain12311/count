/* ============================================================
   js/06_charts.js  ·  Chart.js 圖表
   ============================================================
   initHomeChart()       首頁淨資產折線（從 txStore 算）
   refreshHomeChart()    重刷折線資料（股票 tick 觸發）
   initAnalysisCharts()  分析頁全部圖表
   destroyAllCharts()    銷毀全部
   ============================================================ */

const GRID = 'rgba(100,160,255,.06)';
const TICK = 'rgba(136,153,187,.70)';

function brandColor(a = 1) { return `hsla(${activeHue},78%,50%,${a})`; }
function brandGrad(ctx, a1 = .28, a2 = 0) {
  const g = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height);
  g.addColorStop(0, brandColor(a1)); g.addColorStop(1, brandColor(a2)); return g;
}
function baseScales(yFmt) {
  return {
    x: { ticks:{ font:{size:10}, color:TICK, autoSkip:false }, grid:{ color:GRID, drawBorder:false } },
    y: { ticks:{ font:{size:10}, color:TICK, callback:yFmt  }, grid:{ color:GRID, drawBorder:false } },
  };
}

function destroyAllCharts() {
  ['nwChart','pieChart','catChart','barChart','perfChart','trendChart'].forEach(id => {
    const c = document.getElementById(id);
    if (c) { const ch = Chart.getChart(c); if (ch) ch.destroy(); }
  });
}

/* ── 從 txStore 計算各月淨儲蓄累計（近12個月）── */
function calcNetWorthHistory() {
  const BASE = 2100000 - 150000 + getCashTotal(); // 跟現金/存款管理的現值保持一致
  const labels = [], data = [];
  for (let i = 11; i >= 0; i--) {
    const d   = new Date(currentYear, currentMonth - i, 1);
    const key = String(d.getFullYear()) + String(d.getMonth()+1).padStart(2,'0');
    const arr = txStore[key] || [];
    const net = arr.reduce((s,t) => s + t.amount, 0);
    labels.push((d.getMonth()+1) + '月');
    data.push(net);
  }
  // 累加成走勢
  let running = BASE;
  const cumulative = data.map(v => { running += v; return running; });
  return { labels, data: cumulative };
}

/* ── 首頁淨資產折線圖 ── */
function initHomeChart() {
  const canvas = document.getElementById('nwChart'); if (!canvas) return;
  { const ch = Chart.getChart(canvas); if (ch) ch.destroy(); }
  const ctx  = canvas.getContext('2d');
  const hist = calcNetWorthHistory();
  window._nwChart = new Chart(canvas, {
    type: 'line',
    data: {
      labels: hist.labels,
      datasets: [{
        data: hist.data,
        borderColor: brandColor(1), backgroundColor: brandGrad(ctx),
        tension: .4, fill: true, pointRadius: 3,
        pointBackgroundColor: brandColor(1), borderWidth: 2.5,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend:{ display:false }, tooltip:{ callbacks:{ label:c=>'NT$'+(c.raw/10000).toFixed(1)+'萬' } } },
      scales: baseScales(v => 'NT$'+(v/10000).toFixed(0)+'萬'),
      animation: { duration: 400 },
    }
  });
}

/* ── 重刷首頁圖表（股票 tick 時呼叫，不重建 DOM）── */
function refreshHomeChart() {
  if (!window._nwChart) { initHomeChart(); return; }
  const hist  = calcNetWorthHistory();
  const nw    = calcNetWorth();
  // 最後一個點更新為當前淨資產
  hist.data[hist.data.length - 1] = Math.round(nw);
  window._nwChart.data.labels   = hist.labels;
  window._nwChart.data.datasets[0].data = hist.data;
  window._nwChart.data.datasets[0].borderColor = brandColor(1);
  window._nwChart.data.datasets[0].pointBackgroundColor = brandColor(1);
  window._nwChart.update('none'); // 'none' = 不動畫，避免閃爍
}

/* ── 收支趨勢（近6個月實際資料）── */
function calcMonthlyTrend() {
  const labels = [], income = [], expense = [];
  for (let i = 5; i >= 0; i--) {
    const d   = new Date(currentYear, currentMonth - i, 1);
    const key = String(d.getFullYear()) + String(d.getMonth()+1).padStart(2,'0');
    const arr = txStore[key] || [];
    labels.push((d.getMonth()+1) + '月');
    income.push( arr.filter(t=>t.amount>0).reduce((s,t)=>s+t.amount,0));
    expense.push(arr.filter(t=>t.amount<0).reduce((s,t)=>s+Math.abs(t.amount),0));
  }
  return { labels, income, expense };
}

/* ── 支出分類（全部月份）── */
function calcCategoryBreakdown() {
  const totals = {};
  Object.values(txStore).forEach(arr =>
    arr.filter(t=>t.amount<0).forEach(t=>{
      totals[t.cat] = (totals[t.cat]||0) + Math.abs(t.amount);
    })
  );
  const sorted = Object.entries(totals).sort((a,b)=>b[1]-a[1]);
  if (sorted.length <= 5) return sorted;
  const top4  = sorted.slice(0,4);
  const other = sorted.slice(4).reduce((s,[,v])=>s+v, 0);
  return [...top4, ['其他', other]];
}

/* ── 分析頁全部圖表 ── */
function initAnalysisCharts() {
  destroyAllCharts();
  const brand = `hsl(${activeHue},78%,48%)`;
  const CAT_COLORS = ['#f97316','#8b5cf6','#0ea5e9','#10b981','#6b7280','#ec4899','#f59e0b'];

  /* 1. 資產分布（投資 + 現金）*/
  const pie = document.getElementById('pieChart');
  if (pie) {
    const dist = getAssetDistributionData();
    const pieColors = {
      '台股': brand,
      '美股': '#22c55e',
      'ETF': '#7c3aed',
      '基金': '#ec4899',
      '加密': '#f59e0b',
      '現金': '#10b981',
      '存款': '#14b8a6',
    };
    const colors = dist.labels.map(l => pieColors[l] || '#999');
    new Chart(pie, {
      type:'doughnut',
      data:{ labels:dist.labels,
             datasets:[{ data:dist.values,
                         backgroundColor:colors,
                         borderWidth:3, borderColor:'transparent', hoverOffset:8 }] },
      options:{ responsive:true, maintainAspectRatio:false, cutout:'63%',
                plugins:{ legend:{display:false},
                          tooltip:{callbacks:{label:c=>c.label+': NT$'+c.parsed.toLocaleString()}} } }
    });
    const leg = document.getElementById('pie-legend');
    if (leg) leg.innerHTML = dist.labels.map((label, i) =>
      `<span class="leg"><span class="leg-dot" style="background:${colors[i] || '#999'}"></span>${label} NT$${dist.values[i].toLocaleString()}</span>`).join('');
  }

  /* 2. 支出分類（真實資料）*/
  const cat = document.getElementById('catChart');
  if (cat) {
    const bd = calcCategoryBreakdown();
    const catLabels = bd.map(([k])=>k), catData = bd.map(([,v])=>Math.round(v));
    new Chart(cat, {
      type:'doughnut',
      data:{ labels:catLabels,
             datasets:[{ data:catData,
                         backgroundColor:CAT_COLORS.slice(0,catLabels.length),
                         borderWidth:3, borderColor:'transparent', hoverOffset:8 }] },
      options:{ responsive:true, maintainAspectRatio:false, cutout:'63%',
                plugins:{ legend:{display:false},
                          tooltip:{callbacks:{label:c=>c.label+': NT$'+c.parsed.toLocaleString()}} } }
    });
    const leg = document.getElementById('cat-legend');
    if (leg) leg.innerHTML = catLabels.map((l,i)=>
      `<span class="leg"><span class="leg-dot" style="background:${CAT_COLORS[i]||'#999'}"></span>${l}</span>`).join('');
  }

  /* 3. 收支趨勢（真實資料）*/
  const bar = document.getElementById('barChart');
  if (bar) {
    const tr = calcMonthlyTrend();
    new Chart(bar, {
      type:'bar',
      data:{ labels:tr.labels,
             datasets:[
               { label:'收入', data:tr.income,  backgroundColor:'rgba(34,197,94,.72)', borderRadius:6 },
               { label:'支出', data:tr.expense, backgroundColor:'rgba(244,63,94,.72)', borderRadius:6 }
             ] },
      options:{ responsive:true, maintainAspectRatio:false,
                plugins:{legend:{display:false}},
                scales:baseScales(v=>'NT$'+(v/1000).toFixed(0)+'K') }
    });
  }

  /* 4. 投資績效（用 priceCache 計算真實市值）*/
  const perf = document.getElementById('perfChart');
  if (perf) {
    const labels=['台股','美股','ETF','基金','加密'];
    const symGroups = {
      '台股': userStocks.filter(s=>s.assetType === 'tw'),
      '美股': userStocks.filter(s=>s.assetType === 'us'),
      'ETF':  userStocks.filter(s=>s.assetType === 'etf'),
      '基金': userStocks.filter(s=>s.assetType === 'fund'),
      '加密': userStocks.filter(s=>s.assetType === 'crypto'),
    };
    const toTwd = x => (x.currency === 'USD' ? USD_TWD_RATE : 1);
    const costArr = labels.map(l=>(symGroups[l]||[]).reduce((s,x)=>s+(x.avg||x.price)*x.qty*toTwd(x),0));
    const mktArr  = labels.map(l=>(symGroups[l]||[]).reduce((s,x)=>{
      const p=(priceCache[x.sym]?.price??x.price); return s+p*x.qty*toTwd(x);
    },0));
    new Chart(perf, {
      type:'bar',
      data:{ labels,
             datasets:[
               { label:'成本', data:costArr, backgroundColor:'rgba(148,163,184,.35)', borderRadius:6 },
               { label:'市值', data:mktArr,  backgroundColor:brandColor(.78),         borderRadius:6 }
             ] },
      options:{ responsive:true, maintainAspectRatio:false,
                plugins:{legend:{display:false}},
                scales:baseScales(v=>(v/10000).toFixed(0)+'萬') }
    });
  }

  /* 5. 淨資產走勢（從 txStore 計算）*/
  const trend = document.getElementById('trendChart');
  if (trend) {
    const ctx  = trend.getContext('2d');
    const hist = calcNetWorthHistory();
    new Chart(trend, {
      type:'line',
      data:{ labels:hist.labels,
             datasets:[{ data:hist.data,
                         borderColor:brandColor(1), backgroundColor:brandGrad(ctx,.18,0),
                         tension:.4, fill:true, pointRadius:2, borderWidth:2.5 }] },
      options:{ responsive:true, maintainAspectRatio:false,
                plugins:{legend:{display:false}},
                scales:{ x:{ticks:{font:{size:9},color:TICK,maxTicksLimit:6},grid:{color:GRID,drawBorder:false}},
                          y:{ticks:{font:{size:9},color:TICK,callback:v=>'NT$'+(v/10000).toFixed(0)+'萬'},grid:{color:GRID,drawBorder:false}} } }
    });
  }
}
