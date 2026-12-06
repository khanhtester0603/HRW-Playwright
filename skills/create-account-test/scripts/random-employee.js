#!/usr/bin/env node
// Sinh dữ liệu ngẫu nhiên cho nhân viên test AITEST trên zuizui.io.
// Dùng: node skills/create-account-test/scripts/random-employee.js [số lượng]
const { randomInt } = require('node:crypto');

const givenNames = [
  'Minh', 'Thảo', 'Lan', 'Hùng', 'Tuấn', 'Hà', 'Linh', 'Nam', 'Trang', 'Phúc',
  'Quân', 'Vy', 'Khoa', 'Ngọc', 'Long', 'Mai', 'Bảo', 'Châu', 'Đức', 'Yến',
];
// Đầu số di động Việt Nam phổ biến, để số điện thoại trông hợp lệ.
const mobilePrefixes = ['032', '033', '034', '035', '036', '037', '038', '039', '070', '076',
  '077', '078', '079', '081', '082', '083', '084', '085', '086', '088', '089', '090', '091',
  '093', '094', '096', '097', '098'];

const digits = count => Array.from({ length: count }, () => randomInt(10)).join('');
const pick = list => list[randomInt(list.length)];

function randomEmployee() {
  return {
    hoTen: `Nguyễn Văn AI ${pick(givenNames)}`,
    ngaySinh: '06/03/1994',
    soDienThoai: pick(mobilePrefixes) + digits(7),
    cccd: String(randomInt(1, 10)) + digits(11),
  };
}

module.exports = { randomEmployee };

if (require.main === module) {
  const count = Number(process.argv[2] || 1);
  if (!Number.isInteger(count) || count < 1 || count > 50) {
    console.error('Số lượng phải là số nguyên từ 1 đến 50.');
    process.exit(1);
  }
  const result = Array.from({ length: count }, randomEmployee);
  console.log(JSON.stringify(count === 1 ? result[0] : result, null, 2));
}
