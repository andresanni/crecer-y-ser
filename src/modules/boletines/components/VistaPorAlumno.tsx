import ui from '../../../shared/styles/ui.module.css';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Alert,
  Card,
  Select,
  Button,
  Typography,
  Space,
  Tag,
  App,
  Switch,
  InputNumber,
  Input,
  type InputRef,
  Row,
  Col,
  Empty,
  Spin,
  Tooltip,
  Divider,
  Progress,
  Drawer,
  Segmented,
  Popover,
} from 'antd';
import {
  SaveOutlined,
  BookOutlined,
  BulbOutlined,
  LeftOutlined,
  RightOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  UserOutlined,
  SafetyCertificateOutlined,
  LockOutlined,
  TrophyOutlined,
  DashboardOutlined,
  ArrowRightOutlined,
  DownOutlined,
  SearchOutlined,
  SendOutlined,
  EditOutlined,
  CloseOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import {
  GradebookRevisionConflictError,
  GradebookSaveOutcomeUnknownError,
  staffGradebookDataSource,
} from '../services/gradebookDataSource.service';
import {
  TeacherAccessDeniedError,
  TeacherRosterChangedError,
  TeacherSubmissionIncompleteError,
} from '../services/accesoDocente.service';
import {
  esMateriaConducta,
  evaluateMateriaAverageCoherence,
  evaluateMateriaPpiChange,
  formatCalificacionBoletinShortLabel,
  isNoCorrespondeEscalaEtiqueta,
  type CursoMateria,
  type Periodo,
  type ValorEscala,
  type CriterioEvaluacion,
  type AlumnoInscriptoRow,
  type ProgresoAlumnoDetalle,
  type ProgresoCursoResumen,
  type EstadoProgresoAlumno,
} from '../models/boletin.model';
import type { GradebookAccessPolicy } from '../models/gradebookAccess.model';
import type { GradebookHistoricalTerm } from '../models/gradebookDataSource.model';
import styles from './VistaPorAlumno.module.css';
import { ObservacionPpiSelector } from './ObservacionPpiSelector';
import { parsePpiObservationGrades } from '../utils/observacionPpi';

const criterioFieldKey = (cursoMateriaId: string, criterioId: string) => (
  `criterio:${cursoMateriaId}:${criterioId}`
);

const calificacionGeneralFieldKey = (cursoMateriaId: string) => (
  `general:${cursoMateriaId}`
);

interface VistaPorAlumnoProps {
  periodoId: string;
  cursoNombre?: string;
  alumnos: AlumnoInscriptoRow[];
  cursoMaterias: CursoMateria[];
  valoresEscala: ValorEscala[];
  periodo: Periodo | undefined;
  access: GradebookAccessPolicy;
  readOnly?: boolean;
  workflowRevision?: number;
  onSaveSuccess?: (revision?: number) => void;
  onRevisionObserved?: (revision: number) => void;
  initialInscripcionId?: string;
  onStudentChange?: (inscripcionId: string) => void;
  studentNavigationDisabled?: boolean;
  reviewControls?: React.ReactNode;
  onPendingChangesChange?: (hasChanges: boolean) => void;
}

interface MateriaAlumnoState {
  evaluacionMateriaId?: string;
  ppi: boolean;
  calificacionGeneralId: string | null;
  criteriosValores: Record<string, string>;
  isModified?: boolean;
}

interface AsistenciaAlumnoState {
  cierreId?: string;
  asistencias: number;
  inasistencias: number;
  llegadasTarde: number;
  observaciones: string;
  sintesisConceptualId: string;
  isModified?: boolean;
}

interface ApoyoInclusionState {
  promocionoConAcompanamiento: string;
  poseeApoyos: string;
  cualesApoyos: string;
  isModified?: boolean;
}

export const VistaPorAlumno: React.FC<VistaPorAlumnoProps> = ({
  periodoId,
  cursoNombre,
  alumnos,
  cursoMaterias,
  valoresEscala,
  periodo,
  access,
  readOnly = false,
  workflowRevision,
  onSaveSuccess,
  onRevisionObserved,
  initialInscripcionId,
  onStudentChange,
  studentNavigationDisabled = false,
  reviewControls,
  onPendingChangesChange,
}) => {
  const { message, modal } = App.useApp();
  const dataSource = access.dataSource || staffGradebookDataSource;
  const [editingMateriaId, setEditingMateriaId] = useState<string | null>(null);
  const [editingSection, setEditingSection] = useState<'support' | 'closure' | null>(null);
  const [editingGradeField, setEditingGradeField] = useState<string | null>(null);
  const [loadedRevision, setLoadedRevision] = useState<number | undefined>(workflowRevision);
  const [revisionConflict, setRevisionConflict] = useState(false);
  const [saveOutcomeUnknown, setSaveOutcomeUnknown] = useState(false);
  const workflowRevisionRef = useRef(workflowRevision);
  useEffect(() => {
    workflowRevisionRef.current = workflowRevision;
  }, [workflowRevision]);


  const gradeColor = '#0369a1';
  const valoresEscalaDesc = useMemo(
    () => [...valoresEscala].sort((a, b) => b.pesoNumerico - a.pesoNumerico || b.ordenVisual - a.ordenVisual),
    [valoresEscala],
  );
  const valoresEscalaSintesis = useMemo(
    () => valoresEscalaDesc.filter((v) => !isNoCorrespondeEscalaEtiqueta(v.etiqueta)),
    [valoresEscalaDesc],
  );
  const resolvedCursoNombre = cursoNombre || cursoMaterias[0]?.cursoNombre || '';
  const valoresEscalaById = useMemo(
    () => new Map(valoresEscala.map((v) => [v.id, v])),
    [valoresEscala],
  );
  const isNumericScale = useMemo(
    () => valoresEscala.some((v) => /(10|[1-9])$/.test(v.etiqueta.trim())),
    [valoresEscala],
  );

  const getClassNameForValor = useCallback((valorId?: string | null) => {
    if (!valorId) return 'cys-grade-select';
    const val = valoresEscala.find((v) => v.id === valorId);
    if (!val) return 'cys-grade-select';
    return 'cys-grade-select cys-grade-alcanzado';
  }, [valoresEscala]);


  const [requestedInscripcionId, setSelectedInscripcionId] = useState<string | null>(
    initialInscripcionId || null,
  );
  const selectedInscripcionId = alumnos.some((alumno) => alumno.inscripcionId === requestedInscripcionId)
    ? requestedInscripcionId
    : alumnos[0]?.inscripcionId ?? null;


  const [criteriosMap, setCriteriosMap] = useState<Record<string, CriterioEvaluacion[]>>({});
  const [loadingCriterios, setLoadingCriterios] = useState<boolean>(false);


  const [materiasState, setMateriasState] = useState<Record<string, MateriaAlumnoState>>({});
  const [historialBimestres, setHistorialBimestres] = useState<GradebookHistoricalTerm[]>([]);

  const [asistenciaState, setAsistenciaState] = useState<AsistenciaAlumnoState>({
    asistencias: 0,
    inasistencias: 0,
    llegadasTarde: 0,
    observaciones: '',
    sintesisConceptualId: '',
    isModified: false,
  });
  const [ppiObsEnabled, setPpiObsEnabled] = useState(false);
  const [ppiObsGrades, setPpiObsGrades] = useState<number[]>([]);

  const [bimestreApoyos, setBimestreApoyos] = useState(1);
  const [supportNeedsConfirmation, setSupportNeedsConfirmation] = useState(false);
  const [apoyoState, setApoyoState] = useState<ApoyoInclusionState>({
    promocionoConAcompanamiento: '-',
    poseeApoyos: '-',
    cualesApoyos: '',
    isModified: false,
  });


  const [progresoMap, setProgresoMap] = useState<Record<string, ProgresoAlumnoDetalle>>({});
  const [progresoResumen, setProgresoResumen] = useState<ProgresoCursoResumen>({
    totalAlumnos: alumnos.length,
    completadosCount: 0,
    enProgresoCount: 0,
    sinIniciarCount: alumnos.length,
    porcentajeGlobal: 0,
  });
  const [drawerResumenOpen, setDrawerResumenOpen] = useState<boolean>(false);
  const [filtroDrawer, setFiltroDrawer] = useState<'TODOS' | 'PENDIENTES' | 'COMPLETOS'>('TODOS');


  const [stickySelectorOpen, setStickySelectorOpen] = useState<boolean>(false);
  const [studentSearchQuery, setStudentSearchQuery] = useState<string>('');
  const [hintsPopoverOpen, setHintsPopoverOpen] = useState<boolean>(false);
  const [highlightedMateriaId, setHighlightedMateriaId] = useState<string | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const studentBannerRef = useRef<HTMLDivElement>(null);
  const studentSearchInputRef = useRef<InputRef>(null);

  useEffect(() => {
    if (!stickySelectorOpen) return;
    if (typeof window !== 'undefined' && !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      return;
    }
    const frameId = window.requestAnimationFrame(() => {
      studentSearchInputRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [stickySelectorOpen]);

  useEffect(() => () => {
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
  }, []);

  const scrollToMateria = useCallback((cursoMateriaId: string) => {
    setHintsPopoverOpen(false);
    const target = document.getElementById(`materia-card-${cursoMateriaId}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMateriaId(cursoMateriaId);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => setHighlightedMateriaId(null), 1800);
    }
  }, []);

  const searchedAlumnos = useMemo(() => {
    if (!studentSearchQuery.trim()) return alumnos;
    const q = studentSearchQuery.toLowerCase().trim();
    return alumnos.filter((a) => {
      const matchName = a.nombreCompleto.toLowerCase().includes(q);
      const matchOrder = a.numeroOrden ? String(a.numeroOrden).includes(q) : false;
      return matchName || matchOrder;
    });
  }, [alumnos, studentSearchQuery]);


  const [loadingEvaluaciones, setLoadingEvaluaciones] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [submittingPeriod, setSubmittingPeriod] = useState<boolean>(false);


  useEffect(() => {
    const loadCriterios = async () => {
      if (cursoMaterias.length === 0) return;
      try {
        setLoadingCriterios(true);
        const cmIds = cursoMaterias.map((cm) => cm.id);
        const map = await dataSource.getCriterios(cmIds);
        setCriteriosMap(map);
      } catch (err) {
        console.error(err);
        message.error('Error al cargar criterios de las materias');
      } finally {
        setLoadingCriterios(false);
      }
    };
    void loadCriterios();
  }, [cursoMaterias, dataSource, message]);


  useEffect(() => {
    let active = true;
    const loadProgreso = async () => {
      if (alumnos.length === 0 || cursoMaterias.length === 0 || !periodoId) return;
      try {
        const { alumnosProgreso, resumen } = await dataSource.getProgreso(
          alumnos,
          cursoMaterias,
          criteriosMap,
          periodoId
        );
        if (active) {
          setProgresoMap(alumnosProgreso);
          setProgresoResumen(resumen);
        }
      } catch (err) {
        console.error('Error al calcular progreso del curso:', err);
      }
    };
    void loadProgreso();
    return () => {
      active = false;
    };
  }, [alumnos, cursoMaterias, criteriosMap, periodoId, dataSource, workflowRevision]);


  const [alumnoRevision, setAlumnoRevision] = useState(0);
  const [loadedStudentId, setLoadedStudentId] = useState<string | null>(null);
  const loadAlumnoData = useCallback(() => setAlumnoRevision((value) => value + 1), []);
  const hasChanges = useMemo(() => {
    const matsModified = Object.values(materiasState).some((m) => m.isModified);
    const closureModified = access.canEditPeriodClosure && asistenciaState.isModified;
    const supportModified = access.canEditStudentSupport && Boolean(apoyoState.isModified);
    return matsModified || closureModified || supportModified;
  }, [access.canEditPeriodClosure, access.canEditStudentSupport, materiasState, asistenciaState, apoyoState]);
  useEffect(() => {
    onPendingChangesChange?.(hasChanges);
  }, [hasChanges, onPendingChangesChange]);
  const refreshRevision = hasChanges || editingMateriaId || editingSection ? loadedRevision : workflowRevision;
  const alumnoRequestKey = [selectedInscripcionId, periodoId, alumnoRevision, refreshRevision].join(':');
  const [alumnoResult, setAlumnoResult] = useState({ key: '', failed: false });
  const alumnoDataReady = alumnoResult.key === alumnoRequestKey && !alumnoResult.failed && !loadingEvaluaciones;
  const showingPreviousSnapshot = !alumnoDataReady && loadedStudentId === selectedInscripcionId;
  useEffect(() => {
    let active = true;
    const fetchAlumnoData = async () => {
      if (!selectedInscripcionId || !periodoId) return;

      try {
        setLoadingEvaluaciones(true);


        const currentAlumno = alumnos.find((alumno) => alumno.inscripcionId === selectedInscripcionId);
        if (!currentAlumno) return;
        const snapshot = await dataSource.getAlumno(currentAlumno, periodoId);
        if (access.mode === 'staff' && snapshot.revision === undefined) {
          throw new Error('La lectura institucional no informó su revisión.');
        }
        const evalMap = snapshot.materias;

        const newMateriasState: Record<string, MateriaAlumnoState> = {};
        for (const cm of cursoMaterias) {
          const ev = evalMap[cm.id];
          newMateriasState[cm.id] = {
            evaluacionMateriaId: ev?.evaluacionMateriaId,
            ppi: ev?.ppi ?? false,
            calificacionGeneralId: ev?.calificacionGeneralId ?? null,
            criteriosValores: ev?.criteriosValores ? { ...ev.criteriosValores } : {},
            isModified: false,
          };
        }


        const cierre = snapshot.cierre;
        if (!active) return;
        setMateriasState(newMateriasState);
        setHistorialBimestres(snapshot.historialBimestres || []);
        setEditingGradeField(null);
        const obsTexto = cierre?.observaciones || '';
        const parsedPpiGrades = parsePpiObservationGrades(obsTexto);
        setPpiObsEnabled(Boolean(parsedPpiGrades));
        setPpiObsGrades(parsedPpiGrades || []);
        setAsistenciaState({
          cierreId: cierre?.id,
          asistencias: cierre?.asistencias ?? 0,
          inasistencias: cierre?.inasistencias ?? 0,
          llegadasTarde: cierre?.llegadasTarde ?? 0,
          observaciones: obsTexto,
          sintesisConceptualId: cierre?.sintesisConceptualId || '',
          isModified: false,
        });


        const curAlu = alumnos.find((a) => a.inscripcionId === selectedInscripcionId);
        const apoyos = snapshot.apoyos;
        const primerBimestreEvaluable = snapshot.bimestreApoyos ?? 1;
        setBimestreApoyos(primerBimestreEvaluable);
        const poseeApoyos = apoyos?.poseeApoyos || curAlu?.poseeApoyos || '-';
        setSupportNeedsConfirmation(periodo?.numeroPeriodo === primerBimestreEvaluable && poseeApoyos === '-');
        setApoyoState({
          promocionoConAcompanamiento: 'NO',
          poseeApoyos: periodo?.numeroPeriodo === primerBimestreEvaluable && poseeApoyos === '-'
            ? 'NO'
            : poseeApoyos,
          cualesApoyos: apoyos?.cualesApoyos || curAlu?.cualesApoyos || '',
          isModified: false,
        });
        setLoadedRevision(snapshot.revision ?? workflowRevisionRef.current);
        if (snapshot.revision !== undefined) onRevisionObserved?.(snapshot.revision);
        setRevisionConflict(false);
        setSaveOutcomeUnknown(false);
        setLoadedStudentId(selectedInscripcionId);
        setAlumnoResult({ key: alumnoRequestKey, failed: false });
      } catch (err) {
        if (!active) return;
        console.error(err);
        if (err instanceof TeacherRosterChangedError) {
          access.onRosterChanged?.('Dirección actualizó la nómina de alumnos del curso. Se recargó la lista actualizada.');
          return;
        }
        if (err instanceof TeacherAccessDeniedError) access.onAccessDenied?.();
        setAlumnoResult({ key: alumnoRequestKey, failed: true });
        message.error('Error al cargar la libreta del alumno');
      } finally {
        if (active) setLoadingEvaluaciones(false);
      }
    };
    void fetchAlumnoData();
    return () => { active = false; };
  }, [selectedInscripcionId, periodoId, cursoMaterias, alumnos, message, alumnoRevision, alumnoRequestKey, dataSource, access, periodo?.numeroPeriodo, onRevisionObserved]);


  const handleCriterioChange = (
    cursoMateriaId: string,
    criterioId: string,
    valorEscalaId: string | null
  ) => {
    setMateriasState((prev) => {
      const mat = prev[cursoMateriaId] || {
        ppi: false,
        calificacionGeneralId: null,
        criteriosValores: {},
      };
      const newCrit = { ...mat.criteriosValores };
      if (valorEscalaId) {
        newCrit[criterioId] = valorEscalaId;
      } else {
        delete newCrit[criterioId];
      }
      return {
        ...prev,
        [cursoMateriaId]: {
          ...mat,
          criteriosValores: newCrit,
          isModified: true,
        },
      };
    });
  };

  const handlePpiChange = (cursoMateriaId: string, ppi: boolean) => {
    setMateriasState((prev) => {
      const mat = prev[cursoMateriaId] || {
        ppi: false,
        calificacionGeneralId: null,
        criteriosValores: {},
      };
      return {
        ...prev,
        [cursoMateriaId]: {
          ...mat,
          ppi,
          isModified: true,
        },
      };
    });
  };

  const handleCalificacionGeneralChange = (
    cursoMateriaId: string,
    calificacionGeneralId: string | null
  ) => {
    setMateriasState((prev) => {
      const mat = prev[cursoMateriaId] || {
        ppi: false,
        calificacionGeneralId: null,
        criteriosValores: {},
      };
      return {
        ...prev,
        [cursoMateriaId]: {
          ...mat,
          calificacionGeneralId,
          isModified: true,
        },
      };
    });
  };

  const handleAsistenciaChange = (
    field: 'asistencias' | 'inasistencias' | 'llegadasTarde' | 'observaciones' | 'sintesisConceptualId',
    val: number | string
  ) => {
    setAsistenciaState((prev) => ({
      ...prev,
      [field]: val,
      isModified: true,
    }));
  };

  const handlePpiObservationChange = (next: { enabled: boolean; grades: number[]; text: string }) => {
    setPpiObsEnabled(next.enabled);
    setPpiObsGrades(next.grades);
    setAsistenciaState((prev) => ({
      ...prev,
      observaciones: next.text,
      isModified: true,
    }));
  };

  const isBimestreApoyos = periodo?.numeroPeriodo === bimestreApoyos;
  const isCuartoBimestre = periodo?.numeroPeriodo === 4;

  const handleApoyoChange = (
    field: 'poseeApoyos' | 'cualesApoyos',
    val: string
  ) => {
    if (!isBimestreApoyos) return;

    setApoyoState((prev) => {
      const next = { ...prev, [field]: val, isModified: true };
      if (field === 'poseeApoyos' && val !== 'SI') {
        next.cualesApoyos = '';
      }
      return next;
    });
  };


  const hasRevisionConflict = revisionConflict || Boolean(
    workflowRevision !== undefined
      && loadedRevision !== undefined
      && workflowRevision !== loadedRevision
      && (hasChanges || editingMateriaId || editingSection),
  );

  const handleSave = async () => {
    if (
      hasRevisionConflict
      || saveOutcomeUnknown
      || (readOnly && !editingMateriaId && !editingSection)
      || !selectedInscripcionId
      || !periodoId
      || !alumnoDataReady
    ) return;

    if (
      isBimestreApoyos
      && apoyoState.poseeApoyos === 'SI'
      && !apoyoState.cualesApoyos.trim()
    ) {
      message.warning('Detallá cuáles son los apoyos antes de guardar.');
      return;
    }

    if (access.mode === 'magic-link' && ppiObsEnabled && ppiObsGrades.length === 0) {
      message.warning('Seleccioná al menos un grado en la observación PPI o desactivá la opción.');
      return;
    }

    if (
      isCuartoBimestre
      && asistenciaState.isModified
      && !asistenciaState.sintesisConceptualId
    ) {
      message.warning('Seleccioná la Síntesis Conceptual antes de guardar el cierre.');
      return;
    }

    const incompleteMateria = cursoMaterias.find((cm) => {
      const mat = materiasState[cm.id];
      if (!mat?.isModified) return false;
      const criteriosCompletos = (criteriosMap[cm.id] || []).every(
        (criterio) => Boolean(mat.criteriosValores[criterio.id]),
      );
      const calificacionGeneralCompleta = esMateriaConducta(cm.materiaNombre)
        || Boolean(mat.calificacionGeneralId);
      return !criteriosCompletos || !calificacionGeneralCompleta;
    });

    if (incompleteMateria) {
      message.warning(`Completá todas las calificaciones obligatorias de ${incompleteMateria.materiaNombre} antes de guardar.`);
      return;
    }

    try {
      setSaving(true);
      const materias = cursoMaterias.flatMap((cm) => {
        const mat = materiasState[cm.id];
        if (!mat?.isModified) return [];
        return [{
          cursoMateriaId: cm.id,
          ppi: mat.ppi,
          calificacionGeneralId: mat.calificacionGeneralId || '',
          criterios: Object.entries(mat.criteriosValores).map(([criterioId, valorEscalaId]) => ({
            criterioId,
            valorEscalaId,
          })),
        }];
      });
      const cierre = access.canEditPeriodClosure
        && (isCuartoBimestre
          ? Boolean(asistenciaState.sintesisConceptualId)
            && (access.mode === 'magic-link' || asistenciaState.isModified)
          : (access.mode === 'magic-link' || asistenciaState.isModified))
        ? (isCuartoBimestre
          ? {
            observaciones: asistenciaState.observaciones,
            sintesisConceptualId: asistenciaState.sintesisConceptualId,
          }
          : {
            asistencias: asistenciaState.asistencias,
            inasistencias: asistenciaState.inasistencias,
            llegadasTarde: asistenciaState.llegadasTarde,
            observaciones: asistenciaState.observaciones,
          })
        : undefined;
      const shouldPersistSupportDefaults = access.mode === 'magic-link' && isBimestreApoyos;
      const apoyos = access.canEditStudentSupport
        && (apoyoState.isModified || shouldPersistSupportDefaults)
        ? {
          promocionoConAcompanamiento: 'NO',
          poseeApoyos: apoyoState.poseeApoyos,
          cualesApoyos: apoyoState.cualesApoyos,
        }
        : undefined;
      const result = await dataSource.saveAlumno({
        inscripcionId: selectedInscripcionId,
        periodoId,
        expectedRevision: loadedRevision,
        materias,
        cierre,
        apoyos,
      });
      setLoadedRevision(result.revision ?? workflowRevision);
      setRevisionConflict(false);
      setSaveOutcomeUnknown(false);

      if (apoyos) {
        setSupportNeedsConfirmation(false);
        const curAlu = alumnos.find((a) => a.inscripcionId === selectedInscripcionId);
        if (curAlu) {
          curAlu.promocionoConAcompanamiento = apoyoState.promocionoConAcompanamiento;
          curAlu.poseeApoyos = apoyoState.poseeApoyos;
          curAlu.cualesApoyos = apoyoState.cualesApoyos;
        }

        setApoyoState((prev) => ({ ...prev, isModified: false }));
      }


      const curInscId = selectedInscripcionId;
      const curAlu = alumnos.find((a) => a.inscripcionId === curInscId);

      let matCompletadas = 0;
      const materiasDetalle = cursoMaterias.map((cm) => {
        const mat = materiasState[cm.id];
        const esConducta = esMateriaConducta(cm.materiaNombre);
        const critsTotal = (criteriosMap[cm.id] || []).length;
        const criteriosEvaluados = Object.keys(mat?.criteriosValores || {}).length;
        const hasCalGral = Boolean(mat?.calificacionGeneralId);
        const hasAllCrits = critsTotal === 0 || criteriosEvaluados >= critsTotal;
        const completada = esConducta ? hasAllCrits : (hasCalGral && hasAllCrits);

        if (completada) {
          matCompletadas++;
        }

        return {
          cursoMateriaId: cm.id,
          materiaNombre: cm.materiaNombre,
          completada,
          ppi: mat?.ppi ?? false,
          calificacionGeneralId: mat?.calificacionGeneralId || null,
          criteriosEvaluados,
          criteriosTotal: critsTotal,
        };
      });

      const totalMats = cursoMaterias.length;
      const tieneAsist = isCuartoBimestre
        ? Boolean(asistenciaState.sintesisConceptualId)
        : Boolean(asistenciaState.cierreId || cierre);
      const porc = totalMats > 0 ? Math.round((matCompletadas / totalMats) * 100) : 0;
      const nuevoEstado: EstadoProgresoAlumno =
        matCompletadas === totalMats && tieneAsist
          ? 'COMPLETO'
          : matCompletadas > 0 || tieneAsist
          ? 'EN_PROGRESO'
          : 'SIN_INICIAR';

      setProgresoMap((prev) => {
        const nextMap = {
          ...prev,
          [curInscId]: {
            inscripcionId: curInscId,
            alumnoId: curAlu?.alumnoId || '',
            numeroOrden: curAlu?.numeroOrden ?? null,
            nombreCompleto: curAlu?.nombreCompleto || '',
            totalMaterias: totalMats,
            materiasCompletadas: matCompletadas,
            tieneAsistencia: tieneAsist,
            porcentaje: porc,
            estado: nuevoEstado,
            materiasDetalle,
          },
        };


        let compCount = 0;
        let progCount = 0;
        let sinCount = 0;
        let sumPorc = 0;
        for (const a of alumnos) {
          const p = nextMap[a.inscripcionId];
          if (p?.estado === 'COMPLETO') compCount++;
          else if (p?.estado === 'EN_PROGRESO') progCount++;
          else sinCount++;
          sumPorc += p?.porcentaje || 0;
        }

        setProgresoResumen({
          totalAlumnos: alumnos.length,
          completadosCount: compCount,
          enProgresoCount: progCount,
          sinIniciarCount: sinCount,
          porcentajeGlobal: alumnos.length > 0 ? Math.round(sumPorc / alumnos.length) : 0,
        });

        return nextMap;
      });

      message.success('Los cambios del estudiante se guardaron correctamente');


      setMateriasState((prev) => {
        const next: Record<string, MateriaAlumnoState> = {};
        for (const [k, v] of Object.entries(prev)) {
          next[k] = { ...v, isModified: false };
        }
        return next;
      });
      setAsistenciaState((prev) => ({ ...prev, isModified: false }));
      setEditingGradeField(null);
      if (readOnly) {
        setEditingMateriaId(null);
        setEditingSection(null);
      }
      onSaveSuccess?.(result.revision);
    } catch (err) {
      console.error(err);
      if (err instanceof TeacherRosterChangedError) {
        access.onRosterChanged?.('Dirección actualizó la nómina de alumnos del curso. Se recargó la lista actualizada.');
      } else if (err instanceof TeacherAccessDeniedError) {
        message.error('El acceso ya no está vigente. No se guardaron cambios.');
        access.onAccessDenied?.();
      } else if (err instanceof GradebookRevisionConflictError) {
        setRevisionConflict(true);
        onSaveSuccess?.(err.currentRevision);
        message.warning('Otra sesión actualizó esta planilla. No se guardó ningún cambio.');
      } else if (err instanceof GradebookSaveOutcomeUnknownError) {
        setSaveOutcomeUnknown(true);
        message.warning('No se pudo confirmar el resultado. Comprobá la versión actual antes de continuar.');
      } else {
        message.error('Error al guardar datos del estudiante');
      }
    } finally {
      setSaving(false);
    }
  };

  const periodIsComplete = progresoResumen.totalAlumnos > 0
    && progresoResumen.completadosCount === progresoResumen.totalAlumnos;

  const handleSubmitPeriod = () => {
    if (!dataSource.submitPeriod || !access.canSubmitPeriod) return;
    if (hasChanges) {
      message.warning('Guardá los cambios pendientes de este alumno antes de enviar el bimestre.');
      return;
    }
    if (!periodIsComplete) {
      setDrawerResumenOpen(true);
      message.warning('Completá todos los alumnos antes de enviar el bimestre.');
      return;
    }

    modal.confirm({
      title: '¿Enviar el bimestre completo?',
      icon: <SendOutlined />,
      content: 'Se cerrará el acceso docente y el equipo directivo tomará el control de la revisión y las correcciones.',
      okText: 'Enviar bimestre',
      cancelText: 'Seguir revisando',
      onOk: async () => {
        try {
          setSubmittingPeriod(true);
          const result = await dataSource.submitPeriod!();
          message.success('El bimestre fue enviado al equipo directivo.');
          access.onPeriodSubmitted?.(result);
        } catch (error) {
          if (error instanceof TeacherSubmissionIncompleteError) {
            const localIds = new Set(alumnos.map((a) => a.inscripcionId));
            const hasNewStudents = error.detail.pendientes.some((p) => !localIds.has(p.inscripcionId));
            if (hasNewStudents && access.onRosterChanged) {
              access.onRosterChanged('Dirección incorporó nuevos alumnos al curso. Se actualizó la lista para que puedas completarlos.');
              return;
            }
            const count = error.detail.pendientes.length;
            message.warning(`La revisión del servidor encontró ${count} ${count === 1 ? 'alumno pendiente' : 'alumnos pendientes'}.`);
            setDrawerResumenOpen(true);
            return;
          }
          if (error instanceof TeacherAccessDeniedError) {
            message.error('El acceso ya no está vigente.');
            access.onAccessDenied?.();
            return;
          }
          console.error(error);
          message.error('No se pudo enviar el bimestre. Intentá nuevamente.');
          throw error;
        } finally {
          setSubmittingPeriod(false);
        }
      },
    });
  };


  const currentIndex = alumnos.findIndex((a) => a.inscripcionId === selectedInscripcionId);
  const currentAlumno = alumnos[currentIndex];
  const isFirst = currentIndex <= 0;
  const isLast = currentIndex >= alumnos.length - 1;

  const navigateToStudent = (newIndex: number) => {
    if (studentNavigationDisabled || newIndex < 0 || newIndex >= alumnos.length) return;
    const targetStudent = alumnos[newIndex];
    const selectStudent = () => {
      setEditingMateriaId(null);
      setEditingSection(null);
      setSaveOutcomeUnknown(false);
      if (onStudentChange) {
        onStudentChange(targetStudent.inscripcionId);
      } else {
        setSelectedInscripcionId(targetStudent.inscripcionId);
      }
    };

    if (hasChanges) {
      modal.confirm({
        title: '¿Desea cambiar de alumno sin guardar?',
        content: 'Tiene modificaciones pendientes que se perderán si no las guarda.',
        okText: 'Cambiar sin guardar',
        okType: 'danger',
        cancelText: 'Permanecer aquí',
        onOk: selectStudent,
      });
    } else {
      selectStudent();
    }
  };

  const handleDiscardMateria = (isModified: boolean) => {
    const discard = () => {
      setEditingMateriaId(null);
      if (isModified) loadAlumnoData();
    };

    if (!isModified) {
      discard();
      return;
    }

    modal.confirm({
      title: '¿Descartar los cambios de esta materia?',
      content: 'La materia volverá a mostrar las calificaciones guardadas.',
      okText: 'Descartar cambios',
      cancelText: 'Continuar editando',
      okButtonProps: { danger: true },
      onOk: discard,
    });
  };

  const handleDiscardSection = (
    section: 'support' | 'closure',
    isModified: boolean,
  ) => {
    const discard = () => {
      setEditingSection(null);
      if (isModified) loadAlumnoData();
    };

    if (!isModified) {
      discard();
      return;
    }

    modal.confirm({
      title: section === 'support'
        ? '¿Descartar los cambios de integración escolar?'
        : '¿Descartar los cambios del cierre?',
      content: 'La sección volverá a mostrar los datos guardados.',
      okText: 'Descartar cambios',
      cancelText: 'Continuar editando',
      okButtonProps: { danger: true },
      onOk: discard,
    });
  };

  const handlePrevStudent = () => navigateToStudent(currentIndex - 1);
  const handleNextStudent = () => navigateToStudent(currentIndex + 1);


  const stats = useMemo(() => {
    let completedCount = 0;
    for (const cm of cursoMaterias) {
      const mat = materiasState[cm.id];
      const crits = criteriosMap[cm.id] || [];
      if (!mat) continue;

      const esConducta = esMateriaConducta(cm.materiaNombre);
      const hasAllCrit =
        crits.length > 0 &&
        crits.every((c) => Boolean(mat.criteriosValores[c.id]));
      const hasCalGral = Boolean(mat.calificacionGeneralId);

      const isCompleted = esConducta ? hasAllCrit : (hasAllCrit && hasCalGral);
      if (isCompleted) {
        completedCount++;
      }
    }

    const total = cursoMaterias.length;
    const percent = total > 0 ? Math.round((completedCount / total) * 100) : 0;
    return { completedCount, total, percent };
  }, [cursoMaterias, materiasState, criteriosMap]);

  const studentSuggestions = useMemo(() => {
    if (!readOnly) return [];
    const list: Array<{ cursoMateriaId: string; materiaNombre: string; detalles: string[]; count: number }> = [];
    for (const cm of cursoMaterias) {
      const mat = materiasState[cm.id];
      if (!mat) continue;
      const detalles: string[] = [];
      const prom = evaluateMateriaAverageCoherence(
        cm.id,
        cm.materiaNombre,
        mat.calificacionGeneralId,
        mat.criteriosValores,
        valoresEscala,
      );
      if (prom) {
        const sugShort = prom.calificacionSugeridaEtiqueta
          ? formatCalificacionBoletinShortLabel(prom.calificacionSugeridaEtiqueta)
          : prom.promedioNumerico.toLocaleString('es-AR');
        detalles.push(`Prom. ${sugShort}`);
      }
      const ppiChange = evaluateMateriaPpiChange(
        cm.id,
        cm.materiaNombre,
        mat.ppi,
        historialBimestres,
      );
      if (ppiChange) {
        detalles.push(
          `PPI B${ppiChange.bimestreAnterior}: ${ppiChange.ppiAnterior ? 'Sí' : 'No'} → ${ppiChange.ppiActual ? 'Sí' : 'No'}`,
        );
      }
      if (detalles.length > 0) {
        list.push({
          cursoMateriaId: cm.id,
          materiaNombre: cm.materiaNombre,
          detalles,
          count: detalles.length,
        });
      }
    }
    return list;
  }, [cursoMaterias, historialBimestres, materiasState, readOnly, valoresEscala]);

  const totalStudentSuggestions = useMemo(
    () => studentSuggestions.reduce((acc, item) => acc + item.count, 0),
    [studentSuggestions],
  );

  const studentIdentity = currentAlumno ? (
    <div
      className={`${styles.studentIdentity} ${access.mode === 'magic-link' ? styles.studentIdentityInteractive : ''}`}
    >
      <div className={styles.studentNumber}>
        {currentAlumno.numeroOrden || <UserOutlined />}
      </div>
      <div className={styles.studentDetails}>
        <div className={ui.tightRow}>
          <Typography.Text strong ellipsis className={styles.studentName}>
            {currentAlumno.nombreCompleto}
          </Typography.Text>
          {readOnly && studentSuggestions.length === 1 && (
            <Tooltip
              title={`${studentSuggestions[0].materiaNombre} · ${studentSuggestions[0].detalles.join(' · ')}`}
            >
              <button
                type="button"
                className={styles.studentHintButton}
                onClick={() => scrollToMateria(studentSuggestions[0].cursoMateriaId)}
                aria-label={`Sugerencia en ${studentSuggestions[0].materiaNombre}`}
              >
                <BulbOutlined />
                {totalStudentSuggestions > 1 && <span>{totalStudentSuggestions}</span>}
              </button>
            </Tooltip>
          )}
          {readOnly && studentSuggestions.length > 1 && (
            <Popover
              open={hintsPopoverOpen}
              onOpenChange={setHintsPopoverOpen}
              trigger="click"
              placement="bottom"
              getPopupContainer={() => studentBannerRef.current ?? document.body}
              content={
                <div className={styles.studentHintPopoverList}>
                  {studentSuggestions.map((item) => (
                    <button
                      key={item.cursoMateriaId}
                      type="button"
                      className={styles.studentHintPopoverItem}
                      onClick={() => scrollToMateria(item.cursoMateriaId)}
                    >
                      <Typography.Text strong style={{ fontSize: 12.5 }}>
                        {item.materiaNombre}
                      </Typography.Text>
                      <span className={styles.studentHintPopoverDetail}>
                        {item.detalles.join(' · ')}
                      </span>
                    </button>
                  ))}
                </div>
              }
            >
              <Tooltip title={`${totalStudentSuggestions} sugerencias`}>
                <button
                  type="button"
                  className={styles.studentHintButton}
                  aria-label={`${totalStudentSuggestions} sugerencias`}
                >
                  <BulbOutlined />
                  <span>{totalStudentSuggestions}</span>
                </button>
              </Tooltip>
            </Popover>
          )}
          {access.mode === 'magic-link' && (
            <DownOutlined style={{ fontSize: 11, color: 'var(--cys-color-primary-text)', flexShrink: 0 }} />
          )}
        </div>
        {access.mode === 'magic-link' && <div className={ui.inlineControls}>
          <Tag
            color={stats.percent === 100 ? 'green' : 'blue'}
            style={{ fontWeight: 700, margin: 0, fontSize: 10.5, padding: '1px 6px' }}
          >
            {stats.completedCount}/{stats.total} materias ({stats.percent}%)
          </Tag>
          <Progress
            percent={stats.percent}
            showInfo={false}
            strokeColor={stats.percent === 100 ? '#10b981' : '#2563eb'}
            size="small"
            className={styles.studentProgressBar}
            style={{ width: 110, margin: 0 }}
          />
        </div>}
      </div>
    </div>
  ) : null;


  const alumnosDrawerFiltrados = useMemo(() => {
    if (filtroDrawer === 'TODOS') return alumnos;
    return alumnos.filter((a) => {
      const prog = progresoMap[a.inscripcionId];
      const isCompleto = prog?.estado === 'COMPLETO';
      if (filtroDrawer === 'COMPLETOS') return isCompleto;
      if (filtroDrawer === 'PENDIENTES') return !isCompleto;
      return true;
    });
  }, [alumnos, progresoMap, filtroDrawer]);

  if (alumnos.length === 0) {
    return <Empty description="No hay alumnos inscriptos en este curso." />;
  }

  if (!alumnoDataReady && !showingPreviousSnapshot) {
    const failed = alumnoResult.key === alumnoRequestKey && alumnoResult.failed;
    return (
      <Card>
        {failed ? (
          <Alert
            type="error"
            showIcon
            title="No se pudo cargar la libreta del alumno"
            description="Reintentá la carga para continuar con la evaluación."
            action={<Button onClick={loadAlumnoData}>Reintentar</Button>}
          />
        ) : (
          <div className={ui.loadingPanel}>
            <Spin />
            <Typography.Text type="secondary">Cargando la libreta del alumno…</Typography.Text>
          </div>
        )}
      </Card>
    );
  }

  return (
    <>
    {showingPreviousSnapshot && (
      <span role="status" className={styles.visuallyHidden}>
        {alumnoResult.key === alumnoRequestKey && alumnoResult.failed
          ? 'No se pudo actualizar la libreta. Reintentá la lectura.'
          : 'Actualizando la libreta del alumno.'}
      </span>
    )}
    {showingPreviousSnapshot && alumnoResult.key === alumnoRequestKey && alumnoResult.failed && (
      <Alert
        type="error"
        showIcon
        title="No se pudo actualizar la libreta"
        description="Los datos anteriores siguen visibles. Reintentá la lectura antes de continuar."
        action={<Button onClick={loadAlumnoData}>Reintentar</Button>}
      />
    )}
    <div className={ui.page} aria-busy={showingPreviousSnapshot} inert={showingPreviousSnapshot}>
      {(hasRevisionConflict || saveOutcomeUnknown) && (
        <Alert
          type="warning"
          showIcon
          title={saveOutcomeUnknown ? 'No se pudo confirmar el guardado' : 'Esta planilla cambió en otra sesión'}
          description={saveOutcomeUnknown
            ? 'Los cambios permanecen en pantalla, pero es necesario comprobar el estado confirmado antes de volver a guardar.'
            : 'Tus cambios locales no se sobrescribieron ni se guardaron. Cargá la versión actual antes de continuar.'}
          action={(
            <Button
              onClick={() => {
                setEditingMateriaId(null);
                setEditingSection(null);
                setRevisionConflict(false);
                setSaveOutcomeUnknown(false);
                loadAlumnoData();
              }}
            >
              {saveOutcomeUnknown ? 'Comprobar estado actual' : 'Cargar versión actual'}
            </Button>
          )}
        />
      )}
      { }
      {currentAlumno && (
        <div
          ref={studentBannerRef}
          className={`${ui.operationalContent} ${styles.studentBanner}`}
        >
          { }
          <div className={styles.studentNavigation}>
            {showingPreviousSnapshot && (
              <Typography.Text type="secondary" className={styles.studentRefreshStatus}>
                {alumnoResult.key === alumnoRequestKey && alumnoResult.failed
                  ? 'Actualización pendiente'
                  : 'Actualizando libreta…'}
              </Typography.Text>
            )}
            <Tooltip title="Alumno anterior">
              <Button
                type="text"
                icon={<LeftOutlined style={{ fontSize: 11 }} />}
                onClick={handlePrevStudent}
                disabled={isFirst || studentNavigationDisabled}
                style={{ borderRadius: 8, fontSize: 11.5, fontWeight: 600, color: 'var(--cys-color-text-description)' }}
              >
                Anterior
              </Button>
            </Tooltip>
            {access.mode === 'magic-link' ? (
              <Popover
              open={stickySelectorOpen}
              onOpenChange={setStickySelectorOpen}
              trigger="click"
              placement="bottom"
              getPopupContainer={() => studentBannerRef.current ?? document.body}
              overlayStyle={{ width: 340, maxWidth: 'calc(100vw - 20px)' }}
              content={
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '4px 0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 6, borderBottom: "1px solid var(--cys-color-border-secondary)" }}>
                  <Typography.Text strong style={{ fontSize: 13, color: 'var(--cys-color-text)' }}>
                    Seleccionar Alumno
                  </Typography.Text>
                  <Typography.Text type="secondary" className={ui.smallText}>
                    {alumnos.length} estudiantes
                  </Typography.Text>
                </div>

                <Input
                  ref={studentSearchInputRef}
                  prefix={<SearchOutlined style={{ color: 'var(--cys-color-text-secondary)' }} />}
                  placeholder="Buscar por apellido o N° de orden..."
                  value={studentSearchQuery}
                  onChange={(e) => setStudentSearchQuery(e.target.value)}
                  allowClear
                  size="small"
                  style={{ borderRadius: 8 }}
                />

                <div
                  style={{
                    maxHeight: 280,
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    paddingRight: 2,
                  }}
                >
                  {searchedAlumnos.length === 0 ? (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No se encontraron alumnos" />
                  ) : (
                    searchedAlumnos.map((alu) => {
                      const isSelected = alu.inscripcionId === selectedInscripcionId;
                      const prog = progresoMap[alu.inscripcionId];
                      const estado = prog?.estado || 'SIN_INICIAR';
                      const porcentaje = prog?.porcentaje ?? 0;

                      const isCompleto = estado === 'COMPLETO';
                      const isProgreso = estado === 'EN_PROGRESO';

                      return (
                        <div
                          key={alu.inscripcionId}
                          onClick={() => {
                            const idx = alumnos.findIndex((a) => a.inscripcionId === alu.inscripcionId);
                            if (idx !== -1) navigateToStudent(idx);
                            setStickySelectorOpen(false);
                            setStudentSearchQuery('');
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '8px 10px',
                            borderRadius: 8,
                            cursor: 'pointer',
                            background: isSelected ? "var(--cys-color-primary-bg)" : 'transparent',
                            border: isSelected ? "1px solid var(--cys-color-primary-border)" : '1px solid transparent',
                            transition: 'all 0.15s ease',
                          }}
                          onMouseEnter={(e) => {
                            if (!isSelected) e.currentTarget.style.background = '#f8fafc';
                          }}
                          onMouseLeave={(e) => {
                            if (!isSelected) e.currentTarget.style.background = 'transparent';
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            <span
                              style={{
                                width: 22,
                                height: 22,
                                borderRadius: 6,
                                background: isSelected ? '#2563eb' : "var(--cys-color-fill-tertiary)",
                                color: isSelected ? '#ffffff' : "var(--cys-color-text-description)",
                                fontWeight: 700,
                                fontSize: 11,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {alu.numeroOrden || '•'}
                            </span>
                            <Typography.Text
                              strong={isSelected}
                              style={{
                                fontSize: 12.5,
                                color: isSelected ? "var(--cys-color-primary-text)" : "var(--cys-color-text)",
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {alu.nombreCompleto}
                            </Typography.Text>
                          </div>

                          <Tag
                            color={isCompleto ? 'success' : isProgreso ? 'warning' : 'default'}
                            style={{ margin: 0, fontSize: 10.5, fontWeight: 600, borderRadius: 6 }}
                          >
                            {isCompleto ? '✓ 100%' : `${porcentaje}%`}
                          </Tag>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            }
            >
              {studentIdentity}
            </Popover>
            ) : studentIdentity}
            <Tooltip title="Alumno siguiente">
              <Button
                type="text"
                onClick={handleNextStudent}
                disabled={isLast || studentNavigationDisabled}
                style={{ borderRadius: 8, fontSize: 11.5, fontWeight: 600, color: 'var(--cys-color-text-description)' }}
              >
                Siguiente <RightOutlined style={{ fontSize: 11 }} />
              </Button>
            </Tooltip>
          </div>

          <div className={styles.studentActions}>
            {reviewControls}
            {access.mode === 'magic-link' && (
              <Button
                icon={<DashboardOutlined className={ui.primary} />}
                onClick={() => setDrawerResumenOpen(true)}
                style={{ borderRadius: 8, fontWeight: 600 }}
              >
                Guía del Curso
              </Button>
            )}
            {access.canSubmitPeriod && (
              <Button
                type="primary"
                icon={<SendOutlined />}
                onClick={handleSubmitPeriod}
                loading={submittingPeriod}
                disabled={!periodIsComplete || hasChanges}
                style={{ borderRadius: 8, fontWeight: 600 }}
              >
                Enviar bimestre
              </Button>
            )}
          </div>
        </div>
      )}
      { }
      {access.canEditStudentSupport && (
        <div id="integracion-escolar" className={ui.operationalContent}>
          <Card
            className={`${styles.evaluationCard} ${apoyoState.isModified ? styles.evaluationCardModified : ''}`}
            styles={{ body: { padding: '16px 20px' } }}
          >
        <div className={styles.evaluationHeader}>
          <div className={styles.evaluationHeading}>
            <span className={styles.evaluationNumber}><SafetyCertificateOutlined /></span>
            <Typography.Text strong className={styles.evaluationTitle}>
              Apoyos e Integración Escolar
            </Typography.Text>
            <Tag className={styles.evaluationMetaTag}>Trayectoria anual</Tag>
          </div>
          {readOnly && isBimestreApoyos && (
            editingSection === 'support' ? (
              <Space size={6} className={styles.evaluationActions}>
                <Button
                  size="small"
                  icon={<CloseOutlined />}
                  disabled={saving}
                  onClick={() => handleDiscardSection('support', Boolean(apoyoState.isModified))}
                >
                  Descartar
                </Button>
                <Button
                  type="primary"
                  size="small"
                  icon={<SaveOutlined />}
                  loading={saving}
                  disabled={!apoyoState.isModified || hasRevisionConflict || saveOutcomeUnknown}
                  onClick={() => void handleSave()}
                >
                  Guardar
                </Button>
              </Space>
            ) : (
              <Tooltip title={editingMateriaId || editingSection ? 'Guardá o descartá la sección que estás editando.' : 'Editar integración escolar'}>
                <Button
                  size="small"
                  icon={<EditOutlined />}
                  disabled={Boolean(editingMateriaId || editingSection)}
                  onClick={() => {
                    setEditingSection('support');
                    if (supportNeedsConfirmation) setApoyoState(current => ({ ...current, isModified: true }));
                  }}
                >
                  Editar
                </Button>
              </Tooltip>
            )
          )}
        </div>
        <Divider className={styles.evaluationDivider} />

        <Row gutter={[16, 14]}>
          <Col xs={24}>
            <div
              style={{
                background: isBimestreApoyos ? 'var(--cys-color-success-bg)' : "var(--cys-color-fill-quaternary)",
                border: isBimestreApoyos ? '1px solid #86efac' : "1px solid var(--cys-color-border-secondary)",
                borderRadius: 10,
                padding: '10px 14px',
                height: '100%',
                opacity: isBimestreApoyos ? 1 : 0.75,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                <Space size={4}>
                  {!isBimestreApoyos && <LockOutlined style={{ color: 'var(--cys-color-text-secondary)', fontSize: 12 }} />}
                  <Typography.Text strong style={{ fontSize: 12.5, color: isBimestreApoyos ? "var(--cys-color-success-text)" : "var(--cys-color-text-description)" }}>
                    Dispositivos de Apoyo / Acompañamiento
                  </Typography.Text>
                </Space>
                <Tag
                  style={{
                    fontSize: 10.5,
                    borderRadius: 6,
                    margin: 0,
                    fontWeight: 700,
                    padding: '1px 8px',
                    background: isBimestreApoyos ? 'rgba(34, 197, 94, 0.12)' : "var(--cys-color-fill-tertiary)",
                    color: isBimestreApoyos ? "var(--cys-color-success-text)" : "var(--cys-color-text-secondary)",
                    border: isBimestreApoyos ? '1px solid rgba(34, 197, 94, 0.3)' : "1px solid var(--cys-color-border)",
                  }}
                >
                  {bimestreApoyos}° BIMESTRE
                </Tag>
              </div>

              <Row gutter={[12, 10]} align="middle">
                <Col xs={24} sm={10}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <Typography.Text style={{ fontSize: 11.5, color: isBimestreApoyos ? "var(--cys-color-text-description)" : "var(--cys-color-text-secondary)", fontWeight: 600 }}>
                      ¿Posee apoyos?
                    </Typography.Text>
                    <Tooltip title={!isBimestreApoyos ? `Los dispositivos de apoyo se establecen en el primer bimestre evaluable del alumno (${bimestreApoyos}°).` : undefined}>
                      <div>
                        {readOnly && (editingSection !== 'support' || !isBimestreApoyos) ? (
                          <Typography.Text strong>
                            {apoyoState.poseeApoyos === 'SI' ? 'Sí' : apoyoState.poseeApoyos === 'NO' ? 'No' : 'Sin especificar'}
                          </Typography.Text>
                        ) : (
                          <Select
                            value={apoyoState.poseeApoyos}
                            onChange={(val) => handleApoyoChange('poseeApoyos', val)}
                            size="middle"
                            disabled={!isBimestreApoyos}
                            className={ui.fullWidth}
                            options={[
                              { value: 'SI', label: 'Sí' },
                              { value: 'NO', label: 'No' },
                              ...(!isBimestreApoyos
                                ? [{ value: '-', label: 'Sin especificar (—)' }]
                                : []),
                            ]}
                          />
                        )}
                      </div>
                    </Tooltip>
                  </div>
                </Col>

                <Col xs={24} sm={14}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <Typography.Text
                      style={{
                        fontSize: 11.5,
                        color: isBimestreApoyos && apoyoState.poseeApoyos === 'SI' ? "var(--cys-color-text-description)" : "var(--cys-color-text-secondary)",
                        fontWeight: 600,
                      }}
                    >
                      ¿Cuáles? {isBimestreApoyos && apoyoState.poseeApoyos === 'SI' && <span style={{ color: '#ef4444' }}>*</span>}
                    </Typography.Text>
                    {readOnly && (editingSection !== 'support' || !isBimestreApoyos) ? (
                      <Typography.Text strong>
                        {apoyoState.poseeApoyos === 'SI' ? apoyoState.cualesApoyos || 'Sin detalle' : 'No corresponde'}
                      </Typography.Text>
                    ) : (
                      <Input
                        size="middle"
                        placeholder={
                          !isBimestreApoyos
                            ? apoyoState.cualesApoyos || (apoyoState.poseeApoyos === 'NO' ? 'Sin apoyos' : 'Sin especificar')
                            : apoyoState.poseeApoyos === 'SI'
                            ? 'Detallar apoyos (ej: DIL, MAI, etc.)...'
                            : 'Sin apoyos'
                        }
                        disabled={!isBimestreApoyos || apoyoState.poseeApoyos !== 'SI'}
                        value={apoyoState.poseeApoyos === 'SI' ? apoyoState.cualesApoyos : ''}
                        onChange={(e) => handleApoyoChange('cualesApoyos', e.target.value)}
                        maxLength={150}
                      />
                    )}
                  </div>
                </Col>
              </Row>
            </div>
          </Col>
        </Row>
          </Card>
        </div>
      )}

      { }
      {(loadingEvaluaciones && !showingPreviousSnapshot) || loadingCriterios ? (
        <Card className={ui.loadingPanel}>
          <Spin description="Cargando materias del estudiante..." />
        </Card>
      ) : cursoMaterias.length === 0 ? (
        <Card className={ui.emptyPanel}>
          <Empty description="No hay materias asignadas a este curso." />
        </Card>
      ) : (
        <div className={ui.operationalContent} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {cursoMaterias.map((cm, matIdx) => {
            const mat = materiasState[cm.id] || {
              ppi: false,
              calificacionGeneralId: null,
              criteriosValores: {},
            };
            const crits = criteriosMap[cm.id] || [];
            const esConducta = esMateriaConducta(cm.materiaNombre);
            const isEditingMateria = editingMateriaId === cm.id;
            const isMateriaReadOnly = readOnly && !isEditingMateria;
            const anotherEditorIsActive = Boolean(
              (editingMateriaId && !isEditingMateria) || editingSection,
            );

            const isMateriaComplete =
              crits.length > 0 &&
              crits.every((c) => Boolean(mat.criteriosValores[c.id])) &&
              (esConducta || Boolean(mat.calificacionGeneralId));

            const promedioSugerencia = readOnly
              ? evaluateMateriaAverageCoherence(
                cm.id,
                cm.materiaNombre,
                mat.calificacionGeneralId,
                mat.criteriosValores,
                valoresEscala,
              )
              : null;

            const ppiSugerencia = readOnly
              ? evaluateMateriaPpiChange(
                cm.id,
                cm.materiaNombre,
                mat.ppi,
                historialBimestres,
              )
              : null;

            const renderHistoryChips = (
              resolveValorId: (term: GradebookHistoricalTerm) => string | null | undefined,
            ) => {
              if (historialBimestres.length === 0) return null;
              const chips: Array<{ bimestre: number; periodoNombre: string; etiqueta: string; shortLabel: string }> = [];
              for (const term of historialBimestres) {
                const vId = resolveValorId(term);
                if (!vId) continue;
                const vRec = valoresEscalaById.get(vId);
                if (!vRec) continue;
                chips.push({
                  bimestre: term.bimestre,
                  periodoNombre: term.periodoNombre,
                  etiqueta: vRec.etiqueta,
                  shortLabel: formatCalificacionBoletinShortLabel(vRec.etiqueta),
                });
              }
              if (chips.length === 0) return null;
              return (
                <span className={`${styles.historyChipsGroup} notranslate`} translate="no">
                  {chips.map((chip) => (
                    <Tooltip key={chip.bimestre} title={`${chip.periodoNombre}: ${chip.etiqueta}`}>
                      <span className={`${styles.historyChip} notranslate`} translate="no">
                        <span className={styles.historyTerm}>B{chip.bimestre}</span>
                        <span className={styles.historyGrade}>{chip.shortLabel}</span>
                      </span>
                    </Tooltip>
                  ))}
                </span>
              );
            };

            const renderPpiHistoryChips = () => {
              if (historialBimestres.length === 0) return null;
              const chips: Array<{ bimestre: number; periodoNombre: string; ppi: boolean }> = [];
              for (const term of historialBimestres) {
                const priorMat = term.materias[cm.id];
                if (!priorMat) continue;
                chips.push({
                  bimestre: term.bimestre,
                  periodoNombre: term.periodoNombre,
                  ppi: Boolean(priorMat.ppi),
                });
              }
              if (chips.length === 0) return null;
              return (
                <span className={`${styles.ppiHistoryGroup} notranslate`} translate="no">
                  {chips.map((chip) => (
                    <Tooltip
                      key={chip.bimestre}
                      title={`${chip.periodoNombre} · PPI: ${chip.ppi ? 'Sí' : 'No'}`}
                    >
                      <span
                        className={`${styles.ppiHistoryChip} ${
                          chip.ppi ? styles.ppiHistoryChipYes : styles.ppiHistoryChipNo
                        } notranslate`}
                        translate="no"
                      >
                        <span>B{chip.bimestre}</span>
                        <span>{chip.ppi ? 'Sí' : 'No'}</span>
                      </span>
                    </Tooltip>
                  ))}
                </span>
              );
            };

            const suggestedShortLabel = promedioSugerencia?.calificacionSugeridaEtiqueta
              ? formatCalificacionBoletinShortLabel(promedioSugerencia.calificacionSugeridaEtiqueta)
              : null;

            const promedioTooltip = promedioSugerencia
              ? `Prom. ${suggestedShortLabel || promedioSugerencia.promedioNumerico.toLocaleString('es-AR')}${isNumericScale && suggestedShortLabel ? ` (${promedioSugerencia.promedioNumerico.toLocaleString('es-AR')})` : ''} · Gral. ${formatCalificacionBoletinShortLabel(promedioSugerencia.calificacionGeneralEtiqueta)}`
              : '';

            return (
              <Card
                key={cm.id}
                id={`materia-card-${cm.id}`}
                className={`${styles.evaluationCard} ${mat.isModified ? styles.evaluationCardModified : ''} ${highlightedMateriaId === cm.id ? styles.evaluationCardHighlighted : ''}`}
                styles={{ body: { padding: '16px 20px' } }}
              >
                { }
                <div className={styles.evaluationHeader}>
                  <div className={styles.evaluationHeading}>
                    <span className={styles.evaluationNumber}>{matIdx + 1}</span>
                    <Typography.Text strong className={styles.evaluationTitle}>
                      <BookOutlined className={styles.evaluationTitleIcon} />
                      {cm.materiaNombre}
                    </Typography.Text>
                    {promedioSugerencia && (
                      <Tooltip title={promedioTooltip}>
                        <span className={styles.headerHintTag}>
                          <BulbOutlined />
                          <span>
                            Prom. {suggestedShortLabel || promedioSugerencia.promedioNumerico.toLocaleString('es-AR')}
                          </span>
                        </span>
                      </Tooltip>
                    )}
                    {ppiSugerencia && (
                      <Tooltip
                        title={`PPI · B${ppiSugerencia.bimestreAnterior}: ${ppiSugerencia.ppiAnterior ? 'Sí' : 'No'} → Actual: ${ppiSugerencia.ppiActual ? 'Sí' : 'No'}`}
                      >
                        <span className={styles.headerHintTag}>
                          <BulbOutlined />
                          <span>
                            PPI B{ppiSugerencia.bimestreAnterior}: {ppiSugerencia.ppiAnterior ? 'Sí' : 'No'} → {ppiSugerencia.ppiActual ? 'Sí' : 'No'}
                          </span>
                        </span>
                      </Tooltip>
                    )}
                    {!readOnly && (isMateriaComplete ? (
                      <Tag
                        icon={<CheckCircleOutlined />}
                        className={styles.evaluationMetaTag}
                      >
                        Completa
                      </Tag>
                    ) : (
                      <Tag
                        icon={<ExclamationCircleOutlined />}
                        className={styles.evaluationMetaTag}
                      >
                        Incompleta
                      </Tag>
                    ))}
                  </div>

                  { }
                  {(!esConducta || readOnly) && (
                    <Space size={8} align="center" wrap className={styles.evaluationHeaderTools}>
                      {!esConducta && (
                        <div className={styles.ppiToolsRow}>
                          {renderPpiHistoryChips()}
                          <span className={styles.ppiControlGroup}>
                            <Tooltip title="Proyecto Pedagógico Individual (Apoyo a la inclusión en esta materia)">
                              <Tag color="purple" style={{ margin: 0, fontWeight: 700, borderRadius: 4 }}>
                                PPI
                              </Tag>
                            </Tooltip>
                            {isMateriaReadOnly ? (
                              <Typography.Text strong style={{ color: '#ffffff' }}>
                                {mat.ppi ? 'Sí' : 'No'}
                              </Typography.Text>
                            ) : (
                              <Switch
                                size="small"
                                checked={mat.ppi}
                                onChange={(checked) => handlePpiChange(cm.id, checked)}
                                checkedChildren="SÍ"
                                unCheckedChildren="NO"
                                style={{ background: mat.ppi ? '#7c3aed' : undefined }}
                              />
                            )}
                          </span>
                        </div>
                      )}
                      {readOnly && (isEditingMateria ? (
                        <Space
                          size={6}
                          className={styles.evaluationActions}
                        >
                          <Button
                            size="small"
                            icon={<CloseOutlined />}
                            disabled={saving}
                            onClick={() => handleDiscardMateria(Boolean(mat.isModified))}
                          >
                            Descartar
                          </Button>
                          <Button
                            type="primary"
                            size="small"
                            icon={<SaveOutlined />}
                            loading={saving}
                            disabled={!mat.isModified || hasRevisionConflict || saveOutcomeUnknown}
                            onClick={() => void handleSave()}
                          >
                            Guardar
                          </Button>
                        </Space>
                      ) : (
                        <Tooltip title={anotherEditorIsActive ? 'Guardá o descartá la sección que estás editando.' : 'Editar únicamente esta materia'}>
                          <Button
                            size="small"
                            icon={<EditOutlined />}
                            disabled={anotherEditorIsActive}
                            onClick={() => setEditingMateriaId(cm.id)}
                          >
                            Editar
                          </Button>
                        </Tooltip>
                      ))}
                    </Space>
                  )}
                </div>

                <Divider className={styles.evaluationDivider} />

                { }
                {crits.length === 0 ? (
                  <Typography.Text type="secondary" className={ui.caption}>
                    Esta materia no tiene criterios pedagógicos configurados en la malla curricular.
                  </Typography.Text>
                ) : (
                  <Row gutter={[12, 6]}>
                    {crits.map((crit, cIdx) => {
                      const num = crit.ordenVisual || cIdx + 1;
                      const valActual = mat.criteriosValores[crit.id] || undefined;
                      return (
                        <Col span={24} key={crit.id}>
                          <div className={styles.criterionRow}>
                            <div className={styles.criterionDescription}>
                              <Typography.Text style={{ fontSize: 14, color: 'var(--cys-color-text)', fontWeight: 500, lineHeight: 1.4 }}>
                                <span style={{ fontWeight: 700, color: 'var(--cys-color-primary-text)', marginRight: 8, fontSize: 14.5 }}>
                                  {num}.
                                </span>
                                {crit.nombre}
                                {access.mode === 'magic-link' && (
                                  <Typography.Text type="danger" aria-hidden="true"> *</Typography.Text>
                                )}
                              </Typography.Text>
                            </div>

                            <div className={styles.criterionGrade}>
                            {renderHistoryChips((term) => term.materias[cm.id]?.criteriosValores[crit.id])}
                            {isMateriaReadOnly ? (
                              <Typography.Text
                                strong
                                style={{
                                  color: valActual
                                    ? gradeColor
                                    : 'var(--cys-color-text-description)',
                                }}
                              >
                                {valoresEscalaById.get(valActual || '')?.etiqueta || 'Sin calificar'}
                              </Typography.Text>
                            ) : access.mode === 'magic-link'
                              && valActual
                              && editingGradeField !== criterioFieldKey(cm.id, crit.id) ? (
                              <Space size={8} wrap className={styles.gradeSummary}>
                                <Typography.Text strong className={styles.gradeValue}>
                                  {valoresEscalaById.get(valActual)?.etiqueta || 'Sin calificar'}
                                </Typography.Text>
                                <Tooltip title="Modificar calificación">
                                  <Button
                                    type="text"
                                    size="small"
                                    shape="circle"
                                    aria-label="Modificar calificación"
                                    icon={<EditOutlined />}
                                    onClick={() => setEditingGradeField(criterioFieldKey(cm.id, crit.id))}
                                  />
                                </Tooltip>
                              </Space>
                            ) : (
                              <div className={styles.gradeEditor}>
                                <Select
                                  size="middle"
                                  placeholder="Calificar..."
                                  aria-required="true"
                                  autoFocus={editingGradeField === criterioFieldKey(cm.id, crit.id)}
                                  value={valActual}
                                  onChange={(val) => {
                                    handleCriterioChange(cm.id, crit.id, val || null);
                                    setEditingGradeField(null);
                                  }}
                                  onSelect={() => setEditingGradeField(null)}
                                  onBlur={() => {
                                    if (valActual) setEditingGradeField(null);
                                  }}
                                  className={`${getClassNameForValor(valActual)} ${styles.gradeSelect}`}
                                  options={valoresEscalaDesc.map((v) => ({
                                    value: v.id,
                                    label: (
                                      <span style={{ color: gradeColor, fontWeight: 700, fontSize: 13 }}>
                                        {v.etiqueta}
                                      </span>
                                    ),
                                  }))}
                                />
                                {access.mode === 'magic-link'
                                  && valActual
                                  && editingGradeField === criterioFieldKey(cm.id, crit.id) && (
                                  <Tooltip title="Cancelar modificación">
                                    <Button
                                      type="text"
                                      size="small"
                                      shape="circle"
                                      aria-label="Cancelar modificación"
                                      icon={<CloseOutlined />}
                                      onClick={() => setEditingGradeField(null)}
                                    />
                                  </Tooltip>
                                )}
                              </div>
                            )}
                            </div>
                          </div>
                        </Col>
                      );
                    })}

                    { }
                    {!esConducta && (
                      <Col span={24}>
                        <div className={styles.generalGradeRow}>
                          <div className={styles.generalGradeTitle}>
                            <div
                              style={{
                                width: 24,
                                height: 24,
                                borderRadius: 6,
                                background: '#2563eb',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#ffffff',
                                fontSize: 12,
                                flexShrink: 0,
                              }}
                            >
                              <TrophyOutlined />
                            </div>
                            <Typography.Text style={{ fontSize: 14, color: '#1e3a8a', fontWeight: 700 }}>
                              Calificación General
                              {access.mode === 'magic-link' && (
                                <Typography.Text type="danger" aria-hidden="true"> *</Typography.Text>
                              )}
                            </Typography.Text>
                            {promedioSugerencia && (
                              <Tooltip title={promedioTooltip}>
                                <span className={styles.averageHintPill}>
                                  <BulbOutlined />
                                  <span>
                                    Prom. ítems:{' '}
                                    {suggestedShortLabel || promedioSugerencia.promedioNumerico.toLocaleString('es-AR')}
                                    {isNumericScale && suggestedShortLabel
                                      ? ` (${promedioSugerencia.promedioNumerico.toLocaleString('es-AR')})`
                                      : ''}
                                  </span>
                                </span>
                              </Tooltip>
                            )}
                          </div>

                          <div className={styles.generalGradeRight}>
                          {renderHistoryChips((term) => term.materias[cm.id]?.calificacionGeneralId)}
                          {isMateriaReadOnly ? (
                            <Typography.Text
                              strong
                              style={{
                                color: mat.calificacionGeneralId
                                  ? gradeColor
                                  : 'var(--cys-color-text-description)',
                              }}
                            >
                              {valoresEscalaById.get(mat.calificacionGeneralId || '')?.etiqueta || 'Sin calificar'}
                            </Typography.Text>
                          ) : access.mode === 'magic-link'
                            && mat.calificacionGeneralId
                            && editingGradeField !== calificacionGeneralFieldKey(cm.id) ? (
                            <Space size={8} wrap className={styles.gradeSummary}>
                              <Typography.Text strong className={styles.gradeValue}>
                                {valoresEscalaById.get(mat.calificacionGeneralId)?.etiqueta || 'Sin calificar'}
                              </Typography.Text>
                              <Tooltip title="Modificar calificación">
                                <Button
                                  type="text"
                                  size="small"
                                  shape="circle"
                                  aria-label="Modificar calificación general"
                                  icon={<EditOutlined />}
                                  onClick={() => setEditingGradeField(calificacionGeneralFieldKey(cm.id))}
                                />
                              </Tooltip>
                            </Space>
                          ) : (
                            <div className={styles.gradeEditor}>
                              <Select
                                size="middle"
                                placeholder="Calificar..."
                                aria-required="true"
                                autoFocus={editingGradeField === calificacionGeneralFieldKey(cm.id)}
                                value={mat.calificacionGeneralId || undefined}
                                onChange={(val) => {
                                  handleCalificacionGeneralChange(cm.id, val || null);
                                  setEditingGradeField(null);
                                }}
                                onSelect={() => setEditingGradeField(null)}
                                onBlur={() => {
                                  if (mat.calificacionGeneralId) setEditingGradeField(null);
                                }}
                                className={`${getClassNameForValor(mat.calificacionGeneralId)} ${styles.gradeSelect}`}
                                options={valoresEscalaDesc.map((v) => ({
                                  value: v.id,
                                  label: (
                                    <span style={{ color: gradeColor, fontWeight: 700, fontSize: 13 }}>
                                      {v.etiqueta}
                                    </span>
                                  ),
                                }))}
                              />
                              {access.mode === 'magic-link'
                                && mat.calificacionGeneralId
                                && editingGradeField === calificacionGeneralFieldKey(cm.id) && (
                                <Tooltip title="Cancelar modificación">
                                  <Button
                                    type="text"
                                    size="small"
                                    shape="circle"
                                    aria-label="Cancelar modificación"
                                    icon={<CloseOutlined />}
                                    onClick={() => setEditingGradeField(null)}
                                  />
                                </Tooltip>
                              )}
                            </div>
                          )}
                          </div>
                        </div>
                      </Col>
                    )}
                  </Row>
                )}
              </Card>
            );
          })}

          { }
          {access.canEditPeriodClosure && (
            <>
              {readOnly && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <Typography.Text strong style={{ fontSize: 14.5 }}>
                    Cierre del alumno
                  </Typography.Text>
                  {editingSection === 'closure' ? (
                    <Space size={6}>
                      <Button
                        size="small"
                        icon={<CloseOutlined />}
                        disabled={saving}
                        onClick={() => handleDiscardSection('closure', Boolean(asistenciaState.isModified))}
                      >
                        Descartar
                      </Button>
                      <Button
                        type="primary"
                        size="small"
                        icon={<SaveOutlined />}
                        loading={saving}
                        disabled={!asistenciaState.isModified || hasRevisionConflict || saveOutcomeUnknown}
                        onClick={() => void handleSave()}
                      >
                        Guardar
                      </Button>
                    </Space>
                  ) : (
                    <Tooltip title={editingMateriaId || editingSection ? 'Guardá o descartá la sección que estás editando.' : 'Editar asistencias y observaciones'}>
                      <Button
                        size="small"
                        icon={<EditOutlined />}
                        disabled={Boolean(editingMateriaId || editingSection)}
                        onClick={() => setEditingSection('closure')}
                      >
                        Editar
                      </Button>
                    </Tooltip>
                  )}
                </div>
              )}
              {!isCuartoBimestre && (
                <Card
                  style={{
                    borderRadius: 14,
                    border: asistenciaState.isModified ? '1.5px solid #7c3aed' : "1px solid var(--cys-color-border-secondary)",
                    background: 'var(--cys-color-bg-container)',
                    boxShadow: '0 2px 10px rgba(0, 0, 0, 0.02)',
                  }}
                  styles={{ body: { padding: '16px 20px' } }}
                >
                  <Typography.Title level={5} style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 700, color: '#7c3aed' }}>
                    Asistencias
                  </Typography.Title>
                  <Row gutter={[16, 16]}>
                    <Col xs={24} sm={8}>
                      <Space orientation="vertical" size={4} className={ui.fullWidth}>
                        <Typography.Text strong className={ui.secondaryCaption}>
                          ASISTENCIAS <Typography.Text type="danger" aria-hidden="true">*</Typography.Text>
                        </Typography.Text>
                        {readOnly && editingSection !== 'closure' ? <Typography.Text strong>{asistenciaState.asistencias}</Typography.Text> : (
                          <InputNumber
                            aria-required="true"
                            min={0}
                            max={180}
                            className={ui.fullWidth}
                            value={asistenciaState.asistencias}
                            onChange={(val) => handleAsistenciaChange('asistencias', val ?? 0)}
                          />
                        )}
                      </Space>
                    </Col>

                    <Col xs={12} sm={8}>
                      <Space orientation="vertical" size={4} className={ui.fullWidth}>
                        <Typography.Text strong className={ui.secondaryCaption}>
                          INASISTENCIAS <Typography.Text type="danger" aria-hidden="true">*</Typography.Text>
                        </Typography.Text>
                        {readOnly && editingSection !== 'closure' ? <Typography.Text strong>{asistenciaState.inasistencias}</Typography.Text> : (
                          <InputNumber
                            aria-required="true"
                            min={0}
                            max={180}
                            className={ui.fullWidth}
                            value={asistenciaState.inasistencias}
                            onChange={(val) => handleAsistenciaChange('inasistencias', val ?? 0)}
                          />
                        )}
                      </Space>
                    </Col>

                    <Col xs={12} sm={8}>
                      <Space orientation="vertical" size={4} className={ui.fullWidth}>
                        <Typography.Text strong className={ui.secondaryCaption}>
                          LLEGADAS TARDE <Typography.Text type="danger" aria-hidden="true">*</Typography.Text>
                        </Typography.Text>
                        {readOnly && editingSection !== 'closure' ? <Typography.Text strong>{asistenciaState.llegadasTarde}</Typography.Text> : (
                          <InputNumber
                            aria-required="true"
                            min={0}
                            max={180}
                            className={ui.fullWidth}
                            value={asistenciaState.llegadasTarde}
                            onChange={(val) => handleAsistenciaChange('llegadasTarde', val ?? 0)}
                          />
                        )}
                      </Space>
                    </Col>
                  </Row>
                </Card>
              )}
              <Card
                style={{
                  borderRadius: 14,
                  border: asistenciaState.isModified ? '1.5px solid #7c3aed' : "1px solid var(--cys-color-border-secondary)",
                  background: 'var(--cys-color-bg-container)',
                  boxShadow: '0 2px 10px rgba(0, 0, 0, 0.02)',
                }}
                styles={{ body: { padding: '16px 20px' } }}
              >
                <Typography.Title level={5} style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 700, color: '#7c3aed' }}>
                  Observaciones
                </Typography.Title>
                <Space orientation="vertical" size={4} className={ui.fullWidth}>
                  {readOnly && editingSection !== 'closure' ? (
                    <>
                      <Typography.Text strong className={ui.secondaryCaption}>
                        OBSERVACIONES
                      </Typography.Text>
                      <Typography.Paragraph style={{ margin: 0 }}>
                        {asistenciaState.observaciones || 'Sin observaciones'}
                      </Typography.Paragraph>
                    </>
                  ) : access.mode === 'magic-link' ? (
                    <ObservacionPpiSelector
                      value={asistenciaState.observaciones}
                      cursoNombre={resolvedCursoNombre}
                      enabled={ppiObsEnabled}
                      selectedGrades={ppiObsGrades}
                      onChange={handlePpiObservationChange}
                    />
                  ) : (
                    <>
                      <Typography.Text strong className={ui.secondaryCaption}>
                        OBSERVACIONES
                      </Typography.Text>
                      <Input.TextArea
                        rows={2}
                        value={asistenciaState.observaciones}
                        onChange={(e) => handleAsistenciaChange('observaciones', e.target.value)}
                        maxLength={300}
                        showCount
                      />
                    </>
                  )}
                </Space>
              </Card>
              {isCuartoBimestre && (
                <Card
                  style={{
                    borderRadius: 14,
                    border: asistenciaState.isModified ? '1.5px solid #7c3aed' : "1px solid var(--cys-color-border-secondary)",
                    background: 'var(--cys-color-bg-container)',
                    boxShadow: '0 2px 10px rgba(0, 0, 0, 0.02)',
                  }}
                  styles={{ body: { padding: '16px 20px' } }}
                >
                  <Typography.Title level={5} style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700, color: '#7c3aed' }}>
                    Síntesis Conceptual Anual
                  </Typography.Title>
                  <Space orientation="vertical" size={4} className={ui.fullWidth}>
                    <Typography.Text strong className={ui.secondaryCaption}>
                      SÍNTESIS CONCEPTUAL <Typography.Text type="danger" aria-hidden="true">*</Typography.Text>
                    </Typography.Text>
                    {readOnly && editingSection !== 'closure' ? (
                      <Typography.Text strong>
                        {valoresEscalaById.get(asistenciaState.sintesisConceptualId)?.etiqueta || 'Sin definir'}
                      </Typography.Text>
                    ) : (
                      <Select
                        placeholder="Seleccioná la Síntesis Conceptual..."
                        value={asistenciaState.sintesisConceptualId || undefined}
                        onChange={(val) => handleAsistenciaChange('sintesisConceptualId', val ?? '')}
                        className={getClassNameForValor(asistenciaState.sintesisConceptualId)}
                        style={{ width: '100%', maxWidth: 360 }}
                        options={valoresEscalaSintesis.map((val) => ({
                          value: val.id,
                          label: val.etiqueta,
                        }))}
                      />
                    )}
                  </Space>
                </Card>
              )}
            </>
          )}
        </div>
      )}

      { }
      {hasChanges && !readOnly && (
        <div
          className={`${ui.operationalContent} cys-floating-action-bar`}
          style={{
            position: 'sticky',
            bottom: 16,
            left: 0,
            right: 0,
            zIndex: 100,
            background: 'var(--cys-color-bg-container, #ffffff)',
            border: '1.5px solid #3b82f6',
            borderRadius: 14,
            padding: '10px 16px',
            boxShadow: '0 10px 30px -10px rgba(37, 99, 235, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
            marginTop: 20,
          }}
        >
          <Space size={8}>
            <ExclamationCircleOutlined style={{ color: 'var(--cys-color-primary-text)', fontSize: 18 }} />
            <Typography.Text strong style={{ fontSize: 13.5, color: 'var(--cys-color-text)' }}>
              Cambios sin guardar
            </Typography.Text>
          </Space>

          <Space size={10}>
            <Button
              onClick={() => void loadAlumnoData()}
              disabled={saving || hasRevisionConflict || saveOutcomeUnknown}
              style={{ borderRadius: 8, fontWeight: 600 }}
            >
              Descartar
            </Button>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              onClick={handleSave}
              loading={saving}
              disabled={hasRevisionConflict || saveOutcomeUnknown}
              className="btn-primary-gradient"
              style={{ borderRadius: 8, fontWeight: 600, paddingInline: 20 }}
            >
              Guardar Cambios
            </Button>
          </Space>
        </div>
      )}

      { }
      <Drawer
        title={
          <div className={ui.inlineControls}>
            <DashboardOutlined style={{ color: 'var(--cys-color-primary-text)', fontSize: 18 }} />
            <div>
              <Typography.Text strong style={{ fontSize: 15 }}>
                Guía de Carga y Monitoreo del Curso
              </Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 11.5, display: 'block' }}>
                {periodo?.nombre || 'Período escolar activo'} • {alumnos.length} estudiantes inscriptos
              </Typography.Text>
            </div>
          </div>
        }
        placement="right"
        size={560}
        onClose={() => setDrawerResumenOpen(false)}
        open={drawerResumenOpen}
      >
        <div className={ui.page}>
          { }
          <Row gutter={[12, 12]}>
            <Col span={12}>
              <div
                style={{
                  background: "var(--cys-color-fill-quaternary)",
                  border: "1px solid var(--cys-color-border)",
                  borderRadius: 8,
                  padding: '8px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Typography.Text type="secondary" style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--cys-color-text-description)' }}>
                  Pendientes
                </Typography.Text>
                <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--cys-color-text)' }}>
                  {progresoResumen.totalAlumnos - progresoResumen.completadosCount}
                </div>
              </div>
            </Col>
            <Col span={12}>
              <div
                style={{
                  background: "var(--cys-color-success-bg)",
                  border: '1px solid #86efac',
                  borderRadius: 8,
                  padding: '8px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Typography.Text style={{ fontSize: 11.5, fontWeight: 600, color: "var(--cys-color-success-text)" }}>
                  Completos
                </Typography.Text>
                <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--cys-color-success-text)' }}>
                  {progresoResumen.completadosCount}
                </div>
              </div>
            </Col>
          </Row>

          { }
          <Segmented
            block
            value={filtroDrawer}
            onChange={(val) => setFiltroDrawer(val as 'TODOS' | 'PENDIENTES' | 'COMPLETOS')}
            options={[
              { value: 'TODOS', label: <Space size={5}><UnorderedListOutlined />Todos ({alumnos.length})</Space> },
              { value: 'PENDIENTES', label: <Space size={5}><ClockCircleOutlined />Pendientes ({progresoResumen.totalAlumnos - progresoResumen.completadosCount})</Space> },
              { value: 'COMPLETOS', label: <Space size={5}><CheckCircleOutlined />Completos ({progresoResumen.completadosCount})</Space> },
            ]}
          />

          { }
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 'calc(100vh - 280px)', overflowY: 'auto' }}>
            {alumnosDrawerFiltrados.length === 0 ? (
              <Empty description="No hay estudiantes en esta categoría de progreso." />
            ) : (
              alumnosDrawerFiltrados.map((alu) => {
                const prog = progresoMap[alu.inscripcionId];
                const estado = prog?.estado || 'SIN_INICIAR';
                const isSelected = alu.inscripcionId === selectedInscripcionId;

                const isCompleto = estado === 'COMPLETO';
                const isProgreso = estado === 'EN_PROGRESO';

                return (
                  <div
                    key={alu.inscripcionId}
                    onClick={() => {
                      const idx = alumnos.findIndex((a) => a.inscripcionId === alu.inscripcionId);
                      if (idx !== -1) navigateToStudent(idx);
                      setDrawerResumenOpen(false);
                    }}
                    style={{
                      border: isSelected ? '2px solid #2563eb' : "1px solid var(--cys-color-border-secondary)",
                      borderRadius: 12,
                      padding: '12px 14px',
                      background: isSelected ? "var(--cys-color-fill-quaternary)" : "var(--cys-color-bg-container)",
                      boxShadow: '0 1px 4px rgba(0,0,0,0.02)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <div className={ui.inlineControls}>
                        <span style={{ fontWeight: 700, color: isSelected ? "var(--cys-color-primary-text)" : "var(--cys-color-text-description)", fontSize: 13 }}>
                          {alu.numeroOrden ? `${alu.numeroOrden}.` : '•'}
                        </span>
                        <Typography.Text strong style={{ fontSize: 13.5, color: 'var(--cys-color-text)' }}>
                          {alu.nombreCompleto}
                        </Typography.Text>
                      </div>

                      <Space size={6}>
                        <Tag
                          color={isCompleto ? 'success' : isProgreso ? 'warning' : 'default'}
                          style={{ margin: 0, fontWeight: 600, fontSize: 11 }}
                        >
                          {isCompleto ? '✓ Completo' : isProgreso ? `${prog?.porcentaje}%` : '0%'}
                        </Tag>
                        <Button
                          size="small"
                          type={isSelected ? 'default' : 'primary'}
                          icon={<ArrowRightOutlined />}
                          style={{ borderRadius: 6, fontSize: 11 }}
                        >
                          {isSelected ? (readOnly ? 'Revisando' : 'Editando') : (readOnly ? 'Revisar' : 'Cargar')}
                        </Button>
                      </Space>
                    </div>

                    <Progress
                      percent={prog?.porcentaje || 0}
                      showInfo={false}
                      strokeColor={isCompleto ? '#10b981' : isProgreso ? '#f59e0b' : '#cbd5e1'}
                      size="small"
                      style={{ margin: '4px 0 0' }}
                    />
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Drawer>
    </div>
    </>
  );
};
