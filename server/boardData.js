// Classic 40-space Vietnamese Monopoly board data.
// All monetary values are integer Nghìn VNĐ (K): 15000 = 15 triệu VNĐ, 600 = 600K.

export const COLOR_GROUPS = {
  brown: { name: 'Nâu', color: '#8D5524', textColor: '#fff', spaces: [1, 3] },
  lightblue: { name: 'Xanh Nhạt', color: '#56CCF2', textColor: '#0B3550', spaces: [6, 8, 9] },
  pink: { name: 'Hồng', color: '#E84393', textColor: '#fff', spaces: [11, 13, 14] },
  orange: { name: 'Cam', color: '#F2994A', textColor: '#fff', spaces: [16, 18, 19] },
  red: { name: 'Đỏ', color: '#EB5757', textColor: '#fff', spaces: [21, 23, 24] },
  yellow: { name: 'Vàng', color: '#F2C94C', textColor: '#4A3800', spaces: [26, 27, 29] },
  green: { name: 'Xanh Lá', color: '#27AE60', textColor: '#fff', spaces: [31, 32, 34] },
  darkblue: { name: 'Xanh Đậm', color: '#1E3A8A', textColor: '#fff', spaces: [37, 39] },
};

export const RAILROAD_SPACES = [5, 15, 25, 35];
export const UTILITY_SPACES = [12, 28];
export const RAILROAD_RENT = [0, 250, 500, 1000, 2000];

export const BOARD_SPACES = [
  { id: 0, name: 'BẮT ĐẦU', shortName: 'BẮT ĐẦU', type: 'go', salary: 2000 },
  {
    id: 1, name: 'Hà Giang', shortName: 'Hà Giang', type: 'property', group: 'brown',
    price: 600, houseCost: 500, rent: [20, 100, 300, 900, 1600, 2500],
  },
  { id: 2, name: 'Khí Vận', shortName: 'Khí Vận', type: 'community' },
  {
    id: 3, name: 'Sa Pa', shortName: 'Sa Pa', type: 'property', group: 'brown',
    price: 600, houseCost: 500, rent: [40, 200, 600, 1800, 3200, 4500],
  },
  { id: 4, name: 'Thuế Thu Nhập', shortName: 'Thuế TN', type: 'tax', amount: 2000 },
  { id: 5, name: 'Ga Hà Nội', shortName: 'Ga Hà Nội', type: 'railroad', price: 2000 },
  {
    id: 6, name: 'Hải Phòng', shortName: 'Hải Phòng', type: 'property', group: 'lightblue',
    price: 1000, houseCost: 500, rent: [60, 300, 900, 2700, 4000, 5500],
  },
  { id: 7, name: 'Cơ Hội', shortName: 'Cơ Hội', type: 'chance' },
  {
    id: 8, name: 'Hạ Long', shortName: 'Hạ Long', type: 'property', group: 'lightblue',
    price: 1000, houseCost: 500, rent: [60, 300, 900, 2700, 4000, 5500],
  },
  {
    id: 9, name: 'Ninh Bình', shortName: 'Ninh Bình', type: 'property', group: 'lightblue',
    price: 1200, houseCost: 500, rent: [80, 400, 1000, 3000, 4500, 6000],
  },
  { id: 10, name: 'Ở Tù', shortName: 'Ở Tù', type: 'jail' },
  {
    id: 11, name: 'Thanh Hóa', shortName: 'Thanh Hóa', type: 'property', group: 'pink',
    price: 1400, houseCost: 1000, rent: [100, 500, 1500, 4500, 6250, 7500],
  },
  { id: 12, name: 'Điện Lực EVN', shortName: 'Điện EVN', type: 'utility', price: 1500 },
  {
    id: 13, name: 'Vinh', shortName: 'Vinh', type: 'property', group: 'pink',
    price: 1400, houseCost: 1000, rent: [100, 500, 1500, 4500, 6250, 7500],
  },
  {
    id: 14, name: 'Phong Nha', shortName: 'Phong Nha', type: 'property', group: 'pink',
    price: 1600, houseCost: 1000, rent: [120, 600, 1800, 5000, 7000, 9000],
  },
  { id: 15, name: 'Ga Huế', shortName: 'Ga Huế', type: 'railroad', price: 2000 },
  {
    id: 16, name: 'Cố Đô Huế', shortName: 'Huế', type: 'property', group: 'orange',
    price: 1800, houseCost: 1000, rent: [140, 700, 2000, 5500, 7500, 9500],
  },
  { id: 17, name: 'Khí Vận', shortName: 'Khí Vận', type: 'community' },
  {
    id: 18, name: 'Hội An', shortName: 'Hội An', type: 'property', group: 'orange',
    price: 1800, houseCost: 1000, rent: [140, 700, 2000, 5500, 7500, 9500],
  },
  {
    id: 19, name: 'Đà Nẵng', shortName: 'Đà Nẵng', type: 'property', group: 'orange',
    price: 2000, houseCost: 1000, rent: [160, 800, 2200, 6000, 8000, 10000],
  },
  { id: 20, name: 'Đỗ Xe Miễn Phí', shortName: 'Đỗ Xe', type: 'free_parking' },
  {
    id: 21, name: 'Quy Nhơn', shortName: 'Quy Nhơn', type: 'property', group: 'red',
    price: 2200, houseCost: 1500, rent: [180, 900, 2500, 7000, 8750, 10500],
  },
  { id: 22, name: 'Cơ Hội', shortName: 'Cơ Hội', type: 'chance' },
  {
    id: 23, name: 'Nha Trang', shortName: 'Nha Trang', type: 'property', group: 'red',
    price: 2200, houseCost: 1500, rent: [180, 900, 2500, 7000, 8750, 10500],
  },
  {
    id: 24, name: 'Đà Lạt', shortName: 'Đà Lạt', type: 'property', group: 'red',
    price: 2400, houseCost: 1500, rent: [200, 1000, 3000, 7500, 9250, 11000],
  },
  { id: 25, name: 'Ga Đà Nẵng', shortName: 'Ga ĐN', type: 'railroad', price: 2000 },
  {
    id: 26, name: 'Phan Thiết', shortName: 'Phan Thiết', type: 'property', group: 'yellow',
    price: 2600, houseCost: 1500, rent: [220, 1100, 3300, 8000, 9750, 11500],
  },
  {
    id: 27, name: 'Vũng Tàu', shortName: 'Vũng Tàu', type: 'property', group: 'yellow',
    price: 2600, houseCost: 1500, rent: [220, 1100, 3300, 8000, 9750, 11500],
  },
  { id: 28, name: 'Cấp Nước', shortName: 'Cấp Nước', type: 'utility', price: 1500 },
  {
    id: 29, name: 'Cần Thơ', shortName: 'Cần Thơ', type: 'property', group: 'yellow',
    price: 2800, houseCost: 1500, rent: [240, 1200, 3600, 8500, 10250, 12000],
  },
  { id: 30, name: 'Vào Tù!', shortName: 'Vào Tù!', type: 'go_to_jail' },
  {
    id: 31, name: 'Côn Đảo', shortName: 'Côn Đảo', type: 'property', group: 'green',
    price: 3000, houseCost: 2000, rent: [260, 1300, 3900, 9000, 11000, 12750],
  },
  {
    id: 32, name: 'Phú Quốc', shortName: 'Phú Quốc', type: 'property', group: 'green',
    price: 3000, houseCost: 2000, rent: [260, 1300, 3900, 9000, 11000, 12750],
  },
  { id: 33, name: 'Khí Vận', shortName: 'Khí Vận', type: 'community' },
  {
    id: 34, name: 'Biên Hòa', shortName: 'Biên Hòa', type: 'property', group: 'green',
    price: 3200, houseCost: 2000, rent: [280, 1500, 4500, 10000, 12000, 14000],
  },
  { id: 35, name: 'Ga Sài Gòn', shortName: 'Ga SG', type: 'railroad', price: 2000 },
  { id: 36, name: 'Cơ Hội', shortName: 'Cơ Hội', type: 'chance' },
  {
    id: 37, name: 'Hà Nội', shortName: 'Hà Nội', type: 'property', group: 'darkblue',
    price: 3500, houseCost: 2000, rent: [350, 1750, 5000, 11000, 13000, 15000],
  },
  { id: 38, name: 'Thuế Xa Xỉ', shortName: 'Thuế XX', type: 'tax', amount: 1000 },
  {
    id: 39, name: 'TP.HCM', shortName: 'TP.HCM', type: 'property', group: 'darkblue',
    price: 4000, houseCost: 2000, rent: [500, 2000, 6000, 14000, 17000, 20000],
  },
];

export const TOKENS = [
  { id: 'non-la', label: 'Nón Lá', emoji: '👒', color: '#E11D48' },
  { id: 'xe-may', label: 'Xe Máy', emoji: '🛵', color: '#2563EB' },
  { id: 'thuyen-rong', label: 'Thuyền Rồng', emoji: '🐉', color: '#059669' },
  { id: 'meo-tai-loc', label: 'Mèo Tài Lộc', emoji: '🐱', color: '#D97706' },
  { id: 'nha-cao-tang', label: 'Landmark', emoji: '🏙️', color: '#7C3AED' },
  { id: 'vuong-mien', label: 'Vương Miện', emoji: '👑', color: '#0891B2' },
];

export const BOT_NAMES = [
  { name: 'Bot Minh Quân', personality: 'aggressive' },
  { name: 'Bot Lan Anh', personality: 'balanced' },
  { name: 'Bot Đức Huy', personality: 'cautious' },
  { name: 'Bot Thảo Vy', personality: 'balanced' },
];

export const CHANCE_CARDS = [
  { id: 'ch_go', type: 'move_to', target: 0, collectGo: true, text: 'Tiến thẳng về ô BẮT ĐẦU! Nhận lương 2 triệu VNĐ.' },
  { id: 'ch_hcm', type: 'move_to', target: 39, collectGo: true, text: 'Bay vào TP.HCM dự hội nghị đầu tư! Đi qua BẮT ĐẦU nhận 2 triệu.' },
  { id: 'ch_dn', type: 'move_to', target: 19, collectGo: true, text: 'Du lịch biển Đà Nẵng ngắm cầu Rồng! Đi qua BẮT ĐẦU nhận 2 triệu.' },
  { id: 'ch_dl', type: 'move_to', target: 24, collectGo: true, text: 'Lên Đà Lạt săn mây cuối tuần! Đi qua BẮT ĐẦU nhận 2 triệu.' },
  { id: 'ch_hanoi', type: 'move_to', target: 37, collectGo: true, text: 'Ra Hà Nội thăm phố cổ! Đi qua BẮT ĐẦU nhận 2 triệu.' },
  { id: 'ch_gahanội', type: 'move_to', target: 5, collectGo: true, text: 'Đáp chuyến tàu nhanh đến Ga Hà Nội! Nếu đi qua BẮT ĐẦU nhận 2 triệu.' },
  { id: 'ch_rr1', type: 'nearest_railroad', rentMultiplier: 2, text: 'Tiến đến Ga Tàu gần nhất. Nếu có chủ, trả gấp đôi tiền thuê!' },
  { id: 'ch_rr2', type: 'nearest_railroad', rentMultiplier: 2, text: 'Đường sắt cao tốc! Tiến đến Ga Tàu gần nhất (thuê x2 nếu có chủ).' },
  { id: 'ch_util', type: 'nearest_utility', text: 'Kiểm tra hệ thống điện nước! Tiến đến công ty Điện/Nước gần nhất (thuê = 100K × xúc xắc).' },
  { id: 'ch_back3', type: 'move_rel', delta: -3, text: 'Quên hộ chiếu! Lùi lại 3 ô.' },
  { id: 'ch_jail', type: 'go_to_jail', text: 'Vi phạm luật giao thông! Vào thẳng Tù, không nhận lương qua BẮT ĐẦU.' },
  { id: 'ch_free', type: 'jail_card', text: 'Thẻ Miễn Phí Ra Tù! Giữ thẻ này để dùng khi cần.' },
  { id: 'ch_div', type: 'collect', amount: 500, text: 'Ngân hàng trả cổ tức quý: nhận 500K.' },
  { id: 'ch_lot', type: 'collect', amount: 1500, text: 'Đầu tư chứng khoán trúng lớn! Nhận 1,5 triệu VNĐ.' },
  { id: 'ch_repairs', type: 'repairs', house: 250, hotel: 1000, text: 'Bảo trì nhà cửa toàn bộ: trả 250K/nhà và 1 triệu/khách sạn.' },
  { id: 'ch_chair', type: 'pay_all', amount: 500, text: 'Mời cả bàn ăn lẩu liên hoan: trả mỗi người chơi 500K.' },
];

export const COMMUNITY_CARDS = [
  { id: 'cm_go', type: 'move_to', target: 0, collectGo: true, text: 'Nhận vé ưu tiên về ô BẮT ĐẦU! Thu lương 2 triệu VNĐ.' },
  { id: 'cm_err', type: 'collect', amount: 2000, text: 'Ngân hàng chuyển nhầm có lợi cho bạn! Nhận 2 triệu VNĐ.' },
  { id: 'cm_doc', type: 'pay', amount: 500, text: 'Đi khám sức khỏe định kỳ: trả 500K.' },
  { id: 'cm_stock', type: 'collect', amount: 500, text: 'Bán cổ phiếu chốt lời: nhận 500K.' },
  { id: 'cm_free', type: 'jail_card', text: 'Thẻ Bảo Lãnh Miễn Phí Ra Tù! Có thể giữ hoặc giao dịch.' },
  { id: 'cm_jail', type: 'go_to_jail', text: 'Trốn thuế bị phát hiện! Vào thẳng Tù.' },
  { id: 'cm_bday', type: 'collect_all', amount: 200, text: 'Hôm nay là sinh nhật bạn! Mỗi người chơi mừng 200K.' },
  { id: 'cm_holiday', type: 'collect', amount: 1000, text: 'Quỹ du lịch Tết đáo hạn: nhận 1 triệu VNĐ.' },
  { id: 'cm_taxref', type: 'collect', amount: 200, text: 'Được hoàn thuế thu nhập: nhận 200K.' },
  { id: 'cm_hosp', type: 'pay', amount: 1000, text: 'Sửa xe bất ngờ giữa đường: trả 1 triệu VNĐ.' },
  { id: 'cm_school', type: 'pay', amount: 500, text: 'Đóng học phí khóa nâng cấp kỹ năng: trả 500K.' },
  { id: 'cm_consult', type: 'collect', amount: 250, text: 'Nhận phí tư vấn dự án: nhận 250K.' },
  { id: 'cm_beauty', type: 'collect', amount: 100, text: 'Giải nhì cuộc thi ảnh du lịch Việt Nam: nhận 100K.' },
  { id: 'cm_inherit', type: 'collect', amount: 1000, text: 'Nhận thưởng dự án vượt tiến độ: nhận 1 triệu VNĐ.' },
  { id: 'cm_repair', type: 'repairs', house: 400, hotel: 1150, text: 'Đóng phí chỉnh trang đô thị: 400K/nhà, 1,15 triệu/khách sạn.' },
  { id: 'cm_insure', type: 'collect', amount: 1000, text: 'Bảo hiểm nhân thọ đáo hạn: nhận 1 triệu VNĐ.' },
];

export function formatMoney(amountK) {
  const sign = amountK < 0 ? '-' : '';
  const abs = Math.abs(Math.round(amountK));
  if (abs === 0) return '0K';
  if (abs >= 1000) {
    const tr = abs / 1000;
    const str = Number.isInteger(tr) ? `${tr}` : tr.toFixed(2).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
    return `${sign}${str}tr`;
  }
  return `${sign}${abs}K`;
}
