/* ============================================================
   data/defaultData.js  ·  預設示範資料
   ============================================================
   這裡存放：
     ・DEFAULT_TX_STORE  → 記帳預設資料（按月份 YYYYMM 分類）
     ・STOCK_NAMES       → 股票代號自動帶入名稱對照表
   ============================================================
   如何新增預設資料：
     在對應月份陣列裡加一個物件，格式如下：
     {
       id:     <唯一數字>,
       name:   '描述',
       cat:    '餐飲' | '交通' | '購物' | '住宅' | '醫療' | '娛樂' | '教育' | '其他' | '薪資' | '投資',
       payway: '信用卡' | '現金' | '悠遊卡' | '銀行轉帳' | 'Line Pay',
       date:   'MM/DD',
       amount: 正數=收入  負數=支出,
       type:   'income' | 'expense' | 'transfer'
     }
   ============================================================ */

const DEFAULT_TX_STORE = {
  '202606': [
    { id:1,  name:'午餐・餐廳',         cat:'餐飲', payway:'信用卡',   date:'06/27', amount:-150,   type:'expense' },
    { id:2,  name:'薪水入帳',           cat:'薪資', payway:'銀行轉帳', date:'06/26', amount:42000,  type:'income'  },
    { id:3,  name:'買入 0050 × 100股',  cat:'投資', payway:'證券戶',   date:'06/22', amount:-19360, type:'expense' },
    { id:4,  name:'房租',               cat:'住宅', payway:'銀行轉帳', date:'06/01', amount:-18000, type:'expense' },
    { id:5,  name:'Steam 遊戲',         cat:'娛樂', payway:'信用卡',   date:'06/18', amount:-390,   type:'expense' },
    { id:6,  name:'悠遊卡儲值',         cat:'交通', payway:'現金',     date:'06/15', amount:-200,   type:'expense' },
    { id:7,  name:'看診',               cat:'醫療', payway:'健保',     date:'06/14', amount:-600,   type:'expense' },
    { id:8,  name:'書籍・Bookwalker',   cat:'教育', payway:'信用卡',   date:'06/10', amount:-450,   type:'expense' },
  ],
  '202605': [
    { id:9,  name:'薪水入帳',           cat:'薪資', payway:'銀行轉帳', date:'05/25', amount:42000,  type:'income'  },
    { id:10, name:'房租',               cat:'住宅', payway:'銀行轉帳', date:'05/01', amount:-18000, type:'expense' },
    { id:11, name:'餐廳聚餐',           cat:'餐飲', payway:'信用卡',   date:'05/20', amount:-2800,  type:'expense' },
    { id:12, name:'健身房會員',         cat:'醫療', payway:'信用卡',   date:'05/05', amount:-1200,  type:'expense' },
    { id:13, name:'Netflix',            cat:'娛樂', payway:'信用卡',   date:'05/10', amount:-390,   type:'expense' },
  ],
  '202604': [
    { id:14, name:'薪水入帳',           cat:'薪資', payway:'銀行轉帳', date:'04/25', amount:45000,  type:'income'  },
    { id:15, name:'房租',               cat:'住宅', payway:'銀行轉帳', date:'04/01', amount:-18000, type:'expense' },
    { id:16, name:'網購',               cat:'購物', payway:'信用卡',   date:'04/12', amount:-3200,  type:'expense' },
    { id:17, name:'高鐵票',             cat:'交通', payway:'信用卡',   date:'04/08', amount:-880,   type:'expense' },
  ],
};

/* 股票代號自動帶入名稱（可自由新增）*/
const STOCK_NAMES = {
  // 美股
  AAPL:  'Apple Inc.',
  NVDA:  'NVIDIA Corporation',
  MSFT:  'Microsoft Corp.',
  TSLA:  'Tesla Inc.',
  AMZN:  'Amazon.com',
  GOOGL: 'Alphabet Inc.',
  META:  'Meta Platforms',
  // 台股
  '0050':  '元大台灣50',
  '2330':  '台積電',
  '00878': '國泰永續高股息',
  '2317':  '鴻海精密',
  '2454':  '聯發科',
  '2882':  '國泰金',
  // ETF
  '00940': '元大台灣價值高息',
  '00692': '富邦公司治理',
  // 加密
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
  BNB: 'BNB',
};
