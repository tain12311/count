/* ============================================================
   js/07_init.js  ·  啟動流程（最後載入）
   ============================================================ */

(function boot() {
  /* 1. 讀取 localStorage */
  loadAll();
  ensurePortfolioData();
  ensureCashAssets();

  /* 2. 套用外觀 */
  document.documentElement.style.setProperty('--h', activeHue);
  applyLight(lightMode);
  setColorMode(colorMode);

  /* 3. 月份標籤 */
  const MONTHS = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  const ml = document.getElementById('month-label');
  if (ml) ml.textContent = currentYear + '年 ' + MONTHS[currentMonth];

  /* 4. 色票 */
  buildSwatches();

  /* 5. 注入「管理」按鈕 */
  const secHead = document.querySelector('#page-book .sec-head');
  if (secHead && !document.getElementById('manage-toggle-btn')) {
    const btn = document.createElement('button');
    btn.id = 'manage-toggle-btn'; btn.className = 'manage-btn';
    btn.innerHTML = '<i class="ti ti-edit"></i> 管理';
    btn.onclick = toggleManageMode;
    secHead.appendChild(btn);
  }

  /* 6. 渲染資料 */
  renderTxList();
  renderHomeTx();
  renderDashboard();
  renderUserStocks();
  renderCashAssets();
  renderDashboardAssets();
  renderInvestPage();

  /* 7. 首頁圖表 + 啟動股票引擎 */
  setTimeout(() => {
    initHomeChart();
    tickerEngine.start(); // 首頁預設啟動
    chartsInit.home = true;
  }, 300);
})();
