#!/usr/bin/env node
/**
 * 跨平台一键下载官方 sing-box 代理内核脚本（含强制 SHA-256 哈希校验）
 * 用法：npm run setup:singbox
 */
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SING_BOX_VERSION, verifyKernelArchive } from './kernel-checksums.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BIN_DIR = path.join(ROOT, 'bin');
const VERSION = SING_BOX_VERSION;

function getTarget() {
  if (process.platform === 'win32') {
    return {
      archive: `sing-box-${VERSION}-windows-amd64.zip`,
      inner: `sing-box-${VERSION}-windows-amd64/sing-box.exe`,
      outFile: 'sing-box.exe',
      isZip: true
    };
  }
  if (process.platform === 'darwin') {
    const arch = process.arch === 'arm64' ? 'arm64' : 'amd64';
    return {
      archive: `sing-box-${VERSION}-darwin-${arch}.tar.gz`,
      inner: `sing-box-${VERSION}-darwin-${arch}/sing-box`,
      outFile: `sing-box-darwin-${arch}`,
      isZip: false
    };
  }
  const arch = process.arch === 'arm64' ? 'arm64' : 'amd64';
  return {
    archive: `sing-box-${VERSION}-linux-${arch}.tar.gz`,
    inner: `sing-box-${VERSION}-linux-${arch}/sing-box`,
    outFile: 'sing-box',
    isZip: false
  };
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'QianJi-Studio-Setup/2.2.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return downloadFile(res.headers.location, dest).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`下载失败，HTTP 状态码：${res.statusCode}`));
      }
      const ws = fs.createWriteStream(dest);
      res.pipe(ws);
      ws.on('finish', () => ws.close(resolve));
      ws.on('error', reject);
    });
    req.on('error', reject);
  });
}

async function main() {
  const target = getTarget();
  fs.mkdirSync(BIN_DIR, { recursive: true });
  const finalPath = path.join(BIN_DIR, target.outFile);

  if (fs.existsSync(finalPath)) {
    console.log(`[千机阁] 代理内核已存在：${finalPath}`);
    return;
  }

  const url = `https://github.com/SagerNet/sing-box/releases/download/v${VERSION}/${target.archive}`;
  const tmpArchive = path.join(BIN_DIR, target.archive);
  console.log(`[千机阁] 正在下载官方 sing-box v${VERSION} (${target.archive})...`);
  await downloadFile(url, tmpArchive);

  console.log('[千机阁] 正在校验官方 SHA-256 哈希...');
  try {
    const res = verifyKernelArchive(target.archive, tmpArchive);
    console.log(`[千机阁] 哈希校验通过：${res.actual}`);
  } catch (err) {
    fs.rmSync(tmpArchive, { force: true });
    throw err;
  }

  console.log('[千机阁] 正在解压代理内核...');
  if (target.isZip) {
    execSync(`tar -xf "${tmpArchive}" -C "${BIN_DIR}"`, { stdio: 'inherit' });
    const extracted = path.join(BIN_DIR, target.inner);
    fs.copyFileSync(extracted, finalPath);
    fs.rmSync(path.join(BIN_DIR, `sing-box-${VERSION}-windows-amd64`), { recursive: true, force: true });
  } else {
    execSync(`tar -xzf "${tmpArchive}" -C "${BIN_DIR}"`, { stdio: 'inherit' });
    const extracted = path.join(BIN_DIR, target.inner);
    fs.copyFileSync(extracted, finalPath);
    fs.chmodSync(finalPath, 0o755);
    fs.rmSync(path.dirname(extracted), { recursive: true, force: true });
  }

  fs.rmSync(tmpArchive, { force: true });
  console.log(`[千机阁] 安装完成！内核已就绪：${finalPath}`);
}

main().catch((err) => {
  console.error('[千机阁] 下载或校验 sing-box 内核失败：', err.message);
  process.exit(1);
});
