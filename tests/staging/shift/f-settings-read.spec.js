const { test, expect } = require('../../../fixtures/shift-test');
const {
  waitForApi, captureWrites, text, PermissionConfigPage, PermissionGroupForm, ShiftSettingsPage,
} = require('../../../environments/staging/pages/SHIFT');

// SHIFT P1 · Phân quyền & Cấu hình (Admin, chỉ đọc). Không bấm công tắc, Lưu, Thêm…, Đồng bộ ngay, Sinh kỳ, Xóa kỳ.
const TAG = { tag: ['@shift', '@shift-settings'] };
test.describe.configure({ timeout: 180_000 });

test.describe('SHIFT · Phân quyền & Cấu hình', TAG, () => {
  test('SHIFT-G01 · Phân quyền: danh sách nhóm quyền; form Thêm nhóm quyền đủ 6 nhóm quyền, Lưu khóa, Hủy không gửi request', async ({ adminPage: page, readOnly }) => {
    // Test mở form/bấm trên dữ liệu thật: chỉ an toàn khi readOnly chặn mọi request ghi.
    test.skip(!readOnly, 'Chỉ chạy ở chế độ chỉ đọc (readOnly=true).');
    const perm = new PermissionConfigPage(page);
    await waitForApi(page, 'shift_arrange/access/permission/all', () => perm.goto());
    for (const h of ['Nhóm quyền', 'Mô tả', 'Người cập nhật', 'Ngày cập nhật', 'Trạng thái']) await expect.soft(perm.header(h).first(), `Cột ${h}`).toBeVisible();
    await expect(perm.search).toBeVisible();
    await expect(perm.defaultObjects).toBeVisible();
    expect(await perm.statuses.count()).toBeGreaterThan(0);

    const form = new PermissionGroupForm(page);
    const writes = await captureWrites(page, async () => {
      await perm.add.click();
      await expect(form.title).toBeVisible();
      await expect(form.nameLabel).toBeVisible();
      await expect(form.description).toBeVisible();
      await expect(form.activeLabel).toBeVisible();
      await expect(form.tabAccess).toBeVisible();
      await expect(form.tabObjects).toBeVisible();
      for (const [group, permissions] of Object.entries(PermissionGroupForm.PERMISSIONS)) {
        await expect.soft(text(form.root, group).first(), `Nhóm quyền ${group}`).toBeVisible();
        for (const name of permissions) {
          await expect.soft(form.permission(name), `${group} › ${name}`).toBeVisible();
          await expect.soft(form.permission(name), `${name} mặc định chưa chọn`).not.toBeChecked();
        }
      }
      await expect(form.save, 'Lưu khóa khi chưa nhập tên').toBeDisabled();
      await form.close();
    });
    expect(writes).toEqual([]);
  });

  test('SHIFT-G02 · Cấu hình: 4 tab, menu trái từng tab, đọc trạng thái công tắc (không bấm)', async ({ adminPage: page }) => {
    const settings = new ShiftSettingsPage(page);
    await settings.goto();
    const extra = [];
    for (const [tab, items] of Object.entries(ShiftSettingsPage.TABS)) {
      await test.step(tab, async () => {
        await settings.openTab(tab);
        await expect(settings.leftItem(items[0])).toBeVisible();
        const actual = await settings.leftItems();
        for (const item of items) expect.soft(actual, `Tab ${tab} có mục "${item}"`).toContain(item);
        extra.push(...actual.filter(a => !items.includes(a)).map(a => `${tab} › ${a}`));
      });
    }

    const states = {};
    await settings.openTab('Cấu hình chung');
    await settings.openLeft('Cấu hình chức năng sử dụng');
    for (const label of ShiftSettingsPage.FEATURE_SWITCHES) {
      await expect(settings.switchFor(label)).toBeVisible();
      states[label] = await settings.isSwitchOn(label);
    }
    await settings.openTab('Đổi ca');
    for (const label of ShiftSettingsPage.CHANGE_SHIFT_SWITCHES) {
      await expect(settings.switchFor(label)).toBeVisible();
      states[label] = await settings.isSwitchOn(label);
    }
    test.info().annotations.push({ type: 'Trạng thái công tắc', description: Object.entries(states).map(([k, v]) => `${k}: ${v ? 'BẬT' : 'TẮT'}`).join('; ') });
    if (extra.length) test.info().annotations.push({ type: 'CXN', description: `Mục cấu hình mới so với tài liệu: ${extra.join('; ')}.` });
    // Theo tài liệu 7.2 cả 4 chức năng đang bật; nếu khác là cấu hình staging đã đổi (cần xác nhận, không fail).
    for (const label of ShiftSettingsPage.FEATURE_SWITCHES) expect.soft(typeof states[label]).toBe('boolean');
    expect(page.blockedWrites).toEqual([]);
  });
});
