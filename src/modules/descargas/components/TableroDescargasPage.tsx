import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloudDownloadOutlined,
  DownloadOutlined,
} from '@ant-design/icons';
import { Alert, Button, Space, Tag, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useNavigate } from 'react-router-dom';
import {
  ContextBanner,
  CourseExpandTrigger,
  DataTableCard,
  ProgressCell,
  RefreshSyncButton,
  SectionLayout,
  StageTag,
  StatePanel,
} from '../../../shared/ui';
import { useAppStore } from '../../../store/appStore';
import { useDescargasRealtime } from '../hooks/useDescargasRealtime';
import {
  HITOS_DESCARGA_META,
  type CursoHitoDescargaRow,
  type HitoDescargaCodigo,
  type TableroDescargasData,
} from '../models/descarga.model';
import { descargasService } from '../services/descargas.service';
import { PaqueteCursoModal } from './PaqueteCursoModal';
import styles from './TableroDescargasPage.module.css';

const { Text } = Typography;

interface TableroDescargasPageProps {
  hitoCodigo: HitoDescargaCodigo;
  onBackToSelection: () => void;
}

export const TableroDescargasPage: React.FC<TableroDescargasPageProps> = ({
  hitoCodigo,
  onBackToSelection,
}) => {
  const navigate = useNavigate();
  const { cicloActual } = useAppStore();
  const hito = HITOS_DESCARGA_META[hitoCodigo];
  const cicloId = cicloActual?.id;
  const cicloAno = cicloActual?.ano;

  const [data, setData] = useState<TableroDescargasData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncPending, setSyncPending] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [expandedRowKeys, setExpandedRowKeys] = useState<string[]>([]);
  const [activePackageRow, setActivePackageRow] = useState<CursoHitoDescargaRow | null>(null);
  const modalOpenRef = useRef(false);
  const requestSeqRef = useRef(0);
  const inFlightRef = useRef(false);
  const dirtyRef = useRef(false);
  const refreshBoardRef = useRef<(silent?: boolean) => Promise<void>>(async () => undefined);

  useEffect(() => {
    modalOpenRef.current = activePackageRow !== null;
  }, [activePackageRow]);

  useEffect(() => {
    refreshBoardRef.current = async (silent = false) => {
      if (!cicloId || !cicloAno) {
        setLoading(false);
        return;
      }
      if (inFlightRef.current) {
        dirtyRef.current = true;
        setSyncPending(true);
        return;
      }

      inFlightRef.current = true;
      dirtyRef.current = false;
      const seq = ++requestSeqRef.current;

      if (!silent) {
        setLoading(true);
      }
      setLoadError(null);

      try {
        const result = await descargasService.loadMilestoneBoard(cicloId, cicloAno, hito);
        if (seq !== requestSeqRef.current) return;
        setData(result);
        setSyncPending(false);
      } catch (error) {
        if (seq !== requestSeqRef.current) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : 'No se pudo consultar el estado de los cursos para este hito.',
        );
      } finally {
        inFlightRef.current = false;
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
        if (dirtyRef.current) {
          dirtyRef.current = false;
          void refreshBoardRef.current(true);
        }
      }
    };
  }, [cicloAno, cicloId, hito]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshBoardRef.current(false), 0);
    return () => window.clearTimeout(timer);
  }, [cicloAno, cicloId, hitoCodigo]);

  const handleRealtimeChange = useCallback((source: 'realtime' | 'focus') => {
    if (source === 'focus' && modalOpenRef.current) {
      return;
    }
    setSyncPending(true);
    void refreshBoardRef.current(true);
  }, []);

  const handleClosePackageModal = useCallback(() => {
    setActivePackageRow(null);
  }, []);

  const handleMilestoneInvalidated = useCallback(() => {
    void refreshBoardRef.current(true);
  }, []);

  useDescargasRealtime(handleRealtimeChange);

  const toggleExpand = (cursoId: string) => {
    setExpandedRowKeys((prev) =>
      prev.includes(cursoId) ? prev.filter((id) => id !== cursoId) : [...prev, cursoId],
    );
  };

  const cursos = data?.cursos || [];
  const habilitadosCount = cursos.filter((course) => course.habilitado).length;

  const columns: ColumnsType<CursoHitoDescargaRow> = [
    {
      title: hito.incluyeNivelInicial ? 'SALA / GRADO' : 'GRADO',
      key: 'curso',
      width: '22%',
      render: (_, row) => (
        <CourseExpandTrigger
          courseName={row.cursoNombre}
          levelName={row.nivel === 'INICIAL' ? 'Inicial' : 'Primario'}
          expanded={expandedRowKeys.includes(row.cursoId)}
          ariaSubject="requisitos"
          onToggle={() => toggleExpand(row.cursoId)}
        />
      ),
    },
    {
      title: 'REQUISITOS DEL HITO',
      key: 'requisitos',
      width: '32%',
      render: (_, row) => (
        <ProgressCell
          completed={row.cumplidosCount}
          total={row.totalRequisitos}
          unitLabel="requisitos"
          variant="review"
          isComplete={row.habilitado}
        />
      ),
    },
    {
      title: 'HITO DE DESCARGA',
      key: 'estado',
      width: '24%',
      render: (_, row) =>
        row.habilitado ? (
          <Tag color="success" icon={<CheckCircleOutlined aria-hidden="true" />}>
            Habilitado · 100% completo
          </Tag>
        ) : (
          <Tag color="warning" icon={<ClockCircleOutlined aria-hidden="true" />}>
            Pendiente ({row.totalRequisitos - row.cumplidosCount} faltante{row.totalRequisitos - row.cumplidosCount === 1 ? '' : 's'})
          </Tag>
        ),
    },
    {
      title: 'ACCIONES',
      key: 'acciones',
      width: '22%',
      align: 'right',
      render: (_, row) => {
        const actionButton = (
          <Button
            type="primary"
            icon={<DownloadOutlined />}
            disabled={!row.habilitado}
            aria-label={`Descargar paquete completo de ${row.cursoNombre}`}
            onClick={() => setActivePackageRow(row)}
          >
            Descargar paquete
          </Button>
        );

        if (!row.habilitado) {
          const previewReasons = row.faltantesResumen.slice(0, 3).join(' · ');
          const extraCount = row.faltantesResumen.length - 3;
          const reasonText =
            extraCount > 0
              ? `${previewReasons} (+${extraCount} más)`
              : previewReasons || 'Faltan requisitos para habilitar la descarga completa.';
          return <Tooltip title={reasonText}>{actionButton}</Tooltip>;
        }

        return actionButton;
      },
    },
  ];

  return (
    <SectionLayout
      title="Descargas masivas"
      icon={<CloudDownloadOutlined />}
      actions={
        <Space size="middle" wrap>
          <Button icon={<ArrowLeftOutlined />} onClick={onBackToSelection}>
            Cambiar corte
          </Button>
          <RefreshSyncButton
            pending={syncPending}
            loading={loading && Boolean(data)}
            tooltip="Actualizar estado de requisitos"
            onClick={() => void refreshBoardRef.current(false)}
          />
        </Space>
      }
    >
      <ContextBanner
        icon={<CloudDownloadOutlined />}
        title={hito.titulo}
        subtitle={hito.alcanceLabel}
        extra={
          data ? (
            <Tag color={habilitadosCount === cursos.length && cursos.length > 0 ? 'success' : 'blue'}>
              {habilitadosCount} de {cursos.length} curso(s) habilitados
            </Tag>
          ) : undefined
        }
      />

      {!data && loading ? (
        <StatePanel variant="loading" description="Comprobando requisitos de boletines e informes..." />
      ) : !data && loadError ? (
        <Alert
          type="error"
          showIcon
          title="No se pudo cargar el tablero de descargas masivas"
          description={loadError}
          action={<Button onClick={() => void refreshBoardRef.current(false)}>Reintentar</Button>}
        />
      ) : cursos.length === 0 ? (
        <StatePanel variant="empty" description="No hay cursos disponibles para este corte." />
      ) : (
        <DataTableCard<CursoHitoDescargaRow>
          columns={columns}
          dataSource={cursos}
          rowKey="cursoId"
          pagination={false}
          tableLayout="fixed"
          scroll={{ x: 860 }}
          expandable={{
            expandedRowKeys,
            showExpandColumn: false,
            expandedRowRender: (row) => (
              <div className={styles.requirementsPanel}>
                <div className={styles.requirementsList}>
                  {row.requisitos.map((req) => (
                    <div key={req.key} className={styles.requirementRow}>
                      <div className={styles.requirementIdentity}>
                        <Text strong>{req.etiqueta}</Text>
                        <StageTag stage={req.etapa} label={req.etapaLabel} />
                      </div>
                      <div className={styles.requirementMeta}>
                        {req.total > 0 && (
                          <Text type="secondary">
                            {req.completados} de {req.total} {req.unitLabel}
                          </Text>
                        )}
                        {!req.cumplido && req.motivoPendiente && (
                          <Text type="secondary">· {req.motivoPendiente}</Text>
                        )}
                        <Button
                          size="small"
                          type="link"
                          onClick={() => navigate(req.rutaDestino)}
                        >
                          {req.cumplido ? 'Ver' : 'Ir a completar'}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ),
          }}
        />
      )}

      {activePackageRow && cicloAno && (
        <PaqueteCursoModal
          row={activePackageRow}
          hito={hito}
          cicloAno={cicloAno}
          onClose={handleClosePackageModal}
          onMilestoneInvalidated={handleMilestoneInvalidated}
        />
      )}
    </SectionLayout>
  );
};
