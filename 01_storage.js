/* ============================================================
   js/01_storage.js  ·  資料儲存 / 讀取（localStorage）
   ============================================================
   功能：
     saveAll()  → 把目前所有狀態寫入 localStorage
     loadAll()  → 頁面開啟時讀取已儲存的狀態
   
   儲存的內容：
     txStore        記帳資料（所有月份）
     userStocks     使用者新增的持股
     activeHue      主題色相
     lightMode      亮/深色模式
     colorMode      漲跌色彩習慣
     currentMonth   目前瀏覽的月份
     currentYear    目前瀏覽的年份
   ============================================================ */

const STORE_KEY = 'finflow_v2';

function saveAll() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      txStore, userStocks, cashAssets,
      activeHue, lightMode, colorMode, portfolioMigrated,
      cashAssetsMigrated,
      currentMonth, currentYear
    }));
  } catch (e) {
    console.warn('[FinFlow] 無法寫入 localStorage：', e);
  }
}

function loadAll() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return false;
    const d = JSON.parse(raw);

    // 合併記帳資料（保留預設資料結構，覆蓋同鍵月份）
    if (d.txStore)    Object.assign(txStore, d.txStore);
    if (d.userStocks) d.userStocks.forEach(s => userStocks.push(s));
    if (Array.isArray(d.cashAssets)) cashAssets = d.cashAssets;

    // 還原偏好設定
    if (d.activeHue    !== undefined) activeHue    = d.activeHue;
    if (d.lightMode    !== undefined) lightMode    = d.lightMode;
    if (d.colorMode)                  colorMode    = d.colorMode;
    if (d.portfolioMigrated !== undefined) portfolioMigrated = d.portfolioMigrated;
    if (d.cashAssetsMigrated !== undefined) cashAssetsMigrated = d.cashAssetsMigrated;
    if (d.currentMonth !== undefined) currentMonth = d.currentMonth;
    if (d.currentYear  !== undefined) currentYear  = d.currentYear;

    return true;
  } catch (e) {
    console.warn('[FinFlow] 讀取 localStorage 失敗：', e);
    return false;
  }
}
