/**
 * MySQL 驱动打包入口（只给构建脚本用，不被服务端代码 import）。
 *
 * rollup 打包 mysql2 会触发其 commonjs 解析缺陷，因此单独用 esbuild 打成
 * `dist/cjs/mysql2.bundle.cjs`，由 MysqlHistoryStore 在运行时 require。
 */
import mysql from 'mysql2/promise';

export default mysql;
