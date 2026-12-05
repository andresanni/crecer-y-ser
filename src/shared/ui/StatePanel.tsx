import type { ReactNode } from 'react';
import { Card, Empty, Spin } from 'antd';
import styles from './StatePanel.module.css';

export interface StatePanelProps {
  variant: 'loading' | 'empty';
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export const StatePanel = ({
  variant,
  description,
  children,
  className,
}: StatePanelProps) => (
  <Card
    className={[styles.card, className].filter(Boolean).join(' ')}
    classNames={{ body: variant === 'loading' ? styles.loadingBody : styles.emptyBody }}
  >
    {variant === 'loading' ? (
      <Spin size="large" description={description} />
    ) : (
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={description}>
        {children}
      </Empty>
    )}
  </Card>
);
