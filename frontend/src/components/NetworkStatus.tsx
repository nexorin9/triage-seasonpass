import React, { useState, useEffect } from 'react';

const bannerStyle: React.CSSProperties = {
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  zIndex: 9999,
  padding: '0.5rem 1rem',
  background: '#fce8e6',
  color: '#c5221f',
  fontSize: '0.8125rem',
  fontWeight: 500,
  textAlign: 'center',
  borderBottom: '1px solid #f5c6c2',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.5rem',
};

const NetworkStatus: React.FC = () => {
  const [offline, setOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const handleOffline = () => setOffline(true);
    const handleOnline = () => setOffline(false);

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div style={bannerStyle} role="alert">
      <span style={{ fontSize: '1rem' }}>⚠</span>
      <span>网络连接已断开 — 部分功能可能不可用</span>
      <button
        onClick={() => window.location.reload()}
        style={{
          marginLeft: '0.5rem',
          padding: '0.25rem 0.75rem',
          background: '#c5221f',
          color: '#fff',
          border: 'none',
          borderRadius: 4,
          cursor: 'pointer',
          fontSize: '0.75rem',
          fontWeight: 600,
        }}
      >
        重新连接
      </button>
    </div>
  );
};

export default NetworkStatus;
