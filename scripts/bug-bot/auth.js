const {openSession, sessionStatus, logout} = require('./session');

const origins = {staging:'https://tasks.zuizui.io', production:'https://tasks.haraworks.vn'};
const messages = {
  valid:'Phiên Task hợp lệ, đã đối chiếu tài khoản và tổ chức.',
  missing:'Chưa lưu phiên Task.',
  expired:'Task yêu cầu đăng nhập lại.',
  cleared:'Đã xoá phiên Task cục bộ.',
};

async function main(args, options = {}) {
  const [operation, flag, env] = args;
  if (args.length !== 3 || flag !== '--env' || !Object.hasOwn(origins, env) ||
      !['login','status','logout'].includes(operation)) {
    throw Error('Cách dùng: npm run auth:<login|status|logout> -- --env <staging|production>');
  }
  const target = {url:origins[env] + '/task/me'};
  if (operation === 'status') return sessionStatus(target, options);
  if (operation === 'logout') {
    await logout(target, options);
    return 'cleared';
  }
  const session = await openSession(target, options);
  await session.close();
  return 'valid';
}

if (require.main === module) main(process.argv.slice(2)).then(result => {
  console.log(result + ' — ' + messages[result]);
  if (result === 'missing' || result === 'expired') process.exitCode = 2;
}).catch(error => {
  const message = /^(Cách dùng:|Thiếu (HARAWORKS|ZUIZUI)_BOT(QC)?_USER_ID|HARAWORKS_BOTQC_ROLE|Sai tài khoản hoặc tổ chức BOT|Production (chỉ cho phép|cần đúng|sai tổ chức)|Không đọc được phiên BOT an toàn)/.test(error.message)
    ? error.message : 'Không xác minh được phiên. Kiểm tra cấu hình BOT, quyền file và kết nối Task.';
  console.error(message);
  process.exitCode = 1;
});

module.exports = {main};
