import React, { useEffect, useState } from 'react';
import { Check, Cookie, Copy, RefreshCw, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { AccountItem } from '../types';

interface Props {
  open: boolean;
  accounts: AccountItem[];
  initialAccountId: string | null;
  onClose: () => void;
  onAfterImport?: (account: AccountItem) => void;
  onNotify: (msg: string) => void;
}

// 智能解析全格式 Cookie：
// 1) JSON 数组（Cookie-Editor 等导出）
// 2) 浏览器 F12 的 Copy as cURL (bash / cmd / PowerShell)
// 3) Request Headers 中的 cookie: a=1; b=2 整行或纯键值对
function parseSmartCookies(rawText: string, account: AccountItem): any[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // 1. 优先尝试 JSON 数组
  if (trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed;
  }

  // 2. 兼容 Windows Copy as cURL (cmd) 的 ^ 转义与多行续行符
  const unescaped = trimmed
    .replace(/\^\r?\n/g, ' ')
    .replace(/\\\r?\n/g, ' ')
    .replace(/\^"/g, '"')
    .replace(/\^%/g, '%')
    .replace(/\^&/g, '&')
    .replace(/\^\^/g, '^');

  let headerLine = unescaped;
  const curlMatch =
    unescaped.match(/(?:-H|--header)\s+\$?['"]cookie:\s*([^'"]+)['"]/i) ||
    unescaped.match(/(?:-b|--cookie)\s+\$?['"]([^'"]+)['"]/i) ||
    unescaped.match(/["']cookie["']\s*=\s*["']([^"']+)["']/i);
  if (curlMatch) {
    headerLine = curlMatch[1];
  } else if (/^curl\s+/i.test(unescaped)) {
    // 是 cURL 命令但里面没有 cookie 字段，直接返回空避免误把 URL 当成 cookie
    return [];
  } else {
    headerLine = headerLine.replace(/^cookie:\s*/i, '').trim();
  }

  // 推导目标主域与共享根域（例如谷歌邮箱/Gemini -> .google.com）
  let host = 'mail.google.com';
  let rootDomain = '.google.com';
  try {
    const target = account.platform === '谷歌邮箱' ? 'https://mail.google.com/' : account.url;
    const u = new URL(target);
    host = u.hostname;
    const parts = host.split('.');
    rootDomain = parts.length >= 2 ? `.${parts.slice(-2).join('.')}` : host;
  } catch {}

  const list: any[] = [];
  const pairs = headerLine.split(/;\s*/);
  for (const pair of pairs) {
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (!name || /[\r\n\s]/.test(name) || name.length > 120) continue;
    const isHost = name.startsWith('__Host-');
    const isSecure = name.startsWith('__Secure-') || isHost || true;
    list.push({
      url: `https://${host}/`,
      name,
      value,
      ...(isHost ? {} : { domain: rootDomain }),
      path: '/',
      secure: isSecure,
      httpOnly: false
    });
  }
  return list;
}

export const CookieModal: React.FC<Props> = ({
  open,
  accounts,
  initialAccountId,
  onClose,
  onAfterImport,
  onNotify
}) => {
  const [accountId, setAccountId] = useState<string>(initialAccountId || accounts[0]?.id || '');
  const [cookiesText, setCookiesText] = useState('');
  const [cookieCount, setCookieCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [clipDetected, setClipDetected] = useState<{ raw: string; count: number; sourceLabel: string } | null>(null);

  useEffect(() => {
    if (initialAccountId) setAccountId(initialAccountId);
  }, [initialAccountId]);

  const activeAccount = accounts.find((a) => a.id === accountId) || accounts[0];

  const loadCookies = async () => {
    if (!activeAccount || !window.aihub) return;
    setLoading(true);
    try {
      const res = await window.aihub.getCookies({ partition: activeAccount.partition });
      const list = res.cookies || [];
      setCookieCount(list.length);
      setCookiesText(JSON.stringify(list, null, 2));
    } finally {
      setLoading(false);
    }
  };

  // 打开弹窗时自动检测剪贴板：只要用户刚在浏览器按 F12 复制了 cURL / Cookie，无需手动粘贴，点一下确认即可直接填入并导入！
  const scanClipboardForCookies = async () => {
    if (!activeAccount || !window.aihub?.readClipboardText) return;
    try {
      const res = await window.aihub.readClipboardText();
      const raw = (res?.text || '').trim();
      if (!raw || raw.length < 16) {
        setClipDetected(null);
        return;
      }
      const looksLikeCurl = /^curl\s+/i.test(raw) || /Invoke-WebRequest/i.test(raw);
      const looksLikeCookieHeader = /^cookie:\s*/i.test(raw) || (raw.includes('=') && raw.includes(';') && !raw.includes('\n'));
      const looksLikeJson = raw.startsWith('[') && raw.includes('"name"') && raw.includes('"value"');
      if (!looksLikeCurl && !looksLikeCookieHeader && !looksLikeJson) {
        setClipDetected(null);
        return;
      }
      const parsed = parseSmartCookies(raw, activeAccount);
      if (parsed.length >= 2) {
        setClipDetected({
          raw,
          count: parsed.length,
          sourceLabel: looksLikeCurl ? 'F12 复制的 cURL 登录态' : looksLikeJson ? 'JSON Cookie 列表' : 'F12 Cookie 请求头'
        });
      } else {
        setClipDetected(null);
      }
    } catch {
      setClipDetected(null);
    }
  };

  useEffect(() => {
    if (open && activeAccount) {
      loadCookies();
      scanClipboardForCookies();
    } else {
      setClipDetected(null);
    }
  }, [open, activeAccount?.id]);

  if (!open) return null;

  const importRawText = async (rawSource: string) => {
    if (!activeAccount || !window.aihub) return;
    try {
      const parsed = parseSmartCookies(rawSource, activeAccount);
      if (parsed.length === 0) {
        onNotify('未识别到有效 Cookie，请粘贴 JSON 数组或浏览器 F12 的 Copy as cURL / cookie 请求头');
        return;
      }
      const res = await window.aihub.setCookies({ partition: activeAccount.partition, cookies: parsed });
      onNotify(`已成功融入 ${res.success} 条 Cookie 到「${activeAccount.name}」，正在自动刷新生效！`);
      await loadCookies();
      onAfterImport?.(activeAccount);
      onClose();
    } catch {
      onNotify('格式解析失败，请直接粘贴 JSON 数组或浏览器 F12 复制的 cURL / cookie 行');
    }
  };

  const handleClear = async () => {
    if (!activeAccount || !window.aihub) return;
    await window.aihub.clearCookies({ partition: activeAccount.partition });
    onNotify(`已清空「${activeAccount.name}」的全部 Cookie 登录态`);
    loadCookies();
  };

  const handleClearAllStorage = async () => {
    if (!activeAccount || !window.aihub) return;
    await window.aihub.clearAccountStorage({ partition: activeAccount.partition });
    onNotify(`已彻底重置「${activeAccount.name}」的独立缓存与存储`);
    loadCookies();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ width: 740, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cookie size={16} color="var(--accent)" />
            <span>独立隔离环境 Cookie 管理器 · 智能识别一键融入</span>
          </div>
          <button className="mini-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* 剪贴板自动识别结果：用户 F12 复制完切回千机阁，无需手动粘贴，点一下确认直接填入并导入！ */}
          {clipDetected && (
            <div
              style={{
                padding: '10px 13px',
                borderRadius: 10,
                background: 'var(--success-soft)',
                border: '1.5px solid var(--success)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap'
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={15} />
                <span>
                  已自动抓取你刚复制的 <strong>{clipDetected.sourceLabel}</strong>（解析出 {clipDetected.count} 条登录凭证）
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setCookiesText(clipDetected.raw);
                    onNotify('已自动填入下方编辑框，确认无误点右下角导入即可');
                  }}
                >
                  先填入预览
                </button>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => importRawText(clipDetected.raw)}
                >
                  <Check size={13} /> 一键确认导入并切回内嵌
                </button>
              </div>
            </div>
          )}

          {/* 零插件一键融入指南 */}
          <div
            style={{
              padding: '9px 12px',
              borderRadius: 10,
              background: 'var(--accent-soft)',
              border: '1px solid var(--border-strong)',
              fontSize: 11.5,
              lineHeight: 1.65,
              color: 'var(--text-primary)'
            }}
          >
            <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5, marginBottom: 2 }}>
              <Sparkles size={13} color="var(--accent)" />
              把已登录的 AI（如 Gemini）3 秒融入千机阁原生内嵌窗（解锁全自动群聊）：
            </div>
            <div>
              ① 在已登录的浏览器按 <strong>F12</strong> → 点顶部 <strong>Network（网络）</strong> → 按 F5 刷新 → 点筛选栏 <strong>Doc</strong> → 右键第一条请求选 <strong>Copy → Copy as cURL (bash / cmd)</strong>；
              <br />
              ② 切回千机阁打开本弹窗：上方会自动弹出绿色识别条，<strong>只需点一下「一键确认导入并切回内嵌」</strong>，即自动填入并关闭 Chrome 融合窗切回原生内嵌对话框！
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select
              className="select"
              style={{ flex: 1 }}
              value={activeAccount?.id || ''}
              onChange={(e) => setAccountId(e.target.value)}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}（独立分区：{a.partition.replace('persist:', '')}）
                </option>
              ))}
            </select>
            <button className="btn btn-sm" onClick={scanClipboardForCookies} title="重新扫描剪贴板里的 F12 cURL / Cookie">
              <Sparkles size={12} color="var(--accent)" /> 识别剪贴板
            </button>
            <button className="btn btn-sm" onClick={loadCookies} disabled={loading}>
              <RefreshCw size={12} /> 读取 ({cookieCount})
            </button>
            <button
              className="btn btn-sm"
              onClick={() => {
                window.aihub?.copyText(cookiesText);
                onNotify('已复制当前账号全部 Cookie 到剪贴板');
              }}
            >
              <Copy size={12} /> 复制导出
            </button>
          </div>

          <textarea
            className="textarea"
            rows={11}
            style={{ fontFamily: 'Consolas, monospace', fontSize: 11.5 }}
            value={cookiesText}
            onChange={(e) => setCookiesText(e.target.value)}
            placeholder="可直接粘贴浏览器 F12 的 Copy as cURL (bash / cmd / PowerShell)、cookie 请求头或 JSON 数组..."
          />
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-danger btn-sm" onClick={handleClear}>
              <Trash2 size={12} /> 清空 Cookie
            </button>
            <button className="btn btn-danger btn-sm" onClick={handleClearAllStorage}>
              <Trash2 size={12} /> 重置整号缓存
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={onClose}>
              关闭
            </button>
            <button className="btn btn-primary" onClick={() => importRawText(cookiesText)}>
              <Upload size={13} /> 一键导入并融入本窗口
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
