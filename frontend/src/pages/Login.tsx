import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Card from '../components/Card';
import Button from '../components/Button';
import { useAuth } from '../hooks/useAuth';

type Role = 'nurse' | 'intern' | 'trainee';

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: 'nurse', label: '护士' },
  { value: 'intern', label: '进修生' },
  { value: 'trainee', label: '实习生' },
];

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.625rem 0.75rem',
  border: '1px solid #dadce0',
  borderRadius: '8px',
  fontSize: '0.875rem',
  outline: 'none',
  boxSizing: 'border-box',
  transition: 'border-color 0.2s ease',
};

const inputErrorStyle: React.CSSProperties = {
  ...inputStyle,
  borderColor: '#ea4335',
};

const errorTextStyle: React.CSSProperties = {
  color: '#ea4335',
  fontSize: '0.75rem',
  marginTop: '0.25rem',
};

const Login: React.FC = () => {
  const navigate = useNavigate();
  const { user, isLoggedIn, loading, login } = useAuth();

  const [username, setUsername] = useState('');
  const [role, setRole] = useState<Role>('nurse');
  const [errors, setErrors] = useState<{ username?: string }>({});
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!loading && isLoggedIn && user) {
      navigate('/dashboard', { replace: true });
    }
  }, [loading, isLoggedIn, user, navigate]);

  const validate = (name: string): string | undefined => {
    const trimmed = name.trim();
    if (!trimmed) return '请输入用户名或工号';
    if (trimmed.length < 2) return '用户名至少2个字符';
    if (trimmed.length > 20) return '用户名不超过20个字符';
    return undefined;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);

    const error = validate(username);
    setErrors(error ? { username: error } : {});

    if (!error) {
      login(username, role);
      navigate('/dashboard', { replace: true });
    }
  };

  const handleUsernameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setUsername(val);
    if (touched) {
      const err = validate(val);
      setErrors(err ? { username: err } : {});
    }
  };

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span>加载中...</span>
      </div>
    );
  }

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <Card style={{ width: '100%', maxWidth: 400, padding: '2rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <span style={{ fontSize: '2.5rem' }}>⚕</span>
          <h1 style={{ fontSize: '1.5rem', marginTop: '0.5rem' }}>急诊分诊闯关</h1>
          <p style={{ fontSize: '0.875rem' }}>季票训练器 — 登录开始闯关</p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label
              htmlFor="username"
              style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.875rem', fontWeight: 500 }}
            >
              用户名
            </label>
            <input
              id="username"
              type="text"
              placeholder="输入您的姓名或工号"
              value={username}
              onChange={handleUsernameChange}
              onBlur={() => {
                setTouched(true);
                const err = validate(username);
                setErrors(err ? { username: err } : {});
              }}
              style={errors.username ? inputErrorStyle : inputStyle}
              autoFocus
              autoComplete="off"
            />
            {errors.username && <div style={errorTextStyle}>{errors.username}</div>}
          </div>

          <div>
            <label
              htmlFor="role"
              style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.875rem', fontWeight: 500 }}
            >
              角色
            </label>
            <select
              id="role"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              style={{
                ...inputStyle,
                background: '#fff',
              }}
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <Button type="submit" size="lg" style={{ width: '100%', marginTop: '0.5rem' }}>
            开始闯关
          </Button>
        </form>

        <p style={{ fontSize: '0.75rem', textAlign: 'center', marginTop: '1rem', marginBottom: 0 }}>
          登录即表示同意训练数据将用于个人学习分析
        </p>
      </Card>
    </div>
  );
};

export default Login;
