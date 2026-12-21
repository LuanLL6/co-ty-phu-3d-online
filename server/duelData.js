// Duel 1v1 (20 spaces, 6x6 outer ring) board & mechanics data.
// All monetary values are integer Nghìn VNĐ (K): 10000 = 10 triệu VNĐ, 600 = 600K.

export const MAX_TRAPS_PER_PLAYER = 3;
export const MAX_SABOTAGE_HAND = 3;
export const HOUSE_RENT_MULTS = [0.7, 1.0, 1.8, 2.8];
export const MOVE_DECK = [1, 2, 3, 4, 5, 6];

export const DUEL_COLOR_GROUPS = {
  brown: { name: 'Nâu', color: '#8D5524', textColor: '#fff', spaces: [1, 2] },
  lightblue: { name: 'Xanh Nhạt', color: '#56CCF2', textColor: '#0B3550', spaces: [4, 6] },
  orange: { name: 'Cam', color: '#F2994A', textColor: '#fff', spaces: [7, 9] },
  red: { name: 'Đỏ', color: '#EB5757', textColor: '#fff', spaces: [11, 12] },
  yellow: { name: 'Vàng', color: '#F2C94C', textColor: '#4A3800', spaces: [14, 16] },
  darkblue: { name: 'Xanh Đậm', color: '#1E3A8A', textColor: '#fff', spaces: [18, 19] },
};

export const DUEL_BOARD_SPACES = [
  { id: 0, name: 'XUẤT PHÁT', shortName: 'XUẤT PHÁT', type: 'go', salary: 1500 },
  {
    id: 1, name: 'Hà Giang', shortName: 'Hà Giang', type: 'property', group: 'brown',
    price: 800, baseRent: 300, houseCost: 500, trapCost: 520,
    rent: [210, 300, 540, 840],
  },
  {
    id: 2, name: 'Sa Pa', shortName: 'Sa Pa', type: 'property', group: 'brown',
    price: 900, baseRent: 350, houseCost: 500, trapCost: 580,
    rent: [250, 350, 630, 980],
  },
  { id: 3, name: 'Kho Thẻ', shortName: 'Kho Thẻ', type: 'sabotage_draw' },
  {
    id: 4, name: 'Hạ Long', shortName: 'Hạ Long', type: 'property', group: 'lightblue',
    price: 1100, baseRent: 450, houseCost: 600, trapCost: 720,
    rent: [320, 450, 810, 1260],
  },
  { id: 5, name: 'Chợ Đen', shortName: 'Chợ Đen', type: 'sabotage_shop' },
  {
    id: 6, name: 'Ninh Bình', shortName: 'Ninh Bình', type: 'property', group: 'lightblue',
    price: 1200, baseRent: 500, houseCost: 600, trapCost: 780,
    rent: [350, 500, 900, 1400],
  },
  {
    id: 7, name: 'Huế', shortName: 'Huế', type: 'property', group: 'orange',
    price: 1400, baseRent: 600, houseCost: 800, trapCost: 910,
    rent: [420, 600, 1080, 1680],
  },
  { id: 8, name: 'Bí Ẩn', shortName: 'Bí Ẩn', type: 'mystery' },
  {
    id: 9, name: 'Hội An', shortName: 'Hội An', type: 'property', group: 'orange',
    price: 1500, baseRent: 650, houseCost: 800, trapCost: 980,
    rent: [460, 650, 1170, 1820],
  },
  { id: 10, name: 'Lễ Hội', shortName: 'Lễ Hội', type: 'festival', bonus: 900 },
  {
    id: 11, name: 'Đà Nẵng', shortName: 'Đà Nẵng', type: 'property', group: 'red',
    price: 1700, baseRent: 750, houseCost: 900, trapCost: 1100,
    rent: [530, 750, 1350, 2100],
  },
  {
    id: 12, name: 'Nha Trang', shortName: 'Nha Trang', type: 'property', group: 'red',
    price: 1800, baseRent: 800, houseCost: 900, trapCost: 1170,
    rent: [560, 800, 1440, 2240],
  },
  { id: 13, name: 'Kho Thẻ', shortName: 'Kho Thẻ', type: 'sabotage_draw' },
  {
    id: 14, name: 'Đà Lạt', shortName: 'Đà Lạt', type: 'property', group: 'yellow',
    price: 2000, baseRent: 900, houseCost: 1000, trapCost: 1300,
    rent: [630, 900, 1620, 2520],
  },
  { id: 15, name: 'Thuế Đột Xuất', shortName: 'Thuế Đột Xuất', type: 'tax', amount: 1000, grantCard: true },
  {
    id: 16, name: 'Phú Quốc', shortName: 'Phú Quốc', type: 'property', group: 'yellow',
    price: 2100, baseRent: 950, houseCost: 1000, trapCost: 1360,
    rent: [670, 950, 1710, 2660],
  },
  { id: 17, name: 'Thuế Đấu Trí', shortName: 'Thuế Đấu Trí', type: 'tax', amount: 800 },
  {
    id: 18, name: 'Hà Nội', shortName: 'Hà Nội', type: 'property', group: 'darkblue',
    price: 2600, baseRent: 1200, houseCost: 1200, trapCost: 1690,
    rent: [840, 1200, 2160, 3360],
  },
  {
    id: 19, name: 'TP.HCM', shortName: 'TP.HCM', type: 'property', group: 'darkblue',
    price: 3000, baseRent: 1400, houseCost: 1400, trapCost: 1950,
    rent: [980, 1400, 2520, 3920],
  },
];

export const TRAP_TYPES = {
  steal: { id: 'steal', name: 'Bẫy Hút Tiền', icon: '🧲', desc: 'Cướp 35% tiền mặt đối thủ (600K–3,5tr)' },
  kick_go: { id: 'kick_go', name: 'Bẫy Sút Bay', icon: '🥾', desc: 'Đá về XUẤT PHÁT (không lương) & phạt 400K' },
  lock_max: { id: 'lock_max', name: 'Bẫy Khóa Bài', icon: '🔒', desc: 'Khóa lá bài lớn nhất của đối thủ 2 lượt' },
};

export const TAX_TIERS = {
  light: { id: 'light', label: 'Nhẹ tay', mult: 0.6, icon: '🕊️' },
  normal: { id: 'normal', label: 'Bình thường', mult: 1.0, icon: '⚖️' },
  gouge: { id: 'gouge', label: 'Chặt chém', mult: 1.6, icon: '🔪' },
};

export const SABOTAGE_CARDS = {
  demolish: {
    id: 'demolish', name: 'Búa Phá Nhà', icon: '🔨', zoneWidth: 0.28,
    needsTarget: 'enemy_property', backfirePenalty: 700,
    desc: 'Hạ 1 cấp nhà hoặc tháo Nhà Bẫy đối thủ',
  },
  bomb: {
    id: 'bomb', name: 'Bom Két Sắt', icon: '💣', zoneWidth: 0.22,
    needsTarget: null, damage: 1200, backfirePenalty: 900,
    desc: 'Nổ két đối thủ mất 1,2tr',
  },
  steal_land: {
    id: 'steal_land', name: 'Cướp Đất Chớp Nhoáng', icon: '🏴‍☠️', zoneWidth: 0.15,
    needsTarget: 'enemy_stealable', backfirePenalty: 1400,
    desc: 'Cướp 1 ô đất (cấp < 3) của đối thủ',
  },
};

export const SABOTAGE_POOL = ['demolish', 'bomb', 'steal_land'];
