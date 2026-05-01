import React from 'react';

const footerStyle: React.CSSProperties = {
  borderTop: '1px solid #e8eaed',
  padding: '1rem 1.5rem',
  textAlign: 'center',
  color: '#9aa0a6',
  fontSize: '0.75rem',
  background: '#fff',
};

const Footer: React.FC = () => {
  return (
    <footer style={footerStyle}>
      急诊分诊闯关季票训练器 — 仅供培训用途，不构成临床决策依据
    </footer>
  );
};

export default Footer;
