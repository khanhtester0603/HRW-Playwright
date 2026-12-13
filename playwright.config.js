const { defineConfig, devices } = require('@playwright/test');

const platformRun = process.env.HRW_PLATFORM_RUN;

module.exports = defineConfig({
  testDir: './tests',
  // Chạy sau mọi lệnh/project, nhưng chỉ làm việc khi worker của CHÍNH runner này đã chạy ca Thông báo (marker
  // .aitest-logs/announcement-runner-<PID>.json) hoặc khi đặt tường minh ANN_CLEANUP_RUN = ANN_RUN; các bộ khác
  // (shift, lnd, --list) không kích hoạt. Mặc định chỉ in kế hoạch dọn AITEST, ANN_CLEANUP_APPLY=1 mới xoá.
  globalTeardown: './fixtures/announcement-teardown.js',
  ...(platformRun && { outputDir: process.env.HRW_TEST_OUTPUT }),
  reporter: platformRun
    ? [
        ['./platform/reporter.js'],
        ['json'],
      ]
    : [
        ['line'],
        ['html', { open: 'never' }],
        ['json', { outputFile: 'test-results/results.json' }],
      ],
  use: {
    ...devices['Desktop Chrome'],
    ...(process.env.HRW_BROWSER_CHANNEL === 'chrome' && { channel: 'chrome' }),
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  // Mỗi môi trường là một project riêng: test production chỉ chạy khi được chọn rõ ràng
  // (--project=production, tag riêng, hoặc qua Platform), không lọt vào `npm test`.
  projects: [
    {
      name: 'staging',
      testDir: './tests/staging',
    },
    {
      name: 'production',
      testDir: './tests/production',
      // Trace ghi lại cả giá trị điền vào form đăng nhập (mật khẩu), nên tắt trên production.
      // Ảnh chụp khi fail vẫn giữ: ô mật khẩu luôn được che trên màn hình.
      use: { trace: 'off', video: 'off' },
    },
  ],
});
