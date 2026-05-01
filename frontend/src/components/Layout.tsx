import React from 'react';
import { Outlet } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';
import NetworkStatus from './NetworkStatus';

const Layout: React.FC = () => {
  return (
    <>
      <NetworkStatus />
      <Header />
      <main className="layout-main">
        <Outlet />
      </main>
      <Footer />
    </>
  );
};

export default Layout;
