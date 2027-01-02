import './lib/oldName';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { hasGraphicsCard, STILL_NAME } from './lib/graphics';

// Stops the small animations while a game is in front.
const noteFocus = () => document.documentElement.classList.toggle('away', !document.hasFocus());
window.addEventListener('focus', noteFocus);
window.addEventListener('blur', noteFocus);
noteFocus();
if (!hasGraphicsCard()) document.documentElement.classList.add(STILL_NAME);

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; error: Error | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      error: error instanceof Error ? error : new Error(String(error))
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      const error = this.state.error;
      return (
        <div style={{ padding: '24px', background: '#ffffff', color: '#111111', fontFamily: 'monospace', height: '100vh', overflow: 'auto', boxSizing: 'border-box' }}>
          <h2 style={{ fontSize: '20px', fontWeight: 'bold', marginBottom: '12px', color: '#b00020' }}>Bragbolt Renderer Error</h2>
          <p style={{ fontSize: '14px', marginBottom: '12px' }}>The app encountered an unexpected error. Please restart Bragbolt.</p>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontSize: '13px', lineHeight: '1.4', color: '#111111', background: '#f2f2f2', padding: '12px', border: '1px solid #b00020' }}>
            {error?.message || 'Unknown renderer error'}
            {'\n\n'}
            {error?.stack || 'No stack trace available'}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
