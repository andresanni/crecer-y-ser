import ui from '../../../shared/styles/ui.module.css';
import styles from './PlanillaCalificacionesPage.module.css';
import { SectionLayout } from '../../../shared/components/SectionLayout';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Card,
  Button,
  Space,
  App,
  Tooltip,
  Empty,
  Spin,
  Alert,
  Tag,
} from 'antd';
import {
  ReloadOutlined,
  TableOutlined,
  ArrowLeftOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
} from '@ant-design/icons';
import { useNavigate, useSearchParams } from 'react-router-dom';
import pb from '../../../core/pocketbase';
import { DocumentReadinessAlert } from './DocumentReadinessAlert';
import { ClientResponseError } from 'pocketbase';
import { DownloadBulletinButton } from './DownloadBulletinButton';
const BatchDocumentModal = React.lazy(() => import('./BatchDocumentModal'));
import { boletinService } from '../services/boletin.service';
import { VistaPorAlumno } from './VistaPorAlumno';
import { RevisionCursoHeader, RevisionCursoOverview } from './RevisionCursoOverview';
import { staffGradebookAccess } from '../models/gradebookAccess.model';
import {
  changeStaffBulletinApproval,
  getStaffGradebookReview,
  getStaffGradebookWorkflow,
  synchronizeStaffReviewEnrollments,
  type StaffReviewBulletin,
  type StaffReviewDto,
} from '../services/gradebookDataSource.service';
import type { Curso } from '../../inscripciones/models/inscripcion.model';
import type {
  CursoMateria,
  Periodo,
  ValorEscala,
  AlumnoInscriptoRow,
  InstanciaCargaBoletin,
} from '../models/boletin.model';
import { useAppStore } from '../../../store/appStore';
import { useGradebookRealtime } from '../hooks/useGradebookRealtime';
import {
  gradebookScopeKey,
  useGradebookConcurrencyStore,
  workflowVersionFromInstance,
} from '../store/gradebookConcurrencyStore';

interface PlanillaCalificacionesPageProps {
  onBackToDashboard?: () => void;
}

export const PlanillaCalificacionesPage: React.FC<PlanillaCalificacionesPageProps> = ({
  onBackToDashboard,
}) => {
  const { message, modal } = App.useApp();
  const { cicloActual } = useAppStore();
  useGradebookRealtime();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const urlCursoId = searchParams.get('curso');
  const urlPeriodoId = searchParams.get('periodo');


  const [cursos, setCursos] = useState<Curso[]>([]);
  const selectedCursoId = urlCursoId;
  const [periodos, setPeriodos] = useState<Periodo[]>([]);
  const selectedPeriodoId = urlPeriodoId;


  const [cursoMaterias, setCursoMaterias] = useState<CursoMateria[]>([]);
  const [valoresEscala, setValoresEscala] = useState<ValorEscala[]>([]);
  const [alumnos, setAlumnos] = useState<AlumnoInscriptoRow[]>([]);


  const [loadingCursos, setLoadingCursos] = useState(false);
  const [loadingPeriodos, setLoadingPeriodos] = useState(false);
  const [loadingCursoData, setLoadingCursoData] = useState(false);
  const [loadingWorkflow, setLoadingWorkflow] = useState(false);
  const [workflow, setWorkflow] = useState<InstanciaCargaBoletin | null>(null);
  const [reloadCounter, setReloadCounter] = useState(0);
  const reviewInscripcionId = searchParams.get('inscripcion');
  const setReviewInscripcionId = (id: string | null) => {
    setSearchParams(previous => {
      const next = new URLSearchParams(previous);
      if (id) next.set('inscripcion', id); else next.delete('inscripcion');
      return next;
    }, { replace: true });
  };
  const [documentRevision, setDocumentRevision] = useState(0);
  const [detailHasChanges, setDetailHasChanges] = useState(false);
  const [reviewSnapshot, setReview] = useState<StaffReviewDto | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [busyApprovalInscripcionId, setBusyApprovalInscripcionId] = useState<string | null>(null);
  const [batchScope, setBatchScope] = useState<string | null>(null);
  const currentBatchScope = `${selectedCursoId}:${selectedPeriodoId}`;
  const realtimeWorkflow = useGradebookConcurrencyStore((state) => (
    selectedCursoId && selectedPeriodoId
      ? state.workflows[gradebookScopeKey(selectedCursoId, selectedPeriodoId)]
      : undefined
  ));
  const receiveWorkflow = useGradebookConcurrencyStore((state) => state.receiveWorkflow);
  const courseWorkflowKey = useGradebookConcurrencyStore((state) => Object.values(state.workflows)
    .filter(item => item.cursoId === selectedCursoId)
    .map(item => `${item.id}:${item.revision}:${item.estado}`).sort().join('|'));
  const [reviewWorkflowKey, setReviewWorkflowKey] = useState('');
  const reviewReadKey = `${courseWorkflowKey}:${documentRevision}:${reloadCounter}`;
  const documentScope = `${selectedCursoId}:${selectedPeriodoId}:${reviewInscripcionId}:${reviewReadKey}`;

  useEffect(() => {
    let active = true;
    const stops: Array<() => void> = [];
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      if (!active) return;
      clearTimeout(timer);
      timer = setTimeout(() => setDocumentRevision(value => value + 1), 100);
    };
    for (const collection of ['alumnos', 'responsables', 'alumno_responable', 'inscripciones']) {
      void pb.collection(collection).subscribe('*', refresh).then(stop => {
        if (active) stops.push(stop); else stop();
      }).catch(() => { if (active) message.warning('La actualización automática de datos no está disponible. Usá Actualizar antes de descargar.'); });
    }
    window.addEventListener('focus', refresh);
    return () => { active = false; clearTimeout(timer); stops.forEach(stop => stop()); window.removeEventListener('focus', refresh); };
  }, [message]);



  useEffect(() => {
    let active = true;
    const fetchCursos = async () => {
      try {
        setLoadingCursos(true);
        const data = await boletinService.getCursos();
        if (!active) return;
        setCursos(data);
      } catch (err) {
        console.error(err);
        message.error('Error al cargar cursos');
      } finally {
        if (active) setLoadingCursos(false);
      }
    };
    void fetchCursos();
    return () => {
      active = false;
    };
  }, [message, reloadCounter]);


  useEffect(() => {
    if (!cicloActual?.id) return;
    let active = true;
    const fetchPeriodos = async () => {
      try {
        setLoadingPeriodos(true);
        const data = await boletinService.getPeriodosByCiclo(cicloActual.id);
        if (!active) return;
        setPeriodos(data);
      } catch (err) {
        console.error(err);
        message.error('Error al cargar períodos escolares');
      } finally {
        if (active) setLoadingPeriodos(false);
      }
    };
    void fetchPeriodos();
    return () => {
      active = false;
    };
  }, [cicloActual?.id, message, reloadCounter]);


  useEffect(() => {
    if (!selectedCursoId || !cicloActual?.id) return;
    let active = true;
    const fetchCursoData = async () => {
      try {
        setLoadingCursoData(true);
        const cur = cursos.find((c) => c.id === selectedCursoId);

        const [materias, regularAlumnos] = await Promise.all([
          boletinService.getMateriasByCurso(selectedCursoId, cicloActual.id),
          boletinService.getAlumnosByCursoCiclo(selectedCursoId, cicloActual.id),
        ]);

        if (!active) return;
        setCursoMaterias(materias);
        setAlumnos(regularAlumnos);

        if (cur?.escalaId) {
          const vals = await boletinService.getValoresByEscala(cur.escalaId);
          if (active) setValoresEscala(vals);
        } else {
          const escalas = await boletinService.getEscalasCalificacion();
          if (escalas.length > 0) {
            const vals = await boletinService.getValoresByEscala(escalas[0].id);
            if (active) setValoresEscala(vals);
          } else {
            if (active) setValoresEscala([]);
          }
        }
      } catch (err) {
        console.error(err);
        message.error('Error al cargar datos del curso');
      } finally {
        if (active) setLoadingCursoData(false);
      }
    };
    void fetchCursoData();
    return () => {
      active = false;
    };
  }, [selectedCursoId, cursos, cicloActual?.id, message, reloadCounter]);

  useEffect(() => {
    if (!selectedCursoId || !selectedPeriodoId) {
      return;
    }
    let active = true;
    const fetchWorkflow = async () => {
      try {
        setLoadingWorkflow(true);
        const current = await getStaffGradebookWorkflow(selectedCursoId, selectedPeriodoId);
        if (active) {
          setWorkflow(current);
          if (current) receiveWorkflow(workflowVersionFromInstance(current));
        }
      } catch (err) {
        console.error(err);
        if (active) {
          setWorkflow(null);
          message.error('No se pudo consultar el estado de la carga docente');
        }
      } finally {
        if (active) setLoadingWorkflow(false);
      }
    };
    void fetchWorkflow();
    return () => {
      active = false;
    };
  }, [message, receiveWorkflow, reloadCounter, selectedCursoId, selectedPeriodoId]);

  const effectiveWorkflow = useMemo<InstanciaCargaBoletin | null>(() => {
    if (!realtimeWorkflow) return workflow;
    return {
      id: realtimeWorkflow.id,
      cursoId: realtimeWorkflow.cursoId,
      periodoId: realtimeWorkflow.periodoId,
      estado: realtimeWorkflow.estado,
      revision: realtimeWorkflow.revision,
      enviadoAt: workflow?.enviadoAt,
      enviadoPor: workflow?.enviadoPor,
      createdAt: workflow?.createdAt || '',
      updatedAt: workflow?.updatedAt || '',
    };
  }, [realtimeWorkflow, workflow]);
  const review = effectiveWorkflow?.estado === 'CONTROL_DIRECTIVO'
    && reviewSnapshot?.instancia.id === effectiveWorkflow.id
    && reviewSnapshot.instancia.revision === effectiveWorkflow.revision
    && reviewWorkflowKey === reviewReadKey
    ? reviewSnapshot
    : null;
  const visibleReview = review || (
    reviewSnapshot?.instancia.id === effectiveWorkflow?.id ? reviewSnapshot : null
  );

  useEffect(() => {
    if (!selectedCursoId || !selectedPeriodoId || effectiveWorkflow?.estado !== 'CONTROL_DIRECTIVO') {
      return;
    }
    let active = true;
    const fetchReview = async () => {
      setReviewLoading(true);
      try {
        const data = await getStaffGradebookReview(selectedCursoId, selectedPeriodoId);
        if (active) {
          setReview((prev) => {
            if (
              prev &&
              prev.instancia.id === data.instancia.id &&
              data.instancia.revision < prev.instancia.revision
            ) {
              return prev;
            }
            return data;
          });
          setReviewWorkflowKey(reviewReadKey);
        }
      } catch (error) {
        if (active) {
          console.error(error);
          message.error('No se pudo consultar el estado de los visados');
        }
      } finally {
        if (active) setReviewLoading(false);
      }
    };
    void fetchReview();
    return () => { active = false; };
  }, [selectedCursoId, selectedPeriodoId, effectiveWorkflow?.estado, effectiveWorkflow?.revision, reviewReadKey, message]);

  const handleSaveSuccess = useCallback((revision?: number) => {
    if (revision === undefined) return;
    setWorkflow((current) => {
      if (!current) return current;
      const next = { ...current, revision };
      receiveWorkflow(workflowVersionFromInstance(next));
      return next;
    });
  }, [receiveWorkflow]);

  const selectedPeriodo = useMemo(
    () => periodos.find((p) => p.id === selectedPeriodoId),
    [periodos, selectedPeriodoId]
  );
  const selectedCurso = useMemo(
    () => cursos.find((curso) => curso.id === selectedCursoId),
    [cursos, selectedCursoId],
  );
  const reviewedEnrollmentKey = visibleReview?.boletines.map(item => item.inscripcionId).sort().join('|') || '';
  const evaluableEnrollmentKey = visibleReview?.inscripcionesEvaluables?.slice().sort().join('|') || '';
  const reviewStudents = useMemo(() => {
    const included = new Set(reviewedEnrollmentKey.split('|'));
    return alumnos
      .filter((alumno) => evaluableEnrollmentKey.split('|').includes(alumno.inscripcionId) || included.has(alumno.inscripcionId))
      .sort((left, right) => left.nombreCompleto.localeCompare(right.nombreCompleto, 'es', { sensitivity: 'base', numeric: true })
        || (left.numeroOrden ?? Number.MAX_SAFE_INTEGER) - (right.numeroOrden ?? Number.MAX_SAFE_INTEGER)
        || left.inscripcionId.localeCompare(right.inscripcionId));
  }, [alumnos, reviewedEnrollmentKey, evaluableEnrollmentKey]);
  const reviewableStudents = useMemo(() => {
    const included = new Set(reviewedEnrollmentKey.split('|'));
    return reviewStudents.filter((alumno) => included.has(alumno.inscripcionId));
  }, [reviewStudents, reviewedEnrollmentKey]);

  const handleBack = () => {
    if (!reviewInscripcionId) {
      onBackToDashboard?.();
      return;
    }
    if (!detailHasChanges) {
      setReviewInscripcionId(null);
      return;
    }
    modal.confirm({
      title: '¿Volver al listado sin guardar?',
      content: 'Los cambios pendientes de este alumno se perderán.',
      okText: 'Volver sin guardar',
      okType: 'danger',
      cancelText: 'Continuar revisando',
      onOk: () => {
        setDetailHasChanges(false);
        setReviewInscripcionId(null);
      },
    });
  };

  const handleSelectStudent = (inscripcionId: string) => {
    if (!visibleReview?.boletines.some((item) => item.inscripcionId === inscripcionId)) {
      message.warning('Actualizá la matrícula de la revisión antes de abrir este boletín.');
      return;
    }
    setDetailHasChanges(false);
    setReviewInscripcionId(inscripcionId);
  };

  const handleSyncEnrollments = async () => {
    const activeReview = review || visibleReview;
    if (!activeReview || !selectedCursoId || !selectedPeriodoId) return;
    setApprovalBusy(true);
    try {
      const result = await synchronizeStaffReviewEnrollments(
        selectedCursoId,
        selectedPeriodoId,
        activeReview.instancia.revision,
      );
      handleSaveSuccess(result.instancia.revision);
      setReloadCounter((value) => value + 1);
      message.success(`${result.incorporados} alumno(s) incorporado(s) a la revisión`);
    } catch (error) {
      if (error instanceof ClientResponseError && error.status === 409) {
        setReloadCounter((value) => value + 1);
        message.warning('El curso cambió en otra sesión. Revisá la matrícula actualizada.');
      } else {
        message.error('No se pudo actualizar la matrícula de la revisión');
      }
    } finally {
      setApprovalBusy(false);
    }
  };

  const selectedBulletin = visibleReview?.boletines.find((item) => item.inscripcionId === reviewInscripcionId);
  const openStudentData = (section: 'alumno' | 'responsable' | 'vinculos' | 'evaluaciones') => {
    if (detailHasChanges || !review || !selectedBulletin?.preparacionDocumental || !selectedCursoId || !selectedPeriodoId || !reviewInscripcionId) return;
    const params = new URLSearchParams({ alumno: selectedBulletin.preparacionDocumental.alumnoId, seccion: section, curso: selectedCursoId, periodo: selectedPeriodoId, inscripcion: reviewInscripcionId });
    navigate(`/app/alumnos?${params}`);
  };
  const openFinalAttendanceB4 = () => {
    navigate(
      `/app/boletines/calificaciones?periodo=${encodeURIComponent(selectedPeriodoId || '')}&tab=asistencias&asistenciaCurso=${encodeURIComponent(selectedCursoId || '')}`,
    );
  };
  const openSupport = (term: number) => {
    if (detailHasChanges || !review || !selectedCursoId || !selectedPeriodoId || !reviewInscripcionId) return;
    const targets = periodos.filter(period => period.numeroPeriodo === term);
    if (targets.length !== 1) { message.warning('El bimestre de corrección no tiene una configuración única.'); return; }
    if (targets[0].id === selectedPeriodoId) {
      document.getElementById('integracion-escolar')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const params = new URLSearchParams({ curso: selectedCursoId, periodo: targets[0].id, inscripcion: reviewInscripcionId, volverPeriodo: searchParams.get('volverPeriodo') || selectedPeriodoId });
    navigate(`/app/boletines/calificaciones?${params}`);
  };
  const executeBulletinApproval = async (
    targetBulletin: StaffReviewBulletin,
    approve: boolean,
    rethrowOnError = false,
  ) => {
    const activeReview = review || visibleReview;
    if (!activeReview || !selectedPeriodoId || approvalBusy) return;
    setApprovalBusy(true);
    setBusyApprovalInscripcionId(targetBulletin.inscripcionId);
    try {
      const result = await changeStaffBulletinApproval(
        targetBulletin.inscripcionId,
        selectedPeriodoId,
        activeReview.instancia.revision,
        targetBulletin.revisionContenido,
        approve,
      );
      setReview((prev) => {
        if (!prev || prev.instancia.id !== result.instancia.id) return prev;
        const nextBoletines = prev.boletines.map((item) => {
          if (item.inscripcionId !== result.boletin.inscripcionId) return item;
          return {
            ...item,
            estado: result.boletin.estado,
            generacionVisado: result.boletin.generacionVisado,
            revisionContenido: result.boletin.revisionContenido,
            revisionVisada: result.boletin.revisionVisada,
            visadoAt: result.boletin.visadoAt,
            visadoPor: result.boletin.visadoPor,
          };
        });
        const nextVisados = nextBoletines.filter((item) => item.estado === 'VISADO').length;
        return {
          ...prev,
          instancia: result.instancia,
          boletines: nextBoletines,
          visados: nextVisados,
          etapa:
            nextBoletines.length > 0 &&
            nextVisados === nextBoletines.length &&
            prev.alumnosSinIncorporar === 0
              ? 'LISTO_PARA_PDF'
              : 'REVISION_DIRECTIVA',
        };
      });
      handleSaveSuccess(result.instancia.revision);
      message.success(approve ? 'Boletín visado' : 'Visado quitado');
    } catch (error) {
      if (error instanceof ClientResponseError && error.status === 409) {
        message.warning('El curso cambió en otra sesión. Se actualizará el estado antes de continuar.');
        setReloadCounter((value) => value + 1);
      } else if (error instanceof ClientResponseError && error.status === 400) {
        const serverMessage =
          typeof error.response?.message === 'string' && error.response.message.trim()
            ? error.response.message
            : 'El boletín del alumno todavía está incompleto. Abrilo para completarlo antes de visar.';
        message.warning(serverMessage);
      } else {
        message.error('No se pudo actualizar el visado');
      }
      if (rethrowOnError) {
        throw error;
      }
    } finally {
      setApprovalBusy(false);
      setBusyApprovalInscripcionId(null);
    }
  };

  const handleApproval = () => {
    if (!selectedBulletin || !selectedPeriodoId || !review || detailHasChanges || reviewLoading || approvalBusy) return;
    const approve = selectedBulletin.estado !== 'VISADO';
    modal.confirm({
      title: approve ? '¿Visar este boletín?' : '¿Quitar el visado?',
      content: approve
        ? 'Confirmás que revisaste el boletín completo. Una corrección posterior retirará automáticamente el visado.'
        : 'El boletín volverá a quedar sin visar. Los PDFs de este alumno que incluyan este bimestre dejarán de estar disponibles.',
      okText: approve ? 'Visar' : 'Quitar visado',
      onOk: () => executeBulletinApproval(selectedBulletin, approve, true),
    });
  };

  return (
    <SectionLayout title="Bimestres" icon={<TableOutlined />} actions={
        <Space size="middle" wrap>
          {searchParams.get('volverPeriodo') && <Button disabled={detailHasChanges} onClick={() => {
            const next = new URLSearchParams(searchParams);
            next.set('periodo', next.get('volverPeriodo')!);
            next.delete('volverPeriodo');
            navigate(`/app/boletines/calificaciones?${next}`);
          }}>Volver al boletín de origen</Button>}
          {(reviewInscripcionId || onBackToDashboard) && (
            <Button icon={<ArrowLeftOutlined />} onClick={handleBack}>
              {reviewInscripcionId ? 'Volver al listado del curso' : 'Volver a cursos'}
            </Button>
          )}
          <Tooltip title="Actualizar datos">
            <Button
              icon={<ReloadOutlined />}
              onClick={() => setReloadCounter((c) => c + 1)}
              disabled={detailHasChanges}
              loading={loadingCursos || loadingCursoData || loadingPeriodos}
            />
          </Tooltip>
        </Space>
      }>

      { }
      {!selectedCursoId || !selectedPeriodoId ? (
        <Card className={ui.emptyPanel}>
          <Empty description="Seleccione un curso y un bimestre para consultar la carga" />
        </Card>
      ) : loadingCursoData || loadingWorkflow ? (
        <Card className={ui.loadingPanel}>
          <Spin description="Cargando la instancia del curso..." />
        </Card>
      ) : cursoMaterias.length === 0 ? (
        <Card className={ui.emptyPanel}>
          <Empty description="Este curso no tiene materias asignadas. Configurá la malla curricular en Constructor." />
        </Card>
      ) : !effectiveWorkflow ? (
        <Card>
          <Alert
            type="info"
            showIcon
            title="La carga docente todavía no fue iniciada"
            description="Volvé al tablero de cursos para iniciar la carga docente de este curso y bimestre."
          />
        </Card>
      ) : effectiveWorkflow.estado === 'BORRADOR_DOCENTE' ? (
        <Card>
          <Alert
            type="warning"
            showIcon
            title="Carga docente en curso"
            description="La docente puede guardar avances con su enlace. Para evitar ediciones concurrentes, el formulario directivo se habilitará automáticamente cuando envíe el bimestre completo."
            action={(
              <Button icon={<ReloadOutlined />} onClick={() => setReloadCounter((value) => value + 1)}>
                Consultar estado
              </Button>
            )}
          />
        </Card>
      ) : (
        <>
          <RevisionCursoHeader
            cursoNombre={selectedCurso ? `${selectedCurso.nombre} · ${selectedCurso.turno}` : 'Curso'}
            periodoNombre={selectedPeriodo?.nombre || 'Período escolar'}
          />
          {visibleReview && visibleReview.alumnosSinIncorporar > 0 && (
            <Alert
              type="warning"
              showIcon
              title={`${visibleReview.alumnosSinIncorporar} alumno(s) ingresaron después de la entrega`}
              description="Incorporalos a la revisión para completar sus boletines sin modificar los visados existentes."
              action={<Button loading={approvalBusy} onClick={() => void handleSyncEnrollments()}>Actualizar matrícula</Button>}
            />
          )}
          {reviewInscripcionId && selectedBulletin ? (
            <>
            <DocumentReadinessAlert
              preparation={review ? selectedBulletin.preparacionDocumental : undefined}
              disabled={!review || detailHasChanges || reviewLoading || approvalBusy}
              onStudent={openStudentData}
              onSupport={openSupport}
              onCursada={() => openStudentData('evaluaciones')}
              onAsistenciasB4={openFinalAttendanceB4}
              onRefresh={() => setDocumentRevision(value => value + 1)}
            />
            <VistaPorAlumno
              key={`${selectedCursoId}:${selectedPeriodoId}:${reviewInscripcionId}:${reloadCounter}`}
              periodoId={selectedPeriodoId || ''}
              cursoNombre={selectedCurso?.nombre}
              alumnos={reviewableStudents}
              cursoMaterias={cursoMaterias}
              valoresEscala={valoresEscala}
              periodo={selectedPeriodo}
              access={staffGradebookAccess}
              readOnly
              workflowRevision={effectiveWorkflow.revision}
              onSaveSuccess={handleSaveSuccess}
              onRevisionObserved={handleSaveSuccess}
              initialInscripcionId={reviewInscripcionId}
              onStudentChange={handleSelectStudent}
              studentNavigationDisabled={!review || reviewLoading}
              reviewControls={(
                <div className={styles.reviewControls}>
                  <Tag
                    color={review ? selectedBulletin.estado === 'VISADO' ? 'success' : 'warning' : 'default'}
                    icon={review && selectedBulletin.estado === 'VISADO' ? <CheckCircleOutlined /> : <ClockCircleOutlined />}
                    className={styles.reviewStatus}
                  >
                    {review
                      ? selectedBulletin.estado === 'VISADO' ? 'VISADO' : 'SIN VISAR'
                      : reviewLoading ? 'Actualizando visado' : 'No se pudo actualizar el visado'}
                  </Tag>
                  <Button
                    type={selectedBulletin.estado === 'VISADO' ? 'default' : 'primary'}
                    disabled={!review || detailHasChanges || reviewLoading}
                    loading={approvalBusy}
                    onClick={() => handleApproval()}
                  >
                    {selectedBulletin.estado === 'VISADO' ? 'Quitar visado' : 'Visar'}
                  </Button>
                  <DownloadBulletinButton
                    key={documentScope}
                    inscripcionId={reviewInscripcionId}
                    periodoId={selectedPeriodoId}
                    disabled={!review || reviewLoading || detailHasChanges || approvalBusy || !selectedBulletin.preparacionDocumental?.completa || !selectedBulletin.elegibilidadPdf?.elegiblePorVisados}
                  />
                </div>
              )}
              onPendingChangesChange={setDetailHasChanges}
            />
            </>
          ) : reviewInscripcionId && reviewLoading ? (
            <Card className={ui.loadingPanel}>
              <Spin description="Consultando el visado del alumno..." />
            </Card>
          ) : reviewInscripcionId ? (
            <Alert
              type="error"
              showIcon
              title="Este boletín no está disponible en la revisión actual"
              action={<Button onClick={() => setReviewInscripcionId(null)}>Volver al listado</Button>}
            />
          ) : !visibleReview && reviewLoading ? (
            <Card className={ui.loadingPanel}>
              <Spin description="Consultando boletines entregados..." />
            </Card>
          ) : !visibleReview ? (
            <Alert
              type="error"
              showIcon
              title="No se pudo consultar la revisión del curso"
              action={<Button onClick={() => setReloadCounter((value) => value + 1)}>Reintentar</Button>}
            />
          ) : (
            <RevisionCursoOverview
              alumnos={reviewStudents}
              boletines={visibleReview.boletines}
              alumnosExcluidos={visibleReview.alumnosExcluidos}
              visados={visibleReview.visados}
              totalBoletines={visibleReview.totalBoletines}
              approvalBusy={approvalBusy}
              busyApprovalInscripcionId={busyApprovalInscripcionId}
              actions={<Button disabled={approvalBusy} onClick={() => setBatchScope(currentBatchScope)}>Generar PDFs del curso</Button>}
              onSelectStudent={handleSelectStudent}
              onToggleApproval={(bulletin, approve) => executeBulletinApproval(bulletin, approve)}
              onOpenAsistenciasB4={openFinalAttendanceB4}
            />
          )}
        </>
      )}
      {batchScope === currentBatchScope && selectedCursoId && selectedPeriodoId && (
        <React.Suspense fallback={<Spin />}>
          <BatchDocumentModal
            key={currentBatchScope}
            cursoId={selectedCursoId}
            periodoId={selectedPeriodoId}
            cursoNombre={selectedCurso?.nombre || 'Curso'}
            onClose={() => setBatchScope(null)}
            onReview={handleSelectStudent}
            onOpenAsistenciasB4={() => {
              setBatchScope(null);
              openFinalAttendanceB4();
            }}
          />
        </React.Suspense>
      )}
    </SectionLayout>
  );
};
