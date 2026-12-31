#!/usr/bin/env node
/**
 * 代理内核官方 SHA-256 哈希清单与校验工具（P0-4）
 * 任何下载完成后的内核归档必须通过校验，否则立即删除并中止流程。
 * CLI 用法：node scripts/kernel-checksums.mjs <archiveName> <filePath>
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const SING_BOX_VERSION = '1.14.11';
export const MIHOMO_VERSION = '1.19.36';

export const KERNEL_SHA256 = Object.freeze({
  'sing-box-1.14.11-windows-amd64.zip': '8cccfc8e6c8f1fe5c52095f62140b86c0b507a94b94010db4281b7dec7c27405',
  'sing-box-1.14.11-darwin-arm64.tar.gz': 'd0a70b99f597a6c8fdda1e74f3d378f534dea04c2ca43517f25717545b33f01a',
  'sing-box-1.14.11-darwin-amd64.tar.gz': 'b279108c39f7ad7c5c949e41abf451277df2ef6b09c5561739d2df63eb53607b',
  'mihomo-windows-amd64-compatible-v1.19.36.zip': 'db4f54de11ebc2e8dcfeb1fe5bee722a4cdcafe66c5f79fc652a55ad98911609',
  'mihomo-darwin-arm64-v1.19.36.gz': '49ef7ee8877093f645c1c3b233af7846411591fca2c02c95e9626ae558536acb',
  'mihomo-darwin-amd64-compatible-v1.19.36.gz': '36cd7990fe964a73fc17d0cfa7faf95e29e2d4cdfbd7c810bdb395f3e34c3f63'
});

export function computeFileSha256(filePath) {
  const hash = crypto.createHash('sha256');
  const buf = fs.readFileSync(filePath);
  hash.update(buf);
  return hash.digest('hex').toLowerCase();
}

export function verifyFileSha256(filePath, expectedHex) {
  const expected = String(expectedHex || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(expected)) {
    throw new Error(`无效的预期 SHA-256 哈希值：${expectedHex}`);
  }
  const actual = computeFileSha256(filePath);
  if (actual !== expected) {
    throw new Error(`SHA-256 校验失败！预期=${expected} 实际=${actual}`);
  }
  return { ok: true, actual, expected };
}

export function verifyKernelArchive(archiveName, filePath) {
  const expected = KERNEL_SHA256[archiveName];
  if (!expected) {
    throw new Error(`未登记的内核归档名：${archiveName}（拒绝跳过哈希校验）`);
  }
  return verifyFileSha256(filePath, expected);
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirectRun) {
  const [, , archiveName, filePath] = process.argv;
  if (!archiveName || !filePath) {
    console.error('用法：node scripts/kernel-checksums.mjs <archiveName> <filePath>');
    process.exit(1);
  }
  try {
    const res = verifyKernelArchive(archiveName, filePath);
    console.log(`[SHA256 校验通过] ${archiveName} = ${res.actual}`);
  } catch (err) {
    console.error(`[SHA256 校验拦截] ${archiveName}: ${err.message}`);
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {}
    process.exit(1);
  }
}
