import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || '界面渲染出现异常' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            width: '100vw',
            height: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            background: 'var(--bg-app)',
            color: 'var(--text-primary)',
            padding: 24
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 800 }}>界面遇到一点小异常</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', maxWidth: 460, textAlign: 'center' }}>
            {this.state.message}
          </div>
          <button
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            立即恢复界面
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
