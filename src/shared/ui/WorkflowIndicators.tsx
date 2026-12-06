import type { ReactNode } from 'react';
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  EyeOutlined,
  PauseCircleOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { Badge, Button, Progress, Tag, Tooltip, Typography } from 'antd';
import styles from './WorkflowIndicators.module.css';

export type CanonicalWorkflowStage =
  | 'LISTO_PARA_PDF'
  | 'COMPLETADO'
  | 'REVISION_DIRECTIVA'
  | 'CONTROL_DIRECTIVO'
  | 'CARGA_DOCENTE'
  | 'CARGA_PAUSADA'
  | 'PENDIENTE_CONFIGURACION'
  | 'PENDIENTE_EMISION'
  | 'SIN_INICIAR';

interface StageVisualMeta {
  color: 'success' | 'processing' | 'warning' | 'error' | 'default';
  defaultLabel: string;
  icon: ReactNode;
}

const STAGE_META: Record<CanonicalWorkflowStage, StageVisualMeta> = {
  LISTO_PARA_PDF: {
    color: 'success',
    defaultLabel: 'Listo para PDF',
    icon: <CheckCircleOutlined aria-hidden="true" />,
  },
  COMPLETADO: {
    color: 'success',
    defaultLabel: 'Completado',
    icon: <CheckCircleOutlined aria-hidden="true" />,
  },
  REVISION_DIRECTIVA: {
    color: 'processing',
    defaultLabel: 'En revisión',
    icon: <EyeOutlined aria-hidden="true" />,
  },
  CONTROL_DIRECTIVO: {
    color: 'processing',
    defaultLabel: 'En revisión',
    icon: <EyeOutlined aria-hidden="true" />,
  },
  CARGA_DOCENTE: {
    color: 'warning',
    defaultLabel: 'En carga',
    icon: <ClockCircleOutlined aria-hidden="true" />,
  },
  CARGA_PAUSADA: {
    color: 'warning',
    defaultLabel: 'Pausada',
    icon: <PauseCircleOutlined aria-hidden="true" />,
  },
  PENDIENTE_CONFIGURACION: {
    color: 'default',
    defaultLabel: 'Configurar criterios',
    icon: <ExclamationCircleOutlined aria-hidden="true" />,
  },
  PENDIENTE_EMISION: {
    color: 'error',
    defaultLabel: 'Sin enlace',
    icon: <ExclamationCircleOutlined aria-hidden="true" />,
  },
  SIN_INICIAR: {
    color: 'default',
    defaultLabel: 'Sin iniciar',
    icon: <ClockCircleOutlined aria-hidden="true" />,
  },
};

export interface StageTagProps {
  stage: CanonicalWorkflowStage;
  label?: string;
}

export const StageTag = ({ stage, label }: StageTagProps) => {
  const meta = STAGE_META[stage] ?? STAGE_META.SIN_INICIAR;
  return (
    <Tag color={meta.color} icon={meta.icon} className={styles.stageTag}>
      {label ?? meta.defaultLabel}
    </Tag>
  );
};

export interface ProgressCellProps {
  completed?: number;
  total?: number;
  percent?: number;
  unitLabel?: string;
  variant?: 'filling' | 'review';
  isComplete?: boolean;
  isActive?: boolean;
  loading?: boolean;
  loadingText?: string;
  errorText?: string | null;
}

export const ProgressCell = ({
  completed = 0,
  total = 0,
  percent,
  unitLabel = 'alumnos',
  variant = 'filling',
  isComplete,
  isActive,
  loading = false,
  loadingText = 'Actualizando progreso...',
  errorText = null,
}: ProgressCellProps) => {
  if (loading || errorText) {
    return (
      <div className={styles.progressCell}>
        <div className={styles.progressMeta}>
          <Typography.Text type="secondary" className={styles.progressCount}>
            {errorText || loadingText}
          </Typography.Text>
          <Typography.Text type="secondary" className={styles.progressPercent}>
            —
          </Typography.Text>
        </div>
        <Progress
          percent={0}
          showInfo={false}
          size="small"
          className={errorText ? undefined : styles.progressSkeleton}
        />
      </div>
    );
  }

  const resolvedPercent =
    percent !== undefined ? percent : total > 0 ? Math.round((completed / total) * 100) : 0;
  const resolvedComplete = isComplete ?? (total > 0 && completed === total);
  const resolvedActive = isActive ?? (completed > 0 && !resolvedComplete);

  let strokeColor = '#cbd5e1';
  let percentClass = styles.percentMuted;

  if (variant === 'review') {
    strokeColor = resolvedComplete ? 'var(--cys-color-success-text)' : 'var(--cys-color-primary-text)';
    percentClass = resolvedComplete ? styles.percentSuccess : styles.percentPrimary;
  } else if (resolvedComplete) {
    strokeColor = '#10b981';
    percentClass = styles.percentSuccess;
  } else if (resolvedActive) {
    strokeColor = '#f59e0b';
    percentClass = styles.percentWarning;
  }

  return (
    <div className={styles.progressCell}>
      <div className={styles.progressMeta}>
        <Typography.Text strong className={styles.progressCount}>
          {completed} de {total} {unitLabel}
        </Typography.Text>
        <Typography.Text strong className={`${styles.progressPercent} ${percentClass}`}>
          {resolvedPercent}%
        </Typography.Text>
      </div>
      <Progress
        percent={resolvedPercent}
        showInfo={false}
        strokeColor={strokeColor}
        size="small"
      />
    </div>
  );
};

export interface RefreshSyncButtonProps {
  loading?: boolean;
  pending?: boolean;
  disabled?: boolean;
  tooltip?: string;
  pendingTooltip?: string;
  onClick: () => void;
}

export const RefreshSyncButton = ({
  loading = false,
  pending = false,
  disabled = false,
  tooltip = 'Actualizar',
  pendingTooltip = 'Hay cambios pendientes · actualizar ahora',
  onClick,
}: RefreshSyncButtonProps) => {
  const effectiveLabel = pending ? pendingTooltip : tooltip;
  const control = (
    <Badge dot={pending}>
      <Button
        icon={<ReloadOutlined />}
        loading={loading}
        disabled={disabled}
        onClick={onClick}
        aria-label={effectiveLabel}
      />
    </Badge>
  );

  return pending ? <Tooltip title={pendingTooltip}>{control}</Tooltip> : control;
};
