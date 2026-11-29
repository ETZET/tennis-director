import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.{ts,tsx}', 'apps/*/src/**/*.test.{ts,tsx}'],
    // 计时测试单独跑（vitest.perf.config.ts），免得和别的测试文件抢 CPU
    exclude: [...configDefaults.exclude, '**/*.perf.test.{ts,tsx}'],
    environment: 'node',
  },
});
