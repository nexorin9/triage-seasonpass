import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

const variantClass: Record<string, string> = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  danger: 'btn-danger',
  ghost: 'btn-ghost',
};

const sizeMap: Record<string, string> = {
  sm: 'btn-sm',
  md: 'btn-md',
  lg: 'btn-lg',
};

const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  style,
  disabled,
  children,
  className,
  ...rest
}) => {
  const classNames = [
    'btn-base',
    variantClass[variant],
    sizeMap[size],
    className,
  ].filter(Boolean).join(' ');

  return (
    <button
      className={classNames}
      style={style}
      disabled={disabled || loading}
      {...rest}
    >
      {loading && <span style={{ width: 16, height: 16 }}>◌</span>}
      {children}
    </button>
  );
};

export default Button;
