import React from 'react';
import logoImg from '../assets/qianji-logo.png';

/**
 * 千机阁 · 官方高定「玄墨星阁」品牌 Logo
 */
export const QianJiLogo: React.FC<{ size?: number }> = ({ size = 24 }) => {
  return (
    <img
      src={logoImg}
      alt="千机阁 Logo"
      width={size}
      height={size}
      draggable={false}
      style={{
        width: size,
        height: size,
        display: 'block',
        flexShrink: 0,
        borderRadius: Math.max(5, Math.round(size * 0.22)),
        objectFit: 'cover',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.18)'
      }}
    />
  );
};
