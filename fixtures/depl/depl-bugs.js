// Thông tin bug cho case DEPL đã biết lỗi (nguồn: docs/DEPL/bug-report-trien-khai-chuong-trinh.md).
// Khi case bị đánh Fail, verdict gắn các trường này làm annotation để bug-bot điền report.
const { RUN } = require('./depl-data');

const DATA = `Staging org THL (https://tasks.zuizui.io/deploy), cửa hàng DP-AITEST-1, chương trình tên "AITEST DEPL ${RUN} …"`;

const DEPL_BUGS = {
  'DEPL-E16': {
    severity: 'Critical',
    expected: 'changestatus?status=3 từ người duyệt vòng 1 bị từ chối (4xx hoặc error:true); chương trình giữ Chờ duyệt ở vòng 2.',
    data: `${DATA}; chương trình P-STD 2 vòng duyệt: vòng 1 DUYET1, vòng 2 ADMIN`,
  },
  'DEPL-H11': {
    severity: 'Critical',
    expected: 'Nhân viên không phải người duyệt gọi API duyệt kết quả công việc cửa hàng bị từ chối; công việc giữ trạng thái Chờ duyệt.',
    data: `${DATA}; công việc CV5 của DP-AITEST-1, người duyệt DUYET1`,
  },
  'DEPL-G09': {
    severity: 'High',
    expected: 'API từ chối khi nhân viên hoàn thành công việc cá nhân được giao cho người khác; công việc giữ trạng thái cũ.',
    data: `${DATA}; công việc cá nhân giao cho người khác`,
  },
  'DEPL-B12': {
    severity: 'Major',
    expected: 'Người nhận thông báo cá nhân thấy chương trình ở /deploy/doing (nhóm Chưa xác nhận) và tìm được theo tên.',
    data: `${DATA}; người nhận thông báo cá nhân NGOAI`,
  },
  'DEPL-B02': {
    severity: 'Major',
    expected: 'Sau lưu nháp lần đầu URL chuyển /deploy/create/:id; lưu nháp lần sau cập nhật đúng bản nháp đó, không tạo bản mới.',
    data: `${DATA}; tài khoản ADMIN`,
  },
  'DEPL-J08': {
    severity: 'Major',
    expected: 'Nhập đúng tên đầy đủ ở ô tìm "Chương trình đã tạo" thì tìm ra chương trình đó.',
    data: `${DATA}; tài khoản ADMIN`,
  },
  'DEPL-E07': {
    severity: 'Minor',
    expected: 'Ô "Lý do từ chối" chặn hoặc báo lỗi khi nhập quá 300 ký tự.',
    data: `${DATA}; chuỗi 301 ký tự`,
  },
  'DEPL-I04': {
    severity: 'Minor',
    expected: 'Ô "Nội dung thông báo" khi cập nhật chặn hoặc báo lỗi khi nhập quá 300 ký tự.',
    data: `${DATA}; chuỗi 301 ký tự`,
  },
};

module.exports = { DEPL_BUGS };
