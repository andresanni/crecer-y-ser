import React from 'react';
import {
  ArrowRightOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  LoadingOutlined,
} from '@ant-design/icons';
import { Popconfirm, Tooltip, Typography } from 'antd';
import styles from './ReviewStudentCard.module.css';

export type ReviewStudentApprovalState = 'VISADO' | 'PENDIENTE' | 'BLOQUEADO';

interface ReviewStudentCardProps {
  orderNumber: React.ReactNode;
  studentName: string;
  tags?: React.ReactNode;
  approvalState: ReviewStudentApprovalState;
  blockedLabel?: string;
  blockedTooltip?: string;
  approvalLoading?: boolean;
  approvalDisabled?: boolean;
  entityLabel: 'informe' | 'boletín';
  revokeDescription: string;
  onOpen: () => void;
  onApprove: () => void | Promise<void>;
  onRevoke: () => void | Promise<void>;
}

export const ReviewStudentCard: React.FC<ReviewStudentCardProps> = ({
  orderNumber,
  studentName,
  tags,
  approvalState,
  blockedLabel,
  blockedTooltip,
  approvalLoading = false,
  approvalDisabled = false,
  entityLabel,
  revokeDescription,
  onOpen,
  onApprove,
  onRevoke,
}) => {
  const isActionDisabled = approvalDisabled || approvalLoading;

  const renderApprovalControl = () => {
    if (approvalState === 'BLOQUEADO') {
      const badge = (
        <span className={`${styles.visadoBadgeStatic} ${styles.visadoBadgeBlocked}`}>
          <ClockCircleOutlined aria-hidden="true" />
          <span>{blockedLabel || 'Sin visar'}</span>
        </span>
      );
      return blockedTooltip ? <Tooltip title={blockedTooltip}>{badge}</Tooltip> : badge;
    }

    if (approvalState === 'VISADO') {
      return (
        <Popconfirm
          title={`¿Quitar el visado de ${studentName}?`}
          description={revokeDescription}
          okText="Quitar visado"
          cancelText="Cancelar"
          okButtonProps={{ danger: true }}
          placement="topRight"
          disabled={isActionDisabled}
          onConfirm={() => onRevoke()}
        >
          <button
            type="button"
            className={`${styles.visadoButton} ${styles.visadoButtonApproved}`}
            disabled={isActionDisabled}
            aria-label={`Visado — quitar visado del ${entityLabel} de ${studentName}`}
            aria-busy={approvalLoading || undefined}
          >
            {approvalLoading ? (
              <LoadingOutlined aria-hidden="true" />
            ) : (
              <CheckCircleOutlined aria-hidden="true" />
            )}
            <span>{approvalLoading ? 'Quitando...' : 'Visado'}</span>
          </button>
        </Popconfirm>
      );
    }

    return (
      <button
        type="button"
        className={`${styles.visadoButton} ${styles.visadoButtonPending}`}
        disabled={isActionDisabled}
        aria-label={`Sin visar — visar ${entityLabel} de ${studentName}`}
        aria-busy={approvalLoading || undefined}
        onClick={() => void onApprove()}
      >
        {approvalLoading ? (
          <LoadingOutlined aria-hidden="true" />
        ) : (
          <>
            <ClockCircleOutlined aria-hidden="true" className={styles.pendingIconRest} />
            <CheckCircleOutlined aria-hidden="true" className={styles.pendingIconHover} />
          </>
        )}
        <span>{approvalLoading ? 'Visando...' : 'Sin visar'}</span>
      </button>
    );
  };

  return (
    <article className={styles.studentCard}>
      <button
        type="button"
        className={styles.openArea}
        onClick={onOpen}
      >
        <span className={styles.orderNumber}>{orderNumber}</span>
        <div className={styles.studentName}>
          <Typography.Text strong className={styles.studentNameText}>
            {studentName}
          </Typography.Text>
          {tags && <div className={styles.studentTags}>{tags}</div>}
        </div>
      </button>

      <div className={styles.rightSection}>
        {renderApprovalControl()}
        <button
          type="button"
          className={styles.openArrowButton}
          onClick={onOpen}
          aria-label={`Abrir ${entityLabel} de ${studentName}`}
        >
          <ArrowRightOutlined aria-hidden="true" />
        </button>
      </div>
    </article>
  );
};
