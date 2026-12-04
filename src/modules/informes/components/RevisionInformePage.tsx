import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Empty,
  Row,
  Segmented,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  EditOutlined,
  FileTextOutlined,
  ReloadOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { ClientResponseError } from 'pocketbase';
import { SectionLayout } from '../../../shared/components/SectionLayout';
import { ReviewStudentCard } from '../../../shared/components/ReviewStudentCard';
import ui from '../../../shared/styles/ui.module.css';
import {
  formatDesempenoGeneralShortLabel,
  formatMateriaNombreUI,
  formatTituloTablaInforme,
  getGeneralPerformanceTone,
  TIPOS_INFORME_META,
  type AlumnoInformeRow,
  type InformeRevisionAlumno,
  type RevisionInformeData,
} from '../models/informe.model';
import { createStaffInformeAccess } from '../models/informeAccess.model';
import { informesService } from '../services/informes.service';
import { useInformesRealtime } from '../hooks/useInformesRealtime';
import {
  DisonanciaHintBadge,
  InformeTonePill,
  SemaforoStudentPills,
} from './InformesVisualIndicators';
import { VistaInformePorAlumno } from './VistaInformePorAlumno';
import { EditarDocenteInformeModal } from './EditarDocenteInformeModal';
import { DownloadInformeButton } from './DownloadInformeButton';
const BatchInformeModal = React.lazy(() => import('./BatchInformeModal'));
import styles from './RevisionInformePage.module.css';

const { Text } = Typography;

interface RevisionInformePageProps {
  instanciaId: string;
  selectedInscripcionId: string | null;
  onSelectInscripcion: (inscripcionId: string | null) => void;
  onBackToDashboard: () => void;
}

export const RevisionInformePage: React.FC<RevisionInformePageProps> = ({
  instanciaId,
  selectedInscripcionId,
  onSelectInscripcion,
  onBackToDashboard,
}) => {
  const { message, modal } = App.useApp();
  const navigate = useNavigate();

  const [review, setReview] = useState<RevisionInformeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [busyApprovalInscripcionId, setBusyApprovalInscripcionId] = useState<string | null>(null);
  const [detailHasChanges, setDetailHasChanges] = useState(false);
  const [editingTeacherOpen, setEditingTeacherOpen] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [listFilter, setListFilter] = useState<'TODOS' | 'ATENCION' | 'PENDIENTES'>('TODOS');

  const detailHasChangesRef = useRef(false);
  useEffect(() => {
    detailHasChangesRef.current = detailHasChanges;
  }, [detailHasChanges]);

  const fetchReview = useCallback(async (silent = false, force = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await informesService.getRevision(instanciaId);
      setReview((prev) => {
        if (
          !force &&
          prev &&
          prev.instancia.id === data.instancia.id &&
          data.instancia.revision < prev.instancia.revision
        ) {
          return prev;
        }
        return data;
      });
    } catch (err) {
      console.error(err);
      if (!silent) {
        message.error('No se pudo cargar la revisión del informe');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [instanciaId, message]);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      setLoading(true);
      try {
        const data = await informesService.getRevision(instanciaId);
        if (active) setReview(data);
      } catch (err) {
        if (!active) return;
        console.error(err);
        message.error('No se pudo cargar la revisión del informe');
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadInitial();
    return () => {
      active = false;
    };
  }, [instanciaId, message]);

  const handleRealtimeChange = useCallback(() => {
    if (detailHasChangesRef.current) return;
    void fetchReview(true);
  }, [fetchReview]);

  useInformesRealtime(handleRealtimeChange);

  const staffAccess = useMemo(() => {
    const totalItems = review?.items.length || 0;
    const ds = informesService.createStaffDataSource(instanciaId, totalItems);
    return createStaffInformeAccess(ds);
  }, [instanciaId, review?.items.length]);

  const alumnosList = useMemo<AlumnoInformeRow[]>(() => {
    if (!review) return [];
    return review.informes.map((inf) => ({
      inscripcionId: inf.inscripcionId,
      numeroOrden: inf.numeroOrden,
      apellidos: inf.apellidos,
      nombres: inf.nombres,
      nombreCompleto: inf.nombreCompleto,
      completo: inf.completo,
      itemsRespondidos: inf.itemsRespondidos,
      totalItems: inf.totalItems,
      desempenoGeneralCompleto: Boolean(
        !review.plantilla.requiereDesempenoGeneral || inf.desempenoGeneralValor,
      ),
      estadoVisado: inf.estado,
      desempenoGeneralValor: inf.desempenoGeneralValor,
      desempenoGeneralEtiqueta: inf.desempenoGeneralEtiqueta,
      semaforo: inf.semaforo,
      disonancias: inf.disonancias,
      itemsAisladosIds: inf.itemsAisladosIds,
    }));
  }, [review]);

  const hasObserveItems = useCallback(
    (inf: InformeRevisionAlumno) => (
      (inf.semaforo?.rojo ?? 0) > 0 ||
      (inf.semaforo?.amarillo ?? 0) > 0 ||
      (inf.disonancias?.length ?? 0) > 0
    ),
    [],
  );

  const countConObservacion = useMemo(
    () => (review ? review.informes.filter(hasObserveItems).length : 0),
    [hasObserveItems, review],
  );

  const countPendientesVisado = useMemo(
    () => (review ? review.informes.filter((inf) => inf.estado !== 'VISADO').length : 0),
    [review],
  );

  const filteredInformes = useMemo(() => {
    if (!review) return [];
    if (listFilter === 'ATENCION') return review.informes.filter(hasObserveItems);
    if (listFilter === 'PENDIENTES') return review.informes.filter((inf) => inf.estado !== 'VISADO');
    return review.informes;
  }, [hasObserveItems, listFilter, review]);

  const selectedStudentReport = useMemo(
    () => review?.informes.find((inf) => inf.inscripcionId === selectedInscripcionId) || null,
    [review?.informes, selectedInscripcionId],
  );

  const handleBack = () => {
    const goBackAction = () => {
      setDetailHasChanges(false);
      if (selectedInscripcionId) {
        onSelectInscripcion(null);
      } else {
        onBackToDashboard();
      }
    };
    if (!detailHasChanges) {
      goBackAction();
      return;
    }
    modal.confirm({
      title: '¿Volver sin guardar?',
      content: 'Los cambios pendientes de este alumno se perderán.',
      okText: 'Volver sin guardar',
      okType: 'danger',
      cancelText: 'Continuar revisando',
      onOk: goBackAction,
    });
  };

  const handleSyncEnrollments = async () => {
    if (!review) return;
    setApprovalBusy(true);
    try {
      const res = await informesService.sincronizarMatricula(
        instanciaId,
        review.instancia.revision,
      );
      message.success(`${res.incorporados} alumno(s) incorporado(s) a la revisión`);
      await fetchReview(false, true);
    } catch (error) {
      if (error instanceof ClientResponseError && error.status === 409) {
        message.warning('El informe cambió en otra sesión. Se actualizó el listado.');
        await fetchReview(false, true);
      } else {
        const msg = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
          ? error.message
          : 'No se pudo actualizar la matrícula de la revisión';
        message.error(msg);
      }
    } finally {
      setApprovalBusy(false);
    }
  };

  const executeApprovalChange = async (
    targetReport: InformeRevisionAlumno,
    approve: boolean,
    rethrowOnError = false,
  ) => {
    if (!review || approvalBusy) return;
    if (approve && !targetReport.completo) {
      message.warning('Completá todos los ítems y el desempeño general del alumno antes de visar su informe.');
      return;
    }
    setApprovalBusy(true);
    setBusyApprovalInscripcionId(targetReport.inscripcionId);
    try {
      const res = await informesService.cambiarVisado(
        instanciaId,
        targetReport.inscripcionId,
        review.instancia.revision,
        targetReport.revisionContenido,
        approve,
      );
      setReview((prev) => {
        if (!prev || prev.instancia.id !== res.instancia.id) return prev;
        const nextInformes = prev.informes.map((inf) => {
          if (inf.inscripcionId !== res.visado.inscripcionId) return inf;
          const elegiblePorVisado = res.visado.estado === 'VISADO';
          return {
            ...inf,
            estado: res.visado.estado,
            generacionVisado: res.visado.generacionVisado,
            revisionContenido: res.visado.revisionContenido,
            revisionVisada: res.visado.revisionVisada,
            visadoAt: res.visado.visadoAt,
            visadoPor: res.visado.visadoPor,
            elegibilidadPdf: {
              ...inf.elegibilidadPdf,
              elegiblePorVisado,
              elegibleParaPdf: elegiblePorVisado && inf.preparacionDocumental.completa,
            },
          };
        });
        const nextVisados = nextInformes.filter((inf) => inf.estado === 'VISADO').length;
        return {
          ...prev,
          instancia: res.instancia,
          informes: nextInformes,
          visados: nextVisados,
          etapa:
            nextInformes.length > 0 &&
            nextVisados === nextInformes.length &&
            prev.alumnosSinIncorporar === 0
              ? 'LISTO_PARA_PDF'
              : 'REVISION_DIRECTIVA',
        };
      });
      message.success(approve ? 'Informe visado' : 'Visado quitado');
      void fetchReview(true);
    } catch (error) {
      if (error instanceof ClientResponseError && error.status === 409) {
        message.warning('El informe cambió en otra sesión. Se actualizó el estado.');
        await fetchReview(true, true);
      } else if (error instanceof ClientResponseError && error.status === 400) {
        const serverMessage =
          typeof error.response?.message === 'string' && error.response.message.trim()
            ? error.response.message
            : 'Completá todos los ítems y el desempeño general del alumno antes de visar su informe.';
        message.warning(serverMessage);
      } else {
        message.error('No se pudo actualizar el visado del informe');
      }
      if (rethrowOnError) {
        throw error;
      }
    } finally {
      setApprovalBusy(false);
      setBusyApprovalInscripcionId(null);
    }
  };

  const handleToggleApproval = () => {
    if (!review || !selectedStudentReport || detailHasChanges || approvalBusy) return;
    const approve = selectedStudentReport.estado !== 'VISADO';
    if (approve && !selectedStudentReport.completo) {
      message.warning('Completá todos los ítems y el desempeño general del alumno antes de visar su informe.');
      return;
    }
    modal.confirm({
      title: approve ? '¿Visar este informe?' : '¿Quitar el visado?',
      content: approve
        ? 'Confirmás que revisaste el informe completo del alumno. Una corrección posterior retirará automáticamente el visado.'
        : 'El informe volverá a quedar pendiente de revisión y los PDFs emitidos de este informe dejarán de estar vigentes.',
      okText: approve ? 'Visar' : 'Quitar visado',
      cancelText: 'Cancelar',
      onOk: () => executeApprovalChange(selectedStudentReport, approve, true),
    });
  };

  const tipoMeta = review ? TIPOS_INFORME_META[review.instancia.tipoInforme] : null;
  const teacherFullName = review
    ? `${review.instancia.docenteApellido}, ${review.instancia.docenteNombre}`.trim()
    : '';

  return (
    <SectionLayout
      title="Informes"
      icon={<FileTextOutlined />}
      actions={
        <Space size="middle" wrap>
          <Button icon={<ArrowLeftOutlined />} onClick={handleBack}>
            {selectedInscripcionId ? 'Volver al listado del curso' : 'Volver al tablero'}
          </Button>
          {review && !selectedInscripcionId && (
            <Button
              disabled={detailHasChanges || review.visados === 0}
              onClick={() => setBatchModalOpen(true)}
            >
              PDFs del curso
            </Button>
          )}
          <Tooltip title="Actualizar datos">
            <Button
              icon={<ReloadOutlined />}
              disabled={detailHasChanges}
              loading={loading}
              onClick={() => void fetchReview(false, true)}
              aria-label="Actualizar datos"
            />
          </Tooltip>
        </Space>
      }
    >
      {loading && !review ? (
        <Card className={ui.loadingPanel}>
          <Spin size="large" description="Cargando revisión del informe..." />
        </Card>
      ) : !review ? (
        <Alert
          type="error"
          showIcon
          title="No se pudo consultar la revisión del informe"
          action={<Button onClick={() => void fetchReview()}>Reintentar</Button>}
        />
      ) : (
        <>
          <div className={styles.headerBanner}>
            <div className={styles.headerIdentity}>
              <span className={styles.iconBox} aria-hidden="true">
                <TeamOutlined />
              </span>
              <div className={styles.headerTextGroup}>
                <Typography.Title level={4} className={styles.title}>
                  {review.curso.nombre} · {review.curso.turno}
                  {review.materia ? ` — ${formatMateriaNombreUI(review.materia.nombre)}` : ''}
                </Typography.Title>
                <Typography.Text type="secondary" className={styles.subtitle}>
                  {tipoMeta?.tituloCorto || review.instancia.tipoInforme} · Ciclo {review.ciclo.ano}
                </Typography.Text>
              </div>
            </div>

            <div className={styles.teacherMeta}>
              <Tag icon={<UserOutlined />} color="blue" style={{ margin: 0, fontWeight: 600 }}>
                Docente: {teacherFullName}
              </Tag>
              <Button
                size="small"
                icon={<EditOutlined />}
                disabled={detailHasChanges}
                onClick={() => setEditingTeacherOpen(true)}
              >
                Editar docente
              </Button>
            </div>
          </div>

          {review.alumnosSinIncorporar > 0 && (
            <Alert
              type="warning"
              showIcon
              title={`${review.alumnosSinIncorporar} alumno(s) ingresaron después de la entrega`}
              description="Incorporalos a la revisión para completar sus informes sin modificar los visados existentes."
              action={
                <Button loading={approvalBusy} onClick={() => void handleSyncEnrollments()}>
                  Actualizar matrícula
                </Button>
              }
            />
          )}

          {selectedInscripcionId && selectedStudentReport ? (
            <>
              {!selectedStudentReport.preparacionDocumental.completa && (
                <Alert
                  type="warning"
                  showIcon
                  title="Faltan datos documentales para emitir el PDF de este informe"
                  description={selectedStudentReport.preparacionDocumental.faltantes
                    .map((f) => f.mensaje)
                    .join(' ')}
                  action={
                    <Space size={8}>
                      {selectedStudentReport.preparacionDocumental.faltantes.some(
                        (f) => f.origen === 'docente',
                      ) && (
                        <Button size="small" onClick={() => setEditingTeacherOpen(true)}>
                          Completar docente
                        </Button>
                      )}
                      {selectedStudentReport.preparacionDocumental.faltantes.some(
                        (f) => f.origen === 'alumno',
                      ) && (
                        <Button
                          size="small"
                          onClick={() =>
                            navigate(
                              `/app/alumnos?alumno=${encodeURIComponent(selectedStudentReport.preparacionDocumental.alumnoId)}`,
                            )
                          }
                        >
                          Abrir ficha del alumno
                        </Button>
                      )}
                    </Space>
                  }
                />
              )}

              <VistaInformePorAlumno
                key={`${instanciaId}:${selectedInscripcionId}`}
                plantilla={review.plantilla}
                items={review.items}
                alumnos={alumnosList}
                access={staffAccess}
                readOnly
                workflowRevision={review.instancia.revision}
                initialInscripcionId={selectedInscripcionId}
                onStudentChange={(nextId) => onSelectInscripcion(nextId)}
                studentNavigationDisabled={approvalBusy}
                onPendingChangesChange={setDetailHasChanges}
                onSaveSuccess={() => void fetchReview(true)}
                reviewControls={
                  <div className={styles.reviewControls}>
                    <Tag
                      color={selectedStudentReport.estado === 'VISADO' ? 'success' : 'warning'}
                      icon={
                        selectedStudentReport.estado === 'VISADO' ? (
                          <CheckCircleOutlined />
                        ) : (
                          <ClockCircleOutlined />
                        )
                      }
                      className={styles.reviewStatus}
                    >
                      {selectedStudentReport.estado === 'VISADO' ? 'VISADO' : 'SIN VISAR'}
                    </Tag>
                    <Button
                      type={selectedStudentReport.estado === 'VISADO' ? 'default' : 'primary'}
                      disabled={detailHasChanges}
                      loading={approvalBusy}
                      onClick={handleToggleApproval}
                    >
                      {selectedStudentReport.estado === 'VISADO' ? 'Quitar visado' : 'Visar'}
                    </Button>
                    <DownloadInformeButton
                      instanciaId={review.instancia.id}
                      inscripcionId={selectedStudentReport.inscripcionId}
                      disabled={
                        detailHasChanges ||
                        approvalBusy ||
                        !selectedStudentReport.elegibilidadPdf.elegibleParaPdf
                      }
                    />
                  </div>
                }
              />
            </>
          ) : (
            <Card className={styles.container} styles={{ body: { padding: 0 } }}>
              <div className={styles.toolbar}>
                <div className={styles.toolbarLeft}>
                  <Tag color="blue" style={{ margin: 0, fontWeight: 600 }}>
                    {formatTituloTablaInforme(review.plantilla.tituloTabla)} · {review.items.length} ítems
                  </Tag>
                  {review.informes.length > 0 && (
                    <Segmented
                      className={styles.toolbarFilter}
                      value={listFilter}
                      onChange={(val) => setListFilter(val as 'TODOS' | 'ATENCION' | 'PENDIENTES')}
                      options={[
                        { label: `Todos (${review.informes.length})`, value: 'TODOS' },
                        { label: `Con ítems a observar (${countConObservacion})`, value: 'ATENCION' },
                        { label: `Pendientes de visado (${countPendientesVisado})`, value: 'PENDIENTES' },
                      ]}
                    />
                  )}
                </div>
                <Tag
                  color={
                    review.visados === review.totalInformes && review.totalInformes > 0
                      ? 'success'
                      : 'processing'
                  }
                  className={styles.reviewProgress}
                >
                  {review.visados} de {review.totalInformes} informes visados
                </Tag>
              </div>

              <div className={styles.content}>
                {review.informes.length === 0 ? (
                  <Empty description="No hay informes entregados en este curso" />
                ) : filteredInformes.length === 0 ? (
                  <Empty description="No hay alumnos en este filtro">
                    <Button size="small" onClick={() => setListFilter('TODOS')}>
                      Ver todos los alumnos
                    </Button>
                  </Empty>
                ) : (
                  <Row gutter={[12, 12]}>
                    {filteredInformes.map((inf, idx) => {
                      const hasTags = Boolean(
                        (review.plantilla.requiereDesempenoGeneral && inf.desempenoGeneralEtiqueta) ||
                        inf.semaforo ||
                        (inf.disonancias && inf.disonancias.length > 0) ||
                        !inf.completo ||
                        !inf.preparacionDocumental.completa,
                      );
                      const approvalState = inf.estado === 'VISADO'
                        ? 'VISADO'
                        : inf.completo
                          ? 'PENDIENTE'
                          : 'BLOQUEADO';

                      return (
                        <Col xs={24} md={12} key={inf.inscripcionId} className={styles.studentCol}>
                          <ReviewStudentCard
                            orderNumber={inf.numeroOrden ?? idx + 1}
                            studentName={inf.nombreCompleto}
                            tags={
                              hasTags ? (
                                <>
                                  {review.plantilla.requiereDesempenoGeneral && inf.desempenoGeneralEtiqueta && (
                                    <Tooltip title={`Desempeño general: ${inf.desempenoGeneralEtiqueta}`}>
                                      <span>
                                        <InformeTonePill
                                          tone={getGeneralPerformanceTone(inf.desempenoGeneralValor)}
                                          label={formatDesempenoGeneralShortLabel(
                                            inf.desempenoGeneralValor,
                                            inf.desempenoGeneralEtiqueta,
                                          )}
                                          compact
                                        />
                                      </span>
                                    </Tooltip>
                                  )}
                                  {inf.semaforo && (
                                    <SemaforoStudentPills semaforo={inf.semaforo} compact />
                                  )}
                                  <DisonanciaHintBadge disonancias={inf.disonancias} label="Sugerencia" />
                                  {!inf.completo && (
                                    <Tag color="error" className={styles.secondaryTag}>
                                      Incompleto ({inf.itemsRespondidos}/{inf.totalItems})
                                    </Tag>
                                  )}
                                  {!inf.preparacionDocumental.completa && (
                                    <Tag color="warning" className={styles.secondaryTag}>
                                      Faltan datos para PDF
                                    </Tag>
                                  )}
                                </>
                              ) : undefined
                            }
                            approvalState={approvalState}
                            blockedLabel="Sin visar"
                            blockedTooltip="Completá todos los ítems y el desempeño general antes de visar"
                            approvalLoading={busyApprovalInscripcionId === inf.inscripcionId}
                            approvalDisabled={approvalBusy && busyApprovalInscripcionId !== inf.inscripcionId}
                            entityLabel="informe"
                            revokeDescription="El informe volverá a quedar pendiente y su PDF dejará de estar habilitado."
                            onOpen={() => onSelectInscripcion(inf.inscripcionId)}
                            onApprove={() => executeApprovalChange(inf, true)}
                            onRevoke={() => executeApprovalChange(inf, false)}
                          />
                        </Col>
                      );
                    })}
                  </Row>
                )}

                {review.alumnosExcluidos && review.alumnosExcluidos.length > 0 && (
                  <div className={styles.excludedSection}>
                    <div className={styles.excludedHeader}>
                      <Text strong className={styles.excludedTitle}>
                        No incluidos en la nómina de este informe ({review.alumnosExcluidos.length})
                      </Text>
                      <Text type="secondary" className={styles.excludedCaption}>
                        No cuentan en los totales ni figuran en el enlace docente.
                      </Text>
                    </div>
                    <Row gutter={[12, 12]}>
                      {review.alumnosExcluidos.map((alumno) => (
                        <Col xs={24} md={12} key={alumno.inscripcionId} className={styles.studentCol}>
                          <div className={styles.excludedCard}>
                            <div className={styles.studentIdentity}>
                              <span className={styles.excludedOrderNumber}>
                                {alumno.numeroOrden ?? '•'}
                              </span>
                              <div className={styles.studentName}>
                                <Text className={styles.excludedNameText}>
                                  {alumno.nombreCompleto}
                                </Text>
                                <div className={styles.studentTags}>
                                  <Tag className={styles.secondaryTag}>No evaluable</Tag>
                                  {alumno.estadoAdministrativo === 'Baja' && (
                                    <Tag color="error" className={styles.secondaryTag}>
                                      Baja
                                    </Tag>
                                  )}
                                  {alumno.estadoAdministrativo === 'Libre' && (
                                    <Tag color="warning" className={styles.secondaryTag}>
                                      Libre
                                    </Tag>
                                  )}
                                </div>
                              </div>
                            </div>
                            <Button
                              size="small"
                              type="link"
                              onClick={() =>
                                navigate(
                                  `/app/alumnos?alumno=${encodeURIComponent(alumno.alumnoId)}&inscripcion=${encodeURIComponent(alumno.inscripcionId)}&seccion=evaluaciones`,
                                )
                              }
                            >
                              Ver en ficha
                            </Button>
                          </div>
                        </Col>
                      ))}
                    </Row>
                  </div>
                )}
              </div>
            </Card>
          )}

          <EditarDocenteInformeModal
            open={editingTeacherOpen}
            instanciaId={review.instancia.id}
            docenteNombreInicial={review.instancia.docenteNombre}
            docenteApellidoInicial={review.instancia.docenteApellido}
            expectedRevision={review.instancia.revision}
            onClose={() => setEditingTeacherOpen(false)}
            onSaved={() => void fetchReview(true)}
          />

          {batchModalOpen && (
            <React.Suspense fallback={null}>
              <BatchInformeModal
                instanciaId={review.instancia.id}
                scopeTitle={`${review.curso.nombre}${review.materia ? ` — ${formatMateriaNombreUI(review.materia.nombre)}` : ''}`}
                onClose={() => setBatchModalOpen(false)}
                onReview={(inscripcionId) => onSelectInscripcion(inscripcionId)}
              />
            </React.Suspense>
          )}
        </>
      )}
    </SectionLayout>
  );
};
