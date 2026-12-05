import type { CSSProperties } from 'react';
import { DownOutlined, RightOutlined } from '@ant-design/icons';
import { Tag, Tooltip } from 'antd';
import { getCourseVisualConfig } from '../utils/courseVisuals';
import styles from './CourseBadge.module.css';

export interface CourseBadgeProps {
  courseName?: string | null;
  levelName?: string | null;
  format?: 'compact' | 'label' | 'raw';
  showDot?: boolean;
  className?: string;
}

export const CourseBadge = ({
  courseName,
  levelName,
  format = 'label',
  showDot = false,
  className,
}: CourseBadgeProps) => {
  const config = getCourseVisualConfig(courseName, levelName);
  const isKindergarten = Boolean(config.roomKey);

  let text = config.label;
  if (format === 'compact') {
    text = isKindergarten ? config.label : config.gradeNumber ? config.shortLabel : (courseName || config.shortLabel);
  } else if (format === 'raw') {
    text = courseName || config.label;
  }

  const badgeVars = {
    '--cys-course-text': config.textColor,
    '--cys-course-bg': config.bgColor,
    '--cys-course-border': config.borderColor,
  } as CSSProperties;

  return (
    <Tag
      className={[
        styles.badge,
        format === 'compact' && !isKindergarten ? styles.badgeCompact : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={badgeVars}
    >
      {showDot && <span className={styles.dot} aria-hidden="true" />}
      <span>{text}</span>
    </Tag>
  );
};

export interface CourseExpandTriggerProps {
  courseName: string;
  levelName?: string | null;
  expanded: boolean;
  onToggle: () => void;
}

export const CourseExpandTrigger = ({
  courseName,
  levelName,
  expanded,
  onToggle,
}: CourseExpandTriggerProps) => (
  <Tooltip title={expanded ? 'Ocultar nómina de alumnos' : 'Ver nómina de alumnos del curso'}>
    <button
      type="button"
      className={styles.expandTrigger}
      onClick={onToggle}
      aria-expanded={expanded}
      aria-label={`${expanded ? 'Ocultar' : 'Ver'} nómina de ${courseName}`}
    >
      <span className={styles.chevron} aria-hidden="true">
        {expanded ? <DownOutlined /> : <RightOutlined />}
      </span>
      <CourseBadge courseName={courseName} levelName={levelName} format="compact" />
    </button>
  </Tooltip>
);
