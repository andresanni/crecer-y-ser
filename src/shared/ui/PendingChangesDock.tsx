import type { ReactNode } from 'react';
import { ExclamationCircleOutlined } from '@ant-design/icons';
import { Typography } from 'antd';
import styles from './PendingChangesDock.module.css';

export interface PendingChangesDockProps {
  statusText: ReactNode;
  actions: ReactNode;
  icon?: ReactNode;
  position?: 'sticky' | 'fixed';
  className?: string;
}

export const PendingChangesDock = ({
  statusText,
  actions,
  icon,
  position = 'sticky',
  className,
}: PendingChangesDockProps) => (
  <div
    data-cys-floating-dock="true"
    className={[
      styles.dock,
      position === 'fixed' ? styles.fixed : styles.sticky,
      className,
    ]
      .filter(Boolean)
      .join(' ')}
  >
    <div className={styles.status}>
      <span className={styles.statusIcon} aria-hidden="true">
        {icon ?? <ExclamationCircleOutlined />}
      </span>
      <Typography.Text strong className={styles.statusText}>
        {statusText}
      </Typography.Text>
    </div>
    <div className={styles.actions}>{actions}</div>
  </div>
);
