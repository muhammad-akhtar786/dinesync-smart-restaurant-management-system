import React from 'react';

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  variant?: 'default' | 'dark' | 'vip';
  onClick?: () => void;
  hover?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  variant = 'default',
  onClick,
  hover = true,
}) => {
  const baseClasses = `rounded-2xl border transition-shadow duration-150 ${
    onClick ? 'cursor-pointer' : ''
  }`;

  const variants = {
    default: `bg-white border-orange-200/75 shadow-[0_4px_16px_-4px_rgba(124,45,18,0.06)] ${
      hover ? 'hover:shadow-[0_12px_28px_-6px_rgba(194,65,12,0.12)]' : ''
    }`,
    dark: `bg-[#23140D] text-white border-[#3D2418] shadow-[0_10px_28px_-6px_rgba(67,20,7,0.32)] ${
      hover ? 'hover:shadow-[0_16px_34px_-6px_rgba(67,20,7,0.4)]' : ''
    }`,
    vip: `bg-white border-amber-300 shadow-[0_4px_16px_-4px_rgba(217,119,6,0.1)] ring-2 ring-amber-100 ${
      hover ? 'hover:shadow-[0_12px_28px_-6px_rgba(217,119,6,0.18)]' : ''
    }`,
  };

  return (
    <div className={`${baseClasses} ${variants[variant]} ${className}`} onClick={onClick}>
      {children}
    </div>
  );
};
