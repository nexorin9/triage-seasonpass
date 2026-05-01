import React from 'react';
import { Link, useLocation } from 'react-router-dom';

const headerStyle: React.CSSProperties = {
  background: '#fff',
  borderBottom: '1px solid #e8eaed',
  padding: '0 1.5rem',
  height: 56,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  position: 'sticky',
  top: 0,
  zIndex: 100,
};

const logoStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  fontWeight: 700,
  fontSize: '1.1rem',
  color: '#1a73e8',
  textDecoration: 'none',
};

const navStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.25rem',
};

const navLinkBase: React.CSSProperties = {
  padding: '0.375rem 0.75rem',
  borderRadius: '6px',
  fontSize: '0.875rem',
  fontWeight: 500,
  textDecoration: 'none',
  transition: 'background 0.15s',
};

const navLinkActive: React.CSSProperties = {
  ...navLinkBase,
  background: '#e8f0fe',
  color: '#1a73e8',
};

const navLinkInactive: React.CSSProperties = {
  ...navLinkBase,
  color: '#5f6368',
};

const navItems = [
  { path: '/dashboard', label: '仪表盘' },
  { path: '/season', label: '季票' },
  { path: '/report', label: '报告' },
];

const Header: React.FC = () => {
  const location = useLocation();
  const currentPath = location.pathname;

  return (
    <header style={headerStyle}>
      <Link to="/dashboard" style={logoStyle}>
        <span style={{ fontSize: '1.25rem' }}>⚕</span>
        分诊闯关
      </Link>
      <nav style={navStyle}>
        {navItems.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            style={currentPath.startsWith(item.path) ? navLinkActive : navLinkInactive}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
};

export default Header;
