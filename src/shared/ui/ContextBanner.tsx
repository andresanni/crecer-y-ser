import type { CSSProperties, ReactNode } from 'react';
import { Typography } from 'antd';
import styles from './ContextBanner.module.css';

export interface ContextBannerProps {
  icon: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  extra?: ReactNode;
  accentColor?: string;
  className?: string;
}

export const ContextBanner = ({
  icon,
  title,
  subtitle,
  extra,
  accentColor,
  className,
}: ContextBannerProps) => {
  const customStyle = accentColor
    ? ({ '--cys-banner-accent': accentColor } as CSSProperties)
    : undefined;

  return (
    <div
      className={[styles.banner, className].filter(Boolean).join(' ')}
      style={customStyle}
    >
      <div className={styles.identity}>
        <span className={styles.iconBox} aria-hidden="true">
          {icon}
        </span>
        <div className={styles.textGroup}>
          <Typography.Title level={2} className={styles.title}>
            {title}
          </Typography.Title>
          {subtitle && (
            <Typography.Text type="secondary" className={styles.subtitle}>
              {subtitle}
            </Typography.Text>
          )}
        </div>
      </div>
      {extra && <div className={styles.extra}>{extra}</div>}
    </div>
  );
};
