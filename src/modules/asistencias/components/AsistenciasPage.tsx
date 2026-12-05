import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Typography,
  Empty,
  theme,
  Space,
  Button,
  Alert,
  Card,
  App,
  Modal,
  Tag,
  Segmented,
} from 'antd';
import {
  CalendarOutlined,
  SettingOutlined,
  PrinterOutlined,
  ArrowLeftOutlined,
  RightOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  BottomToastScope,
  ContextBanner,
  CourseBadge,
  NavigationCard,
  NavigationCardGrid,
  RefreshSyncButton,
  SectionLayout,
  StatePanel,
} from '../../../shared/ui';
import { useAppStore } from '../../../store/appStore';
import { inscripcionService } from '../../inscripciones/services/inscripcion.service';
import type { Curso } from '../../inscripciones/models/inscripcion.model';
import { NOMBRES_MESES } from '../models/asistencia.model';
import type { RegistroMensualCompleto } from '../models/estadisticasAsistencia.model';
import { registroAsistenciaCursoService, MesNoConfiguradoError } from '../services/registroAsistenciaCurso.service';
import { calendarioMesService } from '../services/calendarioMes.service';
import { AperturaMesModal } from './AperturaMesModal';
import { CargaAsistenciaMatrix } from './CargaAsistenciaMatrix';
import { HojaRegistroA4Printable } from './HojaRegistroA4Printable';

export const AsistenciasPage = () => {
  const { message, modal } = App.useApp();
  const { cicloActual } = useAppStore();
  const [cursos, setCursos] = useState<Curso[]>([]);
  const [nivelSeleccionado, setNivelSeleccionado] = useState<'primario' | 'inicial'>('primario');
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const rutaSolicitada = searchParams.toString();
  const [rutaActual, setRutaActual] = useState(rutaSolicitada);
  const parametrosActuales = new URLSearchParams(rutaActual);
  const mesParametro = Number(parametrosActuales.get('mes'));
  const mesSeleccionado = mesParametro >= 2 && mesParametro <= 12 && Number.isInteger(mesParametro) ? mesParametro : 0;
  const cursoSeleccionadoId = mesSeleccionado ? parametrosActuales.get('curso') || '' : '';
  const [cargandoNavegacion, setCargandoNavegacion] = useState(true);
  const [errorNavegacion, setErrorNavegacion] = useState<string | null>(null);
  const [mesesConfigurados, setMesesConfigurados] = useState<number[]>([]);
  const [registroCompleto, setRegistroCompleto] = useState<RegistroMensualCompleto | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [mesSinConfigurar, setMesSinConfigurar] = useState(false);
  const solicitudRegistro = useRef(0);
  const [modalAperturaOpen, setModalAperturaOpen] = useState<boolean>(false);
  const [modalImpresionOpen, setModalImpresionOpen] = useState<boolean>(false);
  const [cambiosPendientes, setCambiosPendientes] = useState(false);

  useEffect(() => {
    if (rutaActual === rutaSolicitada) return;
    const timer = setTimeout(() => {
      if (!cambiosPendientes) {
        setRutaActual(rutaSolicitada);
        return;
      }
      modal.confirm({
        title: 'Hay cambios sin guardar',
        content: '¿Descartar los cambios y salir del registro?',
        okText: 'Descartar y salir',
        cancelText: 'Seguir editando',
        onOk: () => {
          setCambiosPendientes(false);
          setRutaActual(rutaSolicitada);
        },
        onCancel: () => setSearchParams(rutaActual, { replace: true }),
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [rutaActual, rutaSolicitada, cambiosPendientes, modal, setSearchParams]);

  const cargarMesesConfigurados = useCallback(async () => {
    if (!cicloActual) return;
    const records = await calendarioMesService.obtenerMesesPorCiclo(cicloActual.id);
    setMesesConfigurados(records.map((r) => r.mes).sort((a, b) => a - b));
  }, [cicloActual]);

  const isInicial = useCallback((c?: Curso | null) => {
    if (!c) return false;
    return c.nivelNombre.toLowerCase().includes('inicial') || /sala/i.test(c.nombre);
  }, []);

  const cursosPrimaria = useMemo(() => {
    const rawPrimaria = cursos.filter((c) => !isInicial(c));
    const agrupadosPorTurnoYNivel = new Map<string, Curso[]>();
    for (const c of rawPrimaria) {
      const clave = `${c.nivelId}__${c.turno}`;
      const grupo = agrupadosPorTurnoYNivel.get(clave) || [];
      grupo.push(c);
      agrupadosPorTurnoYNivel.set(clave, grupo);
    }

    const resultado: Curso[] = [];
    for (const [, grupo] of agrupadosPorTurnoYNivel) {
      const curso1 = grupo.find((c) => /^1[°º]?/i.test(c.nombre));
      const curso2 = grupo.find((c) => /^2[°º]?/i.test(c.nombre));

      if (curso1 && curso2) {
        resultado.push({
          ...curso1,
          id: curso1.id,
          nombre: '1°2° Multigrado',
          turno: curso1.turno,
          nivelNombre: curso1.nivelNombre,
          nivelId: curso1.nivelId,
        });
        for (const c of grupo) {
          if (c.id !== curso1.id && c.id !== curso2.id) {
            resultado.push(c);
          }
        }
      } else {
        resultado.push(...grupo);
      }
    }

    return resultado.sort(
      (a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }) || a.turno.localeCompare(b.turno, 'es')
    );
  }, [cursos, isInicial]);

  const cursosInicial = cursos
    .filter((c) => isInicial(c))
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre, 'es'));

  const cursoSeleccionado = useMemo(() => {
    const cursoDirecto = cursos.find((c) => c.id === cursoSeleccionadoId);
    if (!cursoDirecto) return undefined;
    const enPrimaria = cursosPrimaria.find((c) => c.id === cursoSeleccionadoId);
    if (enPrimaria) return enPrimaria;
    if (/^2[°º]?/i.test(cursoDirecto.nombre)) {
      const multigradoHermano = cursosPrimaria.find(
        (c) => c.nivelId === cursoDirecto.nivelId && c.turno === cursoDirecto.turno && c.nombre === '1°2° Multigrado'
      );
      if (multigradoHermano) return multigradoHermano;
    }
    return cursoDirecto;
  }, [cursos, cursosPrimaria, cursoSeleccionadoId]);
  const esCursoInicialSeleccionado = isInicial(cursoSeleccionado);

  const cargarNavegacion = useCallback(async () => {
    if (!cicloActual) return;
    setCargandoNavegacion(true);
    setErrorNavegacion(null);
    try {
      const [todosLosCursos] = await Promise.all([inscripcionService.getCursos(), cargarMesesConfigurados()]);
      setCursos(todosLosCursos);
    } catch {
      setErrorNavegacion('No se pudieron cargar los meses y cursos.');
    } finally {
      setCargandoNavegacion(false);
    }
  }, [cicloActual, cargarMesesConfigurados]);

  useEffect(() => {
    const timer = setTimeout(() => void cargarNavegacion(), 0);
    return () => clearTimeout(timer);
  }, [cargarNavegacion]);

  useEffect(() => {
    if (!cambiosPendientes) return;
    const advertirSalida = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', advertirSalida);
    return () => window.removeEventListener('beforeunload', advertirSalida);
  }, [cambiosPendientes]);

  const cargarRegistro = useCallback(async (): Promise<RegistroMensualCompleto | null> => {
    const solicitud = ++solicitudRegistro.current;
    if (!cursoSeleccionadoId || !cicloActual || esCursoInicialSeleccionado) {
      setLoading(false);
      setRegistroCompleto(null);
      setErrorCarga(null);
      return null;
    }

    setLoading(true);
    setErrorCarga(null);
    setMesSinConfigurar(false);
    setRegistroCompleto(null);
    try {
      const data = await registroAsistenciaCursoService.obtenerHojaAsistenciaCompleta(
        cursoSeleccionadoId,
        cicloActual.id,
        mesSeleccionado
      );
      if (solicitud !== solicitudRegistro.current) return null;
      setRegistroCompleto(data);
      return data;
    } catch (err: unknown) {
      if (solicitud !== solicitudRegistro.current) return null;
      setRegistroCompleto(null);
      setMesSinConfigurar(err instanceof MesNoConfiguradoError);
      const msg = err instanceof Error ? err.message : 'Error desconocido al cargar asistencias.';
      setErrorCarga(msg);
      return null;
    } finally {
      if (solicitud === solicitudRegistro.current) setLoading(false);
    }
  }, [cursoSeleccionadoId, cicloActual, mesSeleccionado, esCursoInicialSeleccionado]);

  const abrirImpresion = async () => {
    if (cambiosPendientes || esCursoInicialSeleccionado) return;
    const data = await cargarRegistro();
    if (!data) return;

    if (data.resumenVisado && !data.resumenVisado.completo) {
      const faltantes = data.resumenVisado.totalAlumnosEvaluables - data.resumenVisado.alumnosVisados;
      const periodoNum = data.resumenVisado.numeroPeriodo;
      const periodoNombre = data.resumenVisado.nombrePeriodo;

      modal.confirm({
        title: 'Calificaciones pendientes de visado',
        content: (
          <Space direction="vertical" size="small" style={{ width: '100%' }}>
            <Typography.Text>
              En este mes de entrega ({nombreMes} · {periodoNombre}), hay{' '}
              <strong>
                {faltantes} de {data.resumenVisado.totalAlumnosEvaluables} alumnos
              </strong>{' '}
              cuyas calificaciones aún no fueron visadas por Dirección en el módulo de Boletines.
            </Typography.Text>
            <Typography.Text type="secondary">
              En la hoja oficial A4, los casilleros de materias de los alumnos no visados se imprimirán en blanco.
            </Typography.Text>
          </Space>
        ),
        okText: 'Continuar e imprimir',
        cancelText: 'Cancelar',
        footer: (_, { OkBtn, CancelBtn }) => (
          <Space wrap style={{ marginTop: 16 }}>
            <Button
              onClick={() => {
                Modal.destroyAll();
                navigate(`/app/boletines?periodo=${periodoNum}`);
              }}
            >
              Ir a visar a Boletines
            </Button>
            <CancelBtn />
            <OkBtn />
          </Space>
        ),
        onOk: () => {
          setModalImpresionOpen(true);
        },
      });
      return;
    }

    setModalImpresionOpen(true);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void cargarRegistro();
    }, 0);
    return () => {
      clearTimeout(timer);
      solicitudRegistro.current += 1;
    };
  }, [cursoSeleccionadoId, cicloActual, mesSeleccionado, cargarRegistro]);

  const handleMesGuardado = (mes: number) => {
    setSearchParams(cursoSeleccionadoId && mes === mesSeleccionado ? { mes: String(mes), curso: cursoSeleccionadoId } : { mes: String(mes) });
    void cargarMesesConfigurados().catch(() => message.error('No se pudo actualizar la lista de meses.'));
    if (mes === mesSeleccionado) void cargarRegistro();
  };

  const mesesBase = [
    { value: 2, label: 'Febrero' },
    { value: 3, label: 'Marzo' },
    { value: 4, label: 'Abril' },
    { value: 5, label: 'Mayo' },
    { value: 6, label: 'Junio' },
    { value: 7, label: 'Julio' },
    { value: 8, label: 'Agosto' },
    { value: 9, label: 'Septiembre' },
    { value: 10, label: 'Octubre' },
    { value: 11, label: 'Noviembre' },
    { value: 12, label: 'Diciembre' },
  ];

  const mesAbierto = mesesConfigurados.includes(mesSeleccionado);
  const nombreMes = mesesBase.find((m) => m.value === mesSeleccionado)?.label;

  return (
    <SectionLayout
      title={cursoSeleccionadoId ? `${nombreMes} · ${registroCompleto?.curso?.nombre || cursoSeleccionado?.nombre || 'Registro'}` : mesSeleccionado ? `${nombreMes} ${cicloActual?.ano || ''}` : 'Registros de Asistencia'}
      icon={<CalendarOutlined />}
      actions={
        <Space wrap>
          {mesSeleccionado > 0 && <Button aria-label={cursoSeleccionadoId ? 'Cursos' : 'Meses'} icon={<ArrowLeftOutlined />} disabled={cambiosPendientes || loading}
            onClick={() => setSearchParams(cursoSeleccionadoId ? { mes: String(mesSeleccionado) } : {})}>
            {cursoSeleccionadoId ? 'Cursos' : 'Meses'}</Button>}
          {cursoSeleccionadoId && !esCursoInicialSeleccionado && <>
            <Button icon={<PrinterOutlined />} disabled={!registroCompleto || cambiosPendientes || loading}
              onClick={() => void abrirImpresion()}>Imprimir A4</Button>
            <RefreshSyncButton
              disabled={cambiosPendientes || loading}
              loading={loading}
              tooltip="Actualizar registro"
              onClick={() => void cargarRegistro()}
            />
          </>}
          {mesSeleccionado > 0 && <Button aria-label={mesAbierto ? 'Calendario' : 'Abrir mes'} type={mesAbierto ? 'default' : 'primary'} icon={<SettingOutlined />}
            disabled={cambiosPendientes || loading || cargandoNavegacion || !!errorNavegacion}
            onClick={() => setModalAperturaOpen(true)}>{mesAbierto ? 'Calendario' : 'Abrir mes'}</Button>}
        </Space>
      }
    >
      {!cicloActual && <StatePanel variant="empty" description="Seleccioná un ciclo lectivo" />}
      {cicloActual && cargandoNavegacion && <StatePanel variant="loading" description="Cargando meses..." />}
      {errorNavegacion && <Alert type="error" showIcon title={errorNavegacion}
        action={<Button onClick={() => void cargarNavegacion()}>Reintentar</Button>} />}
      {cicloActual && !cargandoNavegacion && !errorNavegacion && !mesSeleccionado && <>
        <NavigationCardGrid>
          {mesesBase.map(({ value, label }) => {
            const abierto = mesesConfigurados.includes(value);
            return <NavigationCard
              key={value}
              title={label}
              marker={<CalendarOutlined />}
              status={{ label: abierto ? 'Abierto' : 'Sin abrir', color: abierto ? 'success' : 'default',
                icon: abierto ? <CheckCircleOutlined /> : undefined }}
              onClick={() => setSearchParams({ mes: String(value) })}
            />;
          })}
        </NavigationCardGrid>
      </>}
      {cicloActual && !cargandoNavegacion && !errorNavegacion && mesSeleccionado > 0 && !cursoSeleccionadoId && (
        <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
          <ContextBanner
            icon={<CalendarOutlined />}
            title={`${nombreMes} ${cicloActual?.ano || ''}`}
            subtitle="Selección de curso para registro mensual"
            extra={
              <Space size={10} wrap>
                <Tag color={mesAbierto ? 'success' : 'default'}>
                  {mesAbierto ? 'Mes abierto' : 'Sin abrir'}
                </Tag>
                <Segmented<'primario' | 'inicial'>
                  aria-label="Filtrar cursos por nivel"
                  value={nivelSeleccionado}
                  onChange={setNivelSeleccionado}
                  options={[
                    { value: 'primario', label: 'Nivel Primario' },
                    { value: 'inicial', label: 'Nivel Inicial' },
                  ]}
                />
              </Space>
            }
          />
          {!mesAbierto && <Alert type="info" showIcon title="Abrí el mes para cargar los registros." />}

          {nivelSeleccionado === 'primario' && (
            <Card size="small" style={{ maxWidth: 680 }}>
              {cursosPrimaria.length === 0 ? (
                <Empty description="No hay cursos de primaria" />
              ) : (
                cursosPrimaria.map((curso, index) => (
                  <div
                    key={curso.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 16,
                      padding: '12px 8px',
                      borderBottom: index < cursosPrimaria.length - 1 ? `1px solid ${token.colorBorderSecondary}` : undefined,
                    }}
                  >
                    <Space size={10} wrap>
                      <CourseBadge courseName={curso.nombre} levelName={curso.nivelNombre} format="raw" />
                      <Typography.Text type="secondary">{curso.turno}</Typography.Text>
                    </Space>
                    <Button
                      disabled={!mesAbierto}
                      icon={<RightOutlined />}
                      iconPlacement="end"
                      aria-label={`Ver registro de ${curso.nombre}`}
                      onClick={() => setSearchParams({ mes: String(mesSeleccionado), curso: curso.id })}
                    >
                      Ver registro
                    </Button>
                  </div>
                ))
              )}
            </Card>
          )}

          {nivelSeleccionado === 'inicial' && (
            <Space orientation="vertical" size="middle" style={{ width: '100%', maxWidth: 680 }}>
              <Alert
                type="info"
                showIcon
                title="Seguimiento de Asistencia · Nivel Inicial"
                description="Las salas de Nivel Inicial incorporan un formato de registro mensual diferenciado (asistencia diaria por sala y planilla oficial adaptada sin asignaturas de primaria). El módulo de emisión para salas se habilitará en la Fase 2."
              />
              <Card size="small">
                {cursosInicial.length === 0 ? (
                  <Empty description="No hay salas de inicial" />
                ) : (
                  cursosInicial.map((curso, index) => (
                    <div
                      key={curso.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 16,
                        padding: '12px 8px',
                        borderBottom: index < cursosInicial.length - 1 ? `1px solid ${token.colorBorderSecondary}` : undefined,
                      }}
                    >
                      <Space size={10} wrap>
                        <CourseBadge courseName={curso.nombre} levelName={curso.nivelNombre} format="raw" />
                        <Typography.Text type="secondary">{curso.turno}</Typography.Text>
                      </Space>
                      <Tag color="processing">En adaptación (Fase 2)</Tag>
                    </div>
                  ))
                )}
              </Card>
            </Space>
          )}
        </Space>
      )}

      {cursoSeleccionadoId && esCursoInicialSeleccionado && (
        <Card style={{ maxWidth: 650, margin: '24px auto', textAlign: 'center' }}>
          <Space orientation="vertical" size="middle" align="center" style={{ width: '100%' }}>
            <CalendarOutlined style={{ fontSize: 44, color: token.colorPrimary }} />
            <Typography.Title level={4} style={{ margin: 0 }}>
              Registro de Asistencia · {cursoSeleccionado?.nombre}
            </Typography.Title>
            <CourseBadge courseName={cursoSeleccionado?.nombre} levelName={cursoSeleccionado?.nivelNombre} format="raw" />
            <Alert
              type="info"
              showIcon
              style={{ textAlign: 'left' }}
              title="Formato adaptado de sala en desarrollo (Fase 2)"
              description="Las salas de Nivel Inicial incorporan un seguimiento mensual propio, adaptado a novedades de sala y con una grilla de seguimiento institucional sin materias curriculares de primaria. La visualización de matriz y emisión de hoja A4 adaptada se habilitará en la próxima etapa."
            />
            <Button
              type="primary"
              onClick={() => setSearchParams({ mes: String(mesSeleccionado) })}
            >
              Volver a cursos
            </Button>
          </Space>
        </Card>
      )}

      {cursoSeleccionadoId && loading && (
        <StatePanel variant="loading" description="Cargando registro mensual..." />
      )}

      {cursoSeleccionadoId && !loading && errorCarga && !mesSinConfigurar && (
        <Alert type="error" showIcon title="No se pudo cargar el registro" description={errorCarga}
          action={<Button onClick={() => void cargarRegistro()}>Reintentar</Button>} />
      )}

      {cursoSeleccionadoId && !loading && errorCarga && mesSinConfigurar && (
        <Alert type="warning" showIcon title="Abrí el mes desde Calendario para cargar este registro." />
      )}

      {cursoSeleccionadoId && !loading && !errorCarga && registroCompleto && (
        <BottomToastScope>
          <CargaAsistenciaMatrix
            key={`${registroCompleto.curso.id}_${registroCompleto.mesCalendario.id}`}
            registro={registroCompleto}
            onRecargar={() => void cargarRegistro()}
            onCambiosPendientes={setCambiosPendientes}
          />
        </BottomToastScope>
      )}

      {cicloActual && (
        <AperturaMesModal
          open={modalAperturaOpen}
          onClose={() => setModalAperturaOpen(false)}
          cicloId={cicloActual.id}
          ano={cicloActual.ano}
          mes={mesSeleccionado}
          onMesGuardado={handleMesGuardado}
        />
      )}

      <Modal
        open={modalImpresionOpen}
        onCancel={() => setModalImpresionOpen(false)}
        width="95vw"
        style={{ top: 16, maxWidth: 1300 }}
        styles={{
          body: {
            padding: 0,
            background: '#525659',
            maxHeight: 'calc(88vh - 110px)',
            overflow: 'auto',
          },
        }}
        title={
          <Space wrap>
            <PrinterOutlined />
            <span>Registro Oficial Mensual A4</span>
            {registroCompleto && (
              <Tag color="blue">
                {registroCompleto.curso.nombre} - {NOMBRES_MESES[registroCompleto.mesCalendario.mes]} {registroCompleto.mesCalendario.ano}
              </Tag>
            )}
            {registroCompleto?.resumenVisado && (
              <Tag color={registroCompleto.resumenVisado.completo ? 'success' : 'warning'}>
                {registroCompleto.resumenVisado.nombrePeriodo}: {registroCompleto.resumenVisado.alumnosVisados}/{registroCompleto.resumenVisado.totalAlumnosEvaluables} visados
              </Tag>
            )}
          </Space>
        }
        footer={[
          <Button key="cerrar" onClick={() => setModalImpresionOpen(false)}>
            Cerrar
          </Button>,
          <Button
            key="imprimir"
            type="primary"
            icon={<PrinterOutlined />}
            onClick={() => window.print()}
          >
            Imprimir / Guardar PDF Oficial
          </Button>,
        ]}
        destroyOnHidden
      >
        {registroCompleto?.resumenVisado && !registroCompleto.resumenVisado.completo && (
          <Alert
            type="warning"
            showIcon
            banner
            message={`Calificaciones no visadas: ${registroCompleto.resumenVisado.totalAlumnosEvaluables - registroCompleto.resumenVisado.alumnosVisados} alumnos figuran con calificaciones en blanco por falta de visado directivo.`}
          />
        )}
        {registroCompleto && <HojaRegistroA4Printable registro={registroCompleto} />}
      </Modal>
    </SectionLayout>
  );
};
