import React, { useState } from 'react';
import { CheckCircle2, Clock, ListChecks, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { AccountItem, BatchTaskItem } from '../types';

interface Props {
  accounts: AccountItem[];
  tasks: BatchTaskItem[];
  onChangeTasks: (tasks: BatchTaskItem[]) => void;
  onExecuteTask: (task: BatchTaskItem) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const BatchTasksView: React.FC<Props> = ({
  accounts,
  tasks,
  onChangeTasks,
  onExecuteTask,
  onNotify
}) => {
  const aiAccounts = accounts.filter((a) => a.category === 'ai');
  const [title, setTitle] = useState('');
  const [accountId, setAccountId] = useState(aiAccounts[0]?.id || accounts[0]?.id || '');
  const [prompt, setPrompt] = useState('');
  const [delaySec, setDelaySec] = useState(3);
  const [running, setRunning] = useState(false);

  const addTask = () => {
    if (!prompt.trim() || !accountId) return;
    const next: BatchTaskItem = {
      id: `bt-${Date.now().toString(36)}`,
      title: title.trim() || `批次任务 #${tasks.length + 1}`,
      accountId,
      prompt: prompt.trim(),
      delaySec: Math.max(1, Number(delaySec) || 2),
      status: 'pending'
    };
    onChangeTasks([...tasks, next]);
    setTitle('');
    setPrompt('');
  };

  const runQueue = async () => {
    const pending = tasks.filter((t) => t.status === 'pending');
    if (pending.length === 0) {
      onNotify('当前没有待执行的批次任务，可点「全部重置」重新运行');
      return;
    }
    setRunning(true);
    let current = [...tasks];
    for (const item of pending) {
      current = current.map((t) => (t.id === item.id ? { ...t, status: 'running' } : t));
      onChangeTasks(current);
      await onExecuteTask(item);
      current = current.map((t) =>
        t.id === item.id
          ? {
              ...t,
              status: 'done',
              lastRunAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
            }
          : t
      );
      onChangeTasks(current);
      if (item.delaySec > 0) {
        await new Promise((r) => setTimeout(r, Math.min(10, item.delaySec) * 1000));
      }
    }
    setRunning(false);
    onNotify(`批次队列执行完成（共执行 ${pending.length} 项任务）`);
  };

  const doneCount = tasks.filter((t) => t.status === 'done').length;

  return (
    <div className="page-scroll">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ fontSize: 17, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 7 }}>
            <ListChecks size={18} color="var(--accent)" />
            千机阁 · 批次任务自动派发队列
          </h2>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            已完成 {doneCount}/{tasks.length} 项 · 按设定间隔自动唤醒对应隔离账号并顺序派发，避免高频触发风控
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn btn-sm"
            disabled={running}
            onClick={() => onChangeTasks(tasks.map((t) => ({ ...t, status: 'pending' })))}
          >
            <RotateCcw size={13} /> 全部重置待发
          </button>
          <button className="btn btn-primary btn-sm" onClick={runQueue} disabled={running || tasks.length === 0}>
            <Play size={13} /> {running ? '正在按序派发...' : '一键启动批次队列'}
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: 14, alignItems: 'start' }}>
        {/* 左侧新建批次任务 */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 800, fontSize: 13.5 }}>添加新批次任务</div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>任务名称</div>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：早间热点整理 / 小红书脚本生成"
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 8 }}>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>指派账号</div>
              <select className="select" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>间隔(秒)</div>
              <input
                className="input"
                type="number"
                min={1}
                max={60}
                value={delaySec}
                onChange={(e) => setDelaySec(Number(e.target.value))}
              />
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>执行提示词指令</div>
            <textarea
              className="textarea"
              rows={5}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="输入要自动发送给该账号的具体指令..."
            />
          </div>
          <button className="btn btn-primary" onClick={addTask} disabled={!prompt.trim()}>
            <Plus size={13} /> 加入批次队列
          </button>
        </div>

        {/* 右侧任务队列列表 */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontWeight: 800, fontSize: 13.5 }}>当前任务队列 ({tasks.length})</div>
          {tasks.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
              队列为空，请在左侧添加批次任务
            </div>
          ) : (
            tasks.map((task, idx) => {
              const acc = accounts.find((a) => a.id === task.accountId);
              return (
                <div
                  key={task.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--bg-panel-2)',
                    border: task.status === 'running' ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <span className="acc-index-badge">{idx + 1}</span>
                      <span style={{ fontWeight: 700, fontSize: 13 }}>{task.title}</span>
                      <span className="pill-tag">{acc?.name || '未绑定'}</span>
                      <span className="pill-tag">
                        <Clock size={10} /> 间隔 {task.delaySec}s
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {task.prompt}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    {task.status === 'done' ? (
                      <span className="latency-tag fast" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <CheckCircle2 size={11} /> 已完成 {task.lastRunAt || ''}
                      </span>
                    ) : task.status === 'running' ? (
                      <span className="latency-tag mid">执行中...</span>
                    ) : (
                      <button
                        className="btn btn-sm"
                        disabled={running}
                        onClick={async () => {
                          await onExecuteTask(task);
                          onChangeTasks(
                            tasks.map((t) =>
                              t.id === task.id
                                ? { ...t, status: 'done', lastRunAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) }
                                : t
                            )
                          );
                        }}
                      >
                        <Play size={11} /> 单步执行
                      </button>
                    )}
                    <button
                      className="mini-icon-btn"
                      disabled={running}
                      onClick={() => onChangeTasks(tasks.filter((t) => t.id !== task.id))}
                      title="删除任务"
                    >
                      <Trash2 size={13} color="var(--danger)" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
