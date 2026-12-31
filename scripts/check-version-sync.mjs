#!/usr/bin/env node
/**
 * 版本号单一来源一致性检查脚本（P1-12）
 * 检查 package.json、version.json、README.md、docs/使用说明书.md 与 MCP/手册组件版本引用是否一致。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function readText(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

const pkg = JSON.parse(readText('package.json'));
const ver = String(pkg.version || '').trim();
const errors = [];

if (!/^\d+\.\d+\.\d+$/.test(ver)) {
  errors.push(`package.json version 格式无效: "${ver}"`);
}

const versionJson = JSON.parse(readText('version.json'));
if (versionJson.version !== ver) {
  errors.push(`version.json version (${versionJson.version}) != package.json (${ver})`);
}
for (const [k, u] of Object.entries(versionJson.downloads || {})) {
  if (!String(u).includes(`v${ver}`) && !String(u).includes(ver)) {
    errors.push(`version.json downloads.${k} 未包含版本 ${ver}: ${u}`);
  }
}

const readme = readText('README.md');
if (!readme.includes(`v${ver}`)) {
  errors.push(`README.md 未包含当前版本 v${ver}`);
}

const manual = readText('docs/使用说明书.md');
if (!manual.includes(`v${ver}`)) {
  errors.push(`docs/使用说明书.md 未包含当前版本 v${ver}`);
}

const mcpCode = readText('electron/mcp-server.cjs');
if (/version:\s*['"]1\.0\.0['"]/.test(mcpCode)) {
  errors.push('electron/mcp-server.cjs 仍存在写死版本号 1.0.0');
}

const notebookCode = readText('src/components/NotebookManual.tsx');
if (notebookCode.includes('v2.0 · 官方使用说明书')) {
  errors.push('src/components/NotebookManual.tsx 仍存在写死版本号 v2.0');
}

if (errors.length > 0) {
  console.error('[VERSION_SYNC_FAILED]');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}

console.log(`[VERSION_SYNC_OK] 所有位置版本号已对齐为 v${ver}`);
