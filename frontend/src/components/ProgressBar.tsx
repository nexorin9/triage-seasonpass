import React from 'react';

interface ProgressBarProps {
  current: number;
  max: number;
  label?: string;
  showPercent?: boolean;
  color?: string;
  height?: number;
}

const ProgressBar: React.FC<ProgressBarProps> = ({
  current,
  max,
  label,
  showPercent = true,
  color = '#1a73e8',
  height = 8,
}) => {
  const percent = max > 0 ? Math.min(Math.round((current / max) * 100), 100) : 0;

  const containerStyle: React.CSSProperties = {
    width: '100%',
  };

  const barBgStyle: React.CSSProperties = {
    width: '100%',
    height,
    background: '#e8eaed',
    borderRadius: height / 2,
    overflow: 'hidden',
  };

  const barFillStyle: React.CSSProperties = {
    width: `${percent}%`,
    height: '100%',
    background: color,
    borderRadius: height / 2,
    transition: 'width 0.4s ease',
  };

  return (
    <div style={containerStyle}>
      {(label || showPercent) && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginBottom: 4,
            fontSize: '0.75rem',
            color: '#5f6368',
          }}
        >
          {label && <span>{label}</span>}
          {showPercent && <span>{percent}%</span>}
        </div>
      )}
      <div style={barBgStyle}>
        <div style={barFillStyle} />
      </div>
    </div>
  );
};

export default ProgressBar;
