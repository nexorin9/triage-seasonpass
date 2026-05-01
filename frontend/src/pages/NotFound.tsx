import React from 'react';
import { useNavigate } from 'react-router-dom';
import Card from '../components/Card';
import Button from '../components/Button';

const NotFound: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Card style={{ textAlign: 'center', padding: '3rem', maxWidth: 400 }}>
        <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🔍</div>
        <h1 style={{ fontSize: '1.25rem' }}>页面未找到</h1>
        <p style={{ fontSize: '0.875rem' }}>
          您访问的页面不存在，请检查链接是否正确。
        </p>
        <Button onClick={() => navigate('/dashboard')} style={{ marginTop: '1rem' }}>
          返回仪表盘
        </Button>
      </Card>
    </div>
  );
};

export default NotFound;
