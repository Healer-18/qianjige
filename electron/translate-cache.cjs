const fs = require('fs');
const path = require('path');

/**
 * 翻译持久化缓存治理模块（P1-10 + P2-16）
 * - 支持明确条数上限（默认 50,000 条）与字节体积上限（默认 12 MB）
 * - 使用 Map 插入顺序实现 LRU（命中时刷新至末尾，超限时优先淘汰最久未用）
 * - 原子落盘（写入 .tmp 后重命名），避免异常退出损坏缓存文件
 */
class TranslateCache {
  constructor(filePath, options = {}) {
    this.filePath = filePath;
    this.maxEntries = Math.max(1, Number(options.maxEntries) || 50000);
    this.maxBytes = Math.max(64, Number(options.maxBytes) || 12 * 1024 * 1024);
    this.map = new Map();
    this.totalBytes = 0;
    this.dirty = false;
    this.saveTimer = null;
    this.load();
  }

  estimateEntryBytes(key, value) {
    return Buffer.byteLength(String(key), 'utf8') + Buffer.byteLength(String(value), 'utf8') + 8;
  }

  load() {
    if (!this.filePath || !fs.existsSync(this.filePath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      if (!parsed || typeof parsed !== 'object') return;
      const entries = Object.entries(parsed);
      const startIdx = Math.max(0, entries.length - this.maxEntries);
      for (let i = startIdx; i < entries.length; i++) {
        const [k, v] = entries[i];
        if (typeof v === 'string' && v.trim()) {
          this.set(k, v, { skipSchedule: true });
        }
      }
      this.dirty = false;
    } catch {}
  }

  get(key) {
    if (!this.map.has(key)) return undefined;
    const val = this.map.get(key);
    // LRU：命中后移到末尾
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  has(key) {
    return this.map.has(key);
  }

  set(key, value, options = {}) {
    if (!key || typeof value !== 'string' || !value.trim()) return;
    if (this.map.has(key)) {
      const prevVal = this.map.get(key);
      this.totalBytes -= this.estimateEntryBytes(key, prevVal);
      this.map.delete(key);
    }
    const entryBytes = this.estimateEntryBytes(key, value);
    if (entryBytes > this.maxBytes) return;

    this.map.set(key, value);
    this.totalBytes += entryBytes;
    this.evictIfNeeded();

    if (!options.skipSchedule) {
      this.scheduleSave();
    }
  }

  evictIfNeeded() {
    while (this.map.size > this.maxEntries || this.totalBytes > this.maxBytes) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey === undefined) break;
      const oldestVal = this.map.get(oldestKey);
      this.map.delete(oldestKey);
      this.totalBytes = Math.max(0, this.totalBytes - this.estimateEntryBytes(oldestKey, oldestVal));
    }
  }

  scheduleSave() {
    this.dirty = true;
    if (this.saveTimer || !this.filePath) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flush();
    }, 3500);
  }

  flush() {
    if (!this.dirty || !this.filePath) return;
    this.dirty = false;
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const obj = {};
      for (const [k, v] of this.map.entries()) {
        obj[k] = v;
      }
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(obj), 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch {}
  }

  clear() {
    this.map.clear();
    this.totalBytes = 0;
    this.dirty = true;
    this.flush();
  }

  getStats() {
    return {
      entries: this.map.size,
      bytes: this.totalBytes,
      maxEntries: this.maxEntries,
      maxBytes: this.maxBytes
    };
  }
}

module.exports = { TranslateCache };
