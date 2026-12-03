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
