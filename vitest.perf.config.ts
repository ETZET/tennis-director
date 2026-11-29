import { defineConfig } from 'vitest/config';

// 只跑计时测试（*.perf.test.ts），一个文件一个文件来，不并行：量的是代码本身，不是机器忙不忙
export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.perf.test.{ts,tsx}', 'apps/*/src/**/*.perf.test.{ts,tsx}'],
    environment: 'node',
    fileParallelism: false,
  },
});
