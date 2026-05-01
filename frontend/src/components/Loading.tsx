import React from 'react';

interface LoadingProps {
  text?: string;
  fullPage?: boolean;
}

const Loading: React.FC<LoadingProps> = ({ text = '加载中...', fullPage = false }) => {
  const containerStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: fullPage ? '4rem 1rem' : '2rem 1rem',
    gap: '1rem',
    ...(fullPage ? { flex: 1 } : {}),
  };

  const spinnerStyle: React.CSSProperties = {
    width: 36,
    height: 36,
    border: '3px solid #e8eaed',
    borderTopColor: '#1a73e8',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  };

  return (
    <div style={containerStyle}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={spinnerStyle} />
      <span style={{ color: '#5f6368', fontSize: '0.875rem' }}>{text}</span>
    </div>
  );
};

export default Loading;
