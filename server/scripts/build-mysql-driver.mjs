/**
 * 把 mysql2 单独打成 `dist/cjs/mysql2.bundle.cjs`。
 *
 * 不能直接交给 rollup：mysql2 的 commonjs 结构会触发 rollup 的解析缺陷；
 * 而发布包只上传 dist/cjs，所以驱动必须随包分发，不能依赖运行机的 node_modules。
 */
import { build } from 'esbuild';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const entry = join(ROOT, 'src', 'history', 'mysql_driver.ts');
const outfile = join(ROOT, 'dist', 'cjs', 'mysql2.bundle.cjs');

try {
  await build({
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    outfile,
    minify: true,
    sourcemap: false,
    logLevel: 'warning',
  });
  console.log(`[mysql] 驱动已打包: ${outfile}`);
} catch (error) {
  console.error('[mysql] 驱动打包失败，MySQL 存储将不可用:', error);
  process.exit(1);
}
