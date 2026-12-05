import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Typography,
  Space,
  Button,
  App,
  Alert,
  Segmented,
} from 'antd';
import {
  TableOutlined,
  LinkOutlined,
  EyeOutlined,
  ArrowLeftOutlined,
  CalendarOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { useNavigate } from 'react-router-dom';
import ui from '../../../shared/styles/ui.module.css';
import {
  ContextBanner,
  CourseExpandTrigger,
  CourseRosterExpandPanel,
  DataTableCard,
  ProgressCell,
  RefreshSyncButton,
  SectionLayout,
  StageTag,
  StatePanel,
  type CanonicalWorkflowStage,
} from '../../../shared/ui';
import { boletinService } from '../services/boletin.service';
import { useAppStore } from '../../../store/appStore';
import { GestorEnlacesModal } from './GestorEnlacesModal';
import { AsistenciasB4Dashboard } from './AsistenciasB4Dashboard';
import type { CursoMonitoreoResumen } from '../models/boletin.model';
import { useGradebookRealtime } from '../hooks/useGradebookRealtime';
import { useGradebookConcurrencyStore } from '../store/gradebookConcurrencyStore';
import {
  buildMonitoreoCursos,
  useGradebookDashboardStore,
} from '../store/gradebookDashboardStore';

const { Text } = Typography;
const REALTIME_REFRESH_DELAY_MS = 1200;
const REALTIME_REFRESH_MAX_WAIT_MS = 4000;
const FOCUS_REVALIDATE_THROTTLE_MS = 1500;
const EMPTY_PERIODOS: never[] = [];

interface CargaNotasDashboardPageProps {
  periodoId: string;
  initialTab?: 'calificaciones' | 'asistencias';
  onBackToPeriodSelection: () => void;
}

const resolveBoletinStage = (etapa?: string): CanonicalWorkflowStage => {
  if (
    etapa === 'LISTO_PARA_PDF' ||
    etapa === 'REVISION_DIRECTIVA' ||
    etapa === 'PENDIENTE_CONFIGURACION' ||
    etapa === 'CARGA_DOCENTE' ||
    etapa === 'CARGA_PAUSADA' ||
    etapa === 'PENDIENTE_EMISION'
  ) {
    return etapa;
  }
  return 'SIN_INICIAR';
};

export const CargaNotasDashboardPage: React.FC<CargaNotasDashboardPageProps> = ({
  periodoId,
  initialTab = 'calificaciones',
  onBackToPeriodSelection,
}) => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { cicloActual } = useAppStore();
  useGradebookRealtime();

  const cachedCursos = useGradebookDashboardStore((state) => state.cursos);
  const cachedPeriodos = useGradebookDashboardStore((state) => (
    cicloActual?.id ? state.periodosByCiclo[cicloActual.id] : undefined
  ));
  const periodCache = useGradebookDashboardStore((state) => state.snapshotsByPeriodo[periodoId]);
  const setCursos = useGradebookDashboardStore((state) => state.setCursos);
  const setPeriodos = useGradebookDashboardStore((state) => state.setPeriodos);
  const beginRefresh = useGradebookDashboardStore((state) => state.beginRefresh);
  const receiveEtapas = useGradebookDashboardStore((state) => state.receiveEtapas);
  const receiveProgreso = useGradebookDashboardStore((state) => state.receiveProgreso);
  const markProgresoError = useGradebookDashboardStore((state) => state.markProgresoError);
  const markSynced = useGradebookDashboardStore((state) => state.markSynced);

  const cursos = cachedCursos || [];
  const periodos = cachedPeriodos || EMPTY_PERIODOS;
  const hasLoadedEtapas = Boolean(periodCache?.etapas);
  const progresoError = Boolean(periodCache?.progresoError);

  const dataCursos = useMemo(
    () => buildMonitoreoCursos(periodCache?.etapas || null, periodCache?.progresoByCurso || null),
    [periodCache?.etapas, periodCache?.progresoByCurso],
  );

  const [syncStatus, setSyncStatus] = useState<'idle' | 'pending' | 'refreshing'>('refreshing');
  const [loadError, setLoadError] = useState(false);
  const refreshMonitoreo = useRef<(immediate?: boolean) => void>(() => undefined);

  const [gestorModalOpen, setGestorModalOpen] = useState<boolean>(false);
  const [selectedCursoForModal, setSelectedCursoForModal] = useState<string | null>(null);
  const [expandedRowKeys, setExpandedRowKeys] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'calificaciones' | 'asistencias'>(initialTab);
  const [asistenciasRefreshSignal, setAsistenciasRefreshSignal] = useState(0);
  const [asistenciasModalSignal, setAsistenciasModalSignal] = useState(0);
  const [asistenciasLoading, setAsistenciasLoading] = useState(false);

  const toggleExpandedRow = useCallback((cursoId: string) => {
    setExpandedRowKeys((prev) => (
      prev.includes(cursoId) ? prev.filter((k) => k !== cursoId) : [...prev, cursoId]
    ));
  }, []);

  useEffect(() => {
    let active = true;
    const fetchInitData = async () => {
      try {
        const [cursosData, periodosData] = await Promise.all([
          boletinService.getCursos(),
          cicloActual?.id ? boletinService.getPeriodosByCiclo(cicloActual.id) : Promise.resolve(null),
        ]);
        if (!active) return;
        setCursos(cursosData);
        if (cicloActual?.id && periodosData) {
          setPeriodos(cicloActual.id, periodosData);
        }
      } catch (err) {
        console.error(err);
        if (active) {
          message.error('Error al cargar cursos y períodos');
        }
      }
    };

    void fetchInitData();
    return () => {
      active = false;
    };
  }, [cicloActual?.id, message, setCursos, setPeriodos]);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let dirty = false;
    let immediateAfterFlight = false;
    let pendingSince = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastFocusRevalidateAt = 0;

    const run = async () => {
      if (timer) clearTimeout(timer);
      timer = undefined;
      pendingSince = 0;
      inFlight = true;
      setSyncStatus('refreshing');
      const requestSeq = beginRefresh(periodoId);

      const etapasTask = boletinService
        .getEtapasPeriodo(periodoId)
        .then((etapas) => {
          if (!active) return false;
          receiveEtapas(periodoId, requestSeq, etapas);
          setLoadError(false);
          return true;
        })
        .catch((err) => {
          if (!active) return false;
          console.error(err);
          const hasCache = Boolean(useGradebookDashboardStore.getState().snapshotsByPeriodo[periodoId]?.etapas);
          if (!hasCache) {
            setLoadError(true);
          }
          message.error('Error al cargar el estado de los cursos');
          return false;
        });

      const progresoTask = boletinService
        .getProgresoPeriodo(periodoId)
        .then((progreso) => {
          if (!active) return false;
          receiveProgreso(periodoId, requestSeq, progreso);
          return true;
        })
        .catch((err) => {
          if (!active) return false;
          console.error(err);
          markProgresoError(periodoId, requestSeq);
          return false;
        });

      try {
        const [etapasOk, progresoOk] = await Promise.all([etapasTask, progresoTask]);
        if (active && etapasOk && progresoOk) {
          markSynced(periodoId, requestSeq);
        }
      } finally {
        inFlight = false;
        if (active) {
          if (dirty) {
            const immediate = immediateAfterFlight;
            dirty = false;
            immediateAfterFlight = false;
            schedule(immediate);
          } else {
            setSyncStatus('idle');
          }
        }
      }
    };

    const schedule = (immediate = false) => {
      if (!active) return;
      if (inFlight) {
        dirty = true;
        immediateAfterFlight ||= immediate;
        if (!pendingSince) pendingSince = Date.now();
        return;
      }
      if (timer) clearTimeout(timer);
      timer = undefined;
      if (immediate) {
        void run();
        return;
      }
      if (!pendingSince) pendingSince = Date.now();
      const remaining = REALTIME_REFRESH_MAX_WAIT_MS - (Date.now() - pendingSince);
      setSyncStatus('pending');
      timer = setTimeout(() => void run(), Math.min(REALTIME_REFRESH_DELAY_MS, Math.max(0, remaining)));
    };

    const revalidateOnReturn = () => {
      if (!active || document.visibilityState !== 'visible') return;
      const now = Date.now();
      const lastSynced = useGradebookDashboardStore.getState().snapshotsByPeriodo[periodoId]?.lastSyncedAt || 0;
      if (now - lastSynced < FOCUS_REVALIDATE_THROTTLE_MS) return;
      if (now - lastFocusRevalidateAt < FOCUS_REVALIDATE_THROTTLE_MS) return;
      lastFocusRevalidateAt = now;
      schedule(true);
    };

    refreshMonitoreo.current = schedule;
    const unsubscribe = useGradebookConcurrencyStore.subscribe((state, previous) => {
      if (state.periodSequences[periodoId] !== previous.periodSequences[periodoId]) {
        schedule(false);
      }
    });
    window.addEventListener('focus', revalidateOnReturn);
    document.addEventListener('visibilitychange', revalidateOnReturn);
    void run();

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('focus', revalidateOnReturn);
      document.removeEventListener('visibilitychange', revalidateOnReturn);
      if (timer) clearTimeout(timer);
      refreshMonitoreo.current = () => undefined;
    };
  }, [
    beginRefresh,
    markProgresoError,
    markSynced,
    message,
    periodoId,
    receiveEtapas,
    receiveProgreso,
  ]);

  const selectedPeriodo = useMemo(
    () => periodos.find((periodo) => periodo.id === periodoId),
    [periodoId, periodos],
  );

  const columns: ColumnsType<CursoMonitoreoResumen> = [
    {
      title: 'GRADO',
      dataIndex: 'cursoNombre',
      key: 'grado',
      width: '12%',
      render: (cursoNombre: string, cur) => (
        <CourseExpandTrigger
          courseName={cursoNombre}
          expanded={expandedRowKeys.includes(cur.cursoId)}
          onToggle={() => toggleExpandedRow(cur.cursoId)}
        />
      ),
    },
    {
      title: 'LLENADO',
      key: 'progreso',
      width: '23%',
      render: (_, cur) => (
        <ProgressCell
          loading={!cur.progresoLoaded && !progresoError}
          errorText={!cur.progresoLoaded && progresoError ? 'No se pudo calcular el progreso' : null}
          completed={cur.alumnosCompletos}
          total={cur.totalAlumnos}
          percent={cur.porcentaje}
          unitLabel="alumnos"
          isComplete={cur.estado === 'COMPLETO'}
          isActive={cur.estado === 'EN_PROGRESO' || cur.estado === 'PAUSADO'}
        />
      ),
    },
    {
      title: 'REVISIÓN',
      key: 'revision',
      width: '22%',
      render: (_, cur) => {
        if (!cur.entregado) {
          return <Text type="secondary">No habilitada · espera la entrega</Text>;
        }
        return (
          <ProgressCell
            completed={cur.visados}
            total={cur.totalBoletines}
            unitLabel="visados"
            variant="review"
            isComplete={cur.etapa === 'LISTO_PARA_PDF'}
          />
        );
      },
    },
    {
      title: 'ESTADO',
      key: 'estado',
      width: '15%',
      render: (_, cur) => <StageTag stage={resolveBoletinStage(cur.etapa)} />,
    },
    {
      title: 'DOCENTE',
      key: 'docente',
      width: '14%',
      render: (_, cur) => cur.tokenDocente ? (
        <Space size={6}>
          <LinkOutlined className={ui.primary} aria-hidden="true" />
          <Text strong>{cur.tokenDocente.docenteNombre || 'Docente de grado'}</Text>
        </Space>
      ) : <Text type="secondary">—</Text>,
    },
    {
      title: 'ACCIONES',
      key: 'acciones',
      width: '14%',
      align: 'right',
      render: (_, cur) => {
        const isPausado = cur.estado === 'PAUSADO';
        if (cur.entregado) {
          return (
            <Button
              type="primary"
              icon={<EyeOutlined />}
              aria-label={`Abrir curso ${cur.cursoNombre}`}
              onClick={() => navigate(`/app/boletines/calificaciones?curso=${cur.cursoId}&periodo=${encodeURIComponent(periodoId)}`)}
            >
              Abrir curso
            </Button>
          );
        }
        const actionLabel = cur.tokenDocente ? 'Gestionar' : isPausado ? 'Reanudar' : 'Generar';
        return (
          <Button
            type={cur.tokenDocente ? 'default' : 'primary'}
            icon={<LinkOutlined />}
            aria-label={`${actionLabel} enlace de ${cur.cursoNombre}`}
            onClick={() => {
              setSelectedCursoForModal(cur.cursoId);
              setGestorModalOpen(true);
            }}
          >
            {actionLabel}
          </Button>
        );
      },
    },
  ];

  const isAsistenciasTab = selectedPeriodo?.numeroPeriodo === 4 && activeTab === 'asistencias';

  return (
    <SectionLayout
      title="Bimestres"
      icon={<TableOutlined />}
      actions={
        <Space size="middle" wrap>
          <Button icon={<ArrowLeftOutlined />} onClick={onBackToPeriodSelection}>
            Cambiar bimestre
          </Button>

          <Button
            icon={<LinkOutlined className={ui.primary} />}
            onClick={() => {
              if (isAsistenciasTab) {
                setAsistenciasModalSignal((n) => n + 1);
              } else {
                setSelectedCursoForModal(null);
                setGestorModalOpen(true);
              }
            }}
          >
            {isAsistenciasTab ? 'Enlaces de asistencias' : 'Gestor de Enlaces Mágicos'}
          </Button>

          <RefreshSyncButton
            pending={!isAsistenciasTab && syncStatus === 'pending'}
            loading={isAsistenciasTab ? asistenciasLoading : syncStatus === 'refreshing'}
            tooltip="Actualizar estado de los cursos"
            onClick={() => {
              if (isAsistenciasTab) {
                setAsistenciasRefreshSignal((n) => n + 1);
              } else {
                refreshMonitoreo.current(true);
              }
            }}
          />
        </Space>
      }
    >
      <ContextBanner
        icon={<CalendarOutlined />}
        title={selectedPeriodo?.nombre || 'Bimestre seleccionado'}
        subtitle={
          selectedPeriodo?.numeroPeriodo === 4 && activeTab === 'asistencias'
            ? 'Asistencias finales del ciclo lectivo'
            : 'Cursos y estado de calificaciones'
        }
        extra={
          selectedPeriodo?.numeroPeriodo === 4 ? (
            <Segmented
              value={activeTab}
              onChange={(val) => {
                const nextTab = val as 'calificaciones' | 'asistencias';
                setActiveTab(nextTab);
                navigate(
                  nextTab === 'asistencias'
                    ? `/app/boletines/calificaciones?periodo=${encodeURIComponent(periodoId)}&tab=asistencias`
                    : `/app/boletines/calificaciones?periodo=${encodeURIComponent(periodoId)}`,
                  { replace: true },
                );
              }}
              options={[
                { label: 'Calificaciones', value: 'calificaciones' },
                { label: 'Asistencias finales', value: 'asistencias' },
              ]}
            />
          ) : undefined
        }
      />

      {isAsistenciasTab ? (
        <AsistenciasB4Dashboard
          periodoId={periodoId}
          refreshSignal={asistenciasRefreshSignal}
          openModalSignal={asistenciasModalSignal}
          onLoadingChange={setAsistenciasLoading}
          onOpenCourse={(cursoId) => (
            navigate(`/app/boletines/calificaciones?periodo=${encodeURIComponent(periodoId)}&tab=asistencias&asistenciaCurso=${encodeURIComponent(cursoId)}`)
          )}
        />
      ) : !hasLoadedEtapas && syncStatus === 'refreshing' ? (
        <StatePanel variant="loading" description="Cargando estado de los cursos..." />
      ) : !hasLoadedEtapas && loadError ? (
        <Alert
          type="error"
          showIcon
          title="No se pudo cargar el estado de los cursos"
          action={<Button onClick={() => refreshMonitoreo.current(true)}>Reintentar</Button>}
        />
      ) : dataCursos.length === 0 ? (
        <StatePanel variant="empty" description="No hay grados para este bimestre." />
      ) : (
        <DataTableCard<CursoMonitoreoResumen>
          columns={columns}
          dataSource={dataCursos}
          rowKey="cursoId"
          pagination={false}
          tableLayout="fixed"
          scroll={{ x: 980 }}
          expandable={{
            expandedRowKeys,
            showExpandColumn: false,
            expandedRowRender: (cur) => (
              <CourseRosterExpandPanel
                cacheKey={`${cur.cursoId}:${periodoId}:${periodCache?.lastSyncedAt ?? 0}`}
                fetchRoster={() => boletinService.getCursoNomina(cur.cursoId, periodoId)}
              />
            ),
          }}
        />
      )}

      <GestorEnlacesModal
        open={gestorModalOpen}
        onClose={() => {
          setGestorModalOpen(false);
          refreshMonitoreo.current(true);
        }}
        cursos={cursos}
        periodos={periodos}
        activeCursoId={selectedCursoForModal}
        activePeriodoId={periodoId}
      />
    </SectionLayout>
  );
};
