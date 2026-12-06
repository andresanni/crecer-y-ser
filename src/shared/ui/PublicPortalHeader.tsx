import type { ReactNode } from 'react';
import { CheckCircleFilled } from '@ant-design/icons';
import { Card, Typography } from 'antd';
import styles from './PublicPortalHeader.module.css';

export interface PublicPortalScopeItem {
  key: string;
  icon: ReactNode;
  label: string;
  value: ReactNode;
}

export interface PublicPortalHeaderProps {
  teacherName: ReactNode;
  subtitle: ReactNode;
  eyebrow?: string;
  scopeItems: PublicPortalScopeItem[];
  className?: string;
}

export const PublicPortalHeader = ({
  teacherName,
  subtitle,
  eyebrow = 'Colegio Crecer y Ser · Acceso Docente',
  scopeItems,
  className,
}: PublicPortalHeaderProps) => (
  <Card
    className={[styles.card, className].filter(Boolean).join(' ')}
    classNames={{ body: styles.body }}
  >
    <div className={styles.layout}>
      <div className={styles.identity}>
        <div className={styles.crest}>
          <img
            src="/escudo-circular.png"
            alt="Escudo Colegio Crecer y Ser"
            className={styles.crestImg}
          />
        </div>
        <div className={styles.identityText}>
          <span className={styles.eyebrow}>
            <CheckCircleFilled className={styles.eyebrowIcon} aria-hidden="true" />
            <span>{eyebrow}</span>
          </span>
          <Typography.Title level={1} className={styles.title}>
            {teacherName}
          </Typography.Title>
          <span className={styles.subtitle}>{subtitle}</span>
        </div>
      </div>

      {scopeItems.length > 0 && (
        <div className={styles.scopeGrid}>
          {scopeItems.map((item) => (
            <div key={item.key} className={styles.scopePill}>
              <span className={styles.scopeIcon} aria-hidden="true">
                {item.icon}
              </span>
              <div className={styles.scopeContent}>
                <span className={styles.scopeLabel}>{item.label}</span>
                <span className={styles.scopeValue}>{item.value}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  </Card>
);
