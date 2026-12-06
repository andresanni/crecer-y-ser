import { forwardRef, type CSSProperties, type ReactNode } from 'react';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import styles from './StickyStudentBar.module.css';

export interface StickyStudentBarProps {
  selector: ReactNode;
  actions?: ReactNode;
  statusNotice?: ReactNode;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  onPrev: () => void;
  onNext: () => void;
  accentColor?: string;
  className?: string;
}

export const StickyStudentBar = forwardRef<HTMLDivElement, StickyStudentBarProps>(
  (
    {
      selector,
      actions,
      statusNotice,
      prevDisabled = false,
      nextDisabled = false,
      onPrev,
      onNext,
      accentColor,
      className,
    },
    ref,
  ) => {
    const customStyle = accentColor
      ? ({ '--cys-student-bar-accent': accentColor } as CSSProperties)
      : undefined;

    return (
      <div
        ref={ref}
        className={[styles.bar, className].filter(Boolean).join(' ')}
        style={customStyle}
      >
        <div className={styles.navigation}>
          {statusNotice && <span className={styles.statusNotice}>{statusNotice}</span>}
          <Tooltip title="Alumno anterior">
            <Button
              icon={<LeftOutlined />}
              disabled={prevDisabled}
              onClick={onPrev}
              aria-label="Alumno anterior"
              className={styles.navButton}
            >
              <span className={styles.navLabel}>Anterior</span>
            </Button>
          </Tooltip>
          <div className={styles.selectorSlot}>{selector}</div>
          <Tooltip title="Alumno siguiente">
            <Button
              icon={<RightOutlined />}
              iconPosition="end"
              disabled={nextDisabled}
              onClick={onNext}
              aria-label="Alumno siguiente"
              className={styles.navButton}
            >
              <span className={styles.navLabel}>Siguiente</span>
            </Button>
          </Tooltip>
        </div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
    );
  },
);

StickyStudentBar.displayName = 'StickyStudentBar';
