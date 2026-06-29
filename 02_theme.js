/* ============================================================
   js/02_theme.js  ·  主題色 / 明暗模式 / 漲跌色彩
   ============================================================
   功能：
     setTheme(hue)      → 切換主色（色相 0~360）
     applyLight(bool)   → 套用亮/深色模式
     toggleLight()      → 切換亮/深色
     setColorMode(mode) → 'tw' 台式 / 'us' 美式漲跌色
     buildSwatches()    → 渲染設定頁的色票按鈕
   ============================================================ */

/* 預設色票清單（可在這裡新增/修改顏色）*/
const THEMES = [
  { h: 199, name: '科技藍', color: 'hsl(199,75%,45%)' },
  { h: 250, name: '紫羅蘭', color: 'hsl(250,75%,55%)' },
  { h: 160, name: '翡翠綠', color: 'hsl(160,65%,40%)' },
  { h:  20, name: '極光橙', color: 'hsl(20,85%,55%)'  },
  { h: 340, name: '玫瑰紅', color: 'hsl(340,75%,55%)' },
  { h:  40, name: '琥珀金', color: 'hsl(40,85%,50%)'  },
];

/* 渲染側邊欄 & 設定頁的色票 */
function buildSwatches() {
  ['sw-sidebar', 'sw-main'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = THEMES.map(t => `
      <div class="swatch${t.h === activeHue ? ' active' : ''}"
        style="background:${t.color};
               box-shadow:${t.h === activeHue ? '0 0 0 3px rgba(255,255,255,.35)' : 'none'}"
        title="${t.name}"
        onclick="setTheme(${t.h})"></div>`
    ).join('');
  });
}

/* 切換主題色 */
function setTheme(hue) {
  activeHue = hue;
  document.documentElement.style.setProperty('--h', hue);
  buildSwatches();

  // 重建所有圖表（讓顏色跟著更新）
  destroyAllCharts();
  chartsInit = {};
  if (currentTab === 'analysis') { setTimeout(initAnalysisCharts, 100); chartsInit.analysis = true; }
  if (currentTab === 'home')     { setTimeout(initHomeChart, 100);      chartsInit.home     = true; }

  saveAll();
  showToast('🎨 已套用主題');
}

/* 套用亮/深色模式 */
function applyLight(on) {
  lightMode = on;
  document.documentElement.toggleAttribute('data-light', on);
  const label = on ? '切換深色模式' : '切換亮色模式';
  const icon  = on ? 'ti-moon'      : 'ti-sun';
  ['lt-label', 'lt-label2'].forEach(id => {
    const el = document.getElementById(id); if (el) el.textContent = label;
  });
  ['lt-icon', 'lt-icon2'].forEach(id => {
    const el = document.getElementById(id); if (el) el.className = `ti ${icon}`;
  });
}

function toggleLight() {
  applyLight(!lightMode);
  saveAll();
  showToast(lightMode ? '☀️ 亮色模式' : '🌙 深色模式');
}

/* 漲跌色彩習慣切換 */
function setColorMode(mode) {
  colorMode = mode;
  const twBtn = document.getElementById('color-tw');
  const usBtn = document.getElementById('color-us');
  if (twBtn) {
    twBtn.className = 'type-tab' + (mode === 'tw' ? ' t-exp' : '');
    twBtn.style.borderColor = mode === 'tw' ? '' : 'var(--border)';
  }
  if (usBtn) {
    usBtn.className = 'type-tab' + (mode === 'us' ? ' t-inc' : '');
    usBtn.style.borderColor = mode === 'us' ? '' : 'var(--border)';
  }
  saveAll();
  showToast(mode === 'tw' ? '已切換台式（漲紅跌綠）' : '已切換美式（漲綠跌紅）');
}
