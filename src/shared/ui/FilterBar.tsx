import type { ReactNode } from 'react';
import { Button, Card, Tag, Typography } from 'antd';
import styles from './FilterBar.module.css';

export interface ActiveFilterItem {
  key: string;
  label: ReactNode;
  color?: string;
  onRemove: () => void;
}

export interface FilterBarProps {
  primary?: ReactNode;
  controls?: ReactNode;
  activeFilters?: ActiveFilterItem[];
  onClearAll?: () => void;
  children?: ReactNode;
  className?: string;
}

export const FilterBar = ({
  primary,
  controls,
  activeFilters,
  onClearAll,
  children,
  className,
}: FilterBarProps) => (
  <Card
    className={[styles.card, className].filter(Boolean).join(' ')}
    classNames={{ body: styles.body }}
  >
    {children ?? (
      <div className={styles.row}>
        {primary && <div className={styles.primary}>{primary}</div>}
        {controls && <div className={styles.controls}>{controls}</div>}
      </div>
    )}
    {activeFilters && activeFilters.length > 0 && (
      <div className={styles.activeFilters}>
        <Typography.Text type="secondary">Filtros activos:</Typography.Text>
        {activeFilters.map((item) => (
          <Tag
            key={item.key}
            closable
            color={item.color}
            onClose={(e) => {
              e.preventDefault();
              item.onRemove();
            }}
          >
            {item.label}
          </Tag>
        ))}
        {onClearAll && (
          <Button type="link" size="small" onClick={onClearAll}>
            Limpiar filtros
          </Button>
        )}
      </div>
    )}
  </Card>
);
