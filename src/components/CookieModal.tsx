import React, { useEffect, useState } from 'react';
import { Cookie, Copy, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { AccountItem } from '../types';

interface Props {
  open: boolean;
  accounts: AccountItem[];
  initialAccountId: string | null;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const CookieModal: React.FC<Props> = ({
  open,
  accounts,
  initialAccountId,
  onClose,
  onNotify
}) => {
  const [accountId, setAccountId] = useState<string>(initialAccountId || accounts[0]?.id || '');
  const [cookiesJson, setCookiesJson] = useState('');
  const [cookieCount, setCookieCount] = useState(0);
  const [loading, setLoading] = useState(false);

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
      setCookiesJson(JSON.stringify(list, null, 2));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && activeAccount) {
      loadCookies();
    }
  }, [open, activeAccount?.id]);

  if (!open) return null;

  const handleImport = async () => {
    if (!activeAccount || !window.aihub) return;
    try {
      const parsed = JSON.parse(cookiesJson);
      if (!Array.isArray(parsed)) {
        onNotify('Cookie 格式应为 JSON 数组');
        return;
      }
      const res = await window.aihub.setCookies({ partition: activeAccount.partition, cookies: parsed });
      onNotify(`已导入 ${res.success} 条 Cookie（跳过 ${res.failed} 条），刷新窗口即可生效`);
      loadCookies();
    } catch {
      onNotify('JSON 格式不正确，请检查后再导入');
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
      <div className="modal-box" style={{ width: 720, maxWidth: '92vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cookie size={16} color="var(--accent)" />
            <span>独立隔离环境 Cookie 管理器</span>
          </div>
          <button className="mini-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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
            <button className="btn btn-sm" onClick={loadCookies} disabled={loading}>
              <RefreshCw size={12} /> 读取 ({cookieCount})
            </button>
            <button
              className="btn btn-sm"
              onClick={() => {
                window.aihub?.copyText(cookiesJson);
                onNotify('已复制当前账号全部 Cookie 到剪贴板');
              }}
            >
              <Copy size={12} /> 复制导出
            </button>
          </div>

          <textarea
            className="textarea"
            rows={14}
            style={{ fontFamily: 'monospace', fontSize: 11.5 }}
            value={cookiesJson}
            onChange={(e) => setCookiesJson(e.target.value)}
            placeholder="点击读取查看该账号的真实 Cookie，或直接粘贴 JSON 数组点击「导入覆盖」..."
          />
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-danger btn-sm" onClick={handleClear}>
              <Trash2 size={12} /> 清空 Cookie
            </button>
            <button className="btn btn-danger btn-sm" onClick={handleClearAllStorage}>
              彻底重置环境缓存
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={onClose}>
              关闭
            </button>
            <button className="btn btn-primary" onClick={handleImport}>
              <Upload size={13} /> 导入 Cookie 到此账号
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
