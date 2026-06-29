import React from 'react';

interface Props {
  children: React.ReactNode;
  onError?: (error: Error) => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Editor crashed:', error, info.componentStack);
    this.props.onError?.(error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          height: '100%', padding: 40, textAlign: 'center',
        }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>💥</div>
          <h3 style={{ color: 'var(--title)', fontSize: 16, marginBottom: 8 }}>页面出错了</h3>
          <p style={{ color: 'var(--muted)', fontSize: 12, marginBottom: 6, maxWidth: 400 }}>
            {this.state.error?.message || '未知错误'}
          </p>
          <p style={{ color: 'var(--muted)', fontSize: 10, marginBottom: 20 }}>
            数据已保存，刷新页面即可恢复。如问题持续，请导出 JSON 备份。
          </p>
          <button
            className="btn btn-pri"
            onClick={() => {
              this.setState({ hasError: false, error: null });
              window.location.reload();
            }}
          >
            刷新页面
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
