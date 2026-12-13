const { defineConfig, devices } = require('@playwright/test');

const platformRun = process.env.HRW_PLATFORM_RUN;

module.exports = defineConfig({
  testDir: './tests',
  // Chỉ hoạt động khi lượt có chạy spec Thông báo (ANN_RUN + nhật ký .aitest-logs): in kế hoạch dọn AITEST.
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
