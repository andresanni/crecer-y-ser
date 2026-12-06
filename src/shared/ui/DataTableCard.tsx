import type { ReactNode } from 'react';
import { Card, Table } from 'antd';
import type { TableProps } from 'antd';
import styles from './DataTableCard.module.css';

export interface DataTableCardProps<RecordType extends object> extends TableProps<RecordType> {
  toolbar?: ReactNode;
  cardClassName?: string;
}

export const DataTableCard = <RecordType extends object>({
  toolbar,
  cardClassName,
  className,
  showSorterTooltip = false,
  ...tableProps
}: DataTableCardProps<RecordType>) => (
  <Card
    className={[styles.card, cardClassName].filter(Boolean).join(' ')}
    classNames={{ body: styles.body }}
  >
    {toolbar && <div className={styles.toolbar}>{toolbar}</div>}
    <Table<RecordType>
      {...tableProps}
      showSorterTooltip={showSorterTooltip}
      className={[styles.table, className].filter(Boolean).join(' ')}
    />
  </Card>
);
