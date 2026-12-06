import type { CanonicalWorkflowStage } from '../../../shared/ui';
import { compareGrados } from '../../../shared/utils/courseVisuals';
import type { CursoAsistenciaB4Etapa } from '../../boletines/models/asistenciasB4.model';
import type { CursoEtapaDto, EtapaBoletinCurso } from '../../boletines/models/boletin.model';
import { asistenciasB4Service } from '../../boletines/services/asistenciasB4.service';
import { boletinService } from '../../boletines/services/boletin.service';
import {
  downloadDocumentProof,
  formatBulletinPdfBaseName,
  getDocumentSnapshot,
} from '../../boletines/services/documentSnapshot.service';
import { getStaffGradebookReview } from '../../boletines/services/gradebookDataSource.service';
import { classifyDocumentPreparation } from '../../boletines/utils/documentReadiness';
import {
  compareCursosInforme,
  formatMateriaNombreUI,
  isInicialCursoInforme,
  type CeldaEtapaInforme,
  type EtapasInformeData,
  type EtapaInforme,
} from '../../informes/models/informe.model';
import {
  downloadInformeProof,
  formatInformePdfBaseName,
  getInformeDocumentSnapshot,
} from '../../informes/services/informePdf.service';
import { informesService } from '../../informes/services/informes.service';
import {
  formatCursoPackageRootFolder,
  formatCursoPackageZipFilename,
  formatStudentFolderName,
  type AlumnoPaqueteExcluido,
  type AlumnoPaqueteVerificacion,
  type CursoHitoDescargaRow,
  type DocumentoPaquetePlan,
  type HitoDescargaMeta,
  type RequisitoDescarga,
  type TableroDescargasData,
  type VerificacionPaqueteCurso,
} from '../models/descarga.model';

const mapBoletinStage = (etapa: EtapaBoletinCurso): CanonicalWorkflowStage => {
  if (etapa === 'LISTO_PARA_PDF') return 'LISTO_PARA_PDF';
  if (etapa === 'REVISION_DIRECTIVA') return 'REVISION_DIRECTIVA';
  if (etapa === 'CARGA_DOCENTE') return 'CARGA_DOCENTE';
  if (etapa === 'CARGA_PAUSADA') return 'CARGA_PAUSADA';
  if (etapa === 'PENDIENTE_CONFIGURACION') return 'PENDIENTE_CONFIGURACION';
  return 'PENDIENTE_EMISION';
};

const mapInformeStage = (
  etapa: EtapaInforme,
): { stage: CanonicalWorkflowStage; label?: string } => {
  if (etapa === 'LISTO_PARA_PDF') return { stage: 'LISTO_PARA_PDF' };
  if (etapa === 'REVISION_DIRECTIVA') return { stage: 'REVISION_DIRECTIVA' };
  if (etapa === 'CARGA_DOCENTE') return { stage: 'CARGA_DOCENTE' };
  if (etapa === 'CARGA_PAUSADA') return { stage: 'CARGA_PAUSADA' };
  if (etapa === 'PENDIENTE_CONFIGURACION') {
    return { stage: 'PENDIENTE_CONFIGURACION', label: 'Sin plantilla' };
  }
  return { stage: 'PENDIENTE_EMISION' };
};

const describeBoletinPendingReason = (etapa: CursoEtapaDto): string | undefined => {
  if (etapa.etapa === 'LISTO_PARA_PDF') return undefined;
  if (etapa.etapa === 'REVISION_DIRECTIVA') {
    const faltan = Math.max(0, etapa.totalBoletines - etapa.visados);
    if (faltan > 0) return `Falta visar ${faltan} boletín(es)`;
    return 'Hay alumnos pendientes de incorporar a revisión';
  }
  if (etapa.etapa === 'CARGA_DOCENTE') return 'En carga docente';
  if (etapa.etapa === 'CARGA_PAUSADA') return 'Carga pausada';
  if (etapa.etapa === 'PENDIENTE_CONFIGURACION') return 'Falta configurar criterios';
  return 'Sin enlace emitido';
};

const describeAsistenciasB4PendingReason = (
  etapa: CursoAsistenciaB4Etapa | undefined,
): string | undefined => {
  if (!etapa) return 'Sin datos de asistencias finales';
  if (etapa.etapa === 'COMPLETADO') return undefined;
  if (etapa.etapa === 'CONTROL_DIRECTIVO') {
    const faltan = Math.max(0, etapa.totalAlumnos - etapa.alumnosCargados);
    return faltan > 0 ? `Faltan ${faltan} alumno(s) por cargar` : 'Pendiente de cierre';
  }
  if (etapa.etapa === 'CARGA_DOCENTE') return 'En carga docente';
  if (etapa.etapa === 'CARGA_PAUSADA') return 'Carga pausada';
  return 'Sin enlace emitido';
};

const describeInformePendingReason = (celda: CeldaEtapaInforme): string | undefined => {
  if (celda.etapa === 'LISTO_PARA_PDF') return undefined;
  if (celda.etapa === 'REVISION_DIRECTIVA') {
    const faltan = Math.max(0, celda.totalInformes - celda.visados);
    if (faltan > 0) return `Falta visar ${faltan} informe(s)`;
    return 'Hay alumnos pendientes de incorporar';
  }
  if (celda.etapa === 'CARGA_DOCENTE') return 'En carga docente';
  if (celda.etapa === 'CARGA_PAUSADA') return 'Carga pausada';
  if (celda.etapa === 'PENDIENTE_CONFIGURACION') return 'Sin plantilla configurada';
  return 'Sin enlace emitido';
};

export interface GeneratedPackagePdf {
  bytes: Uint8Array;
  baseFilename: string;
  studentFolderName: string;
  huella: string;
}

export const descargasService = {
  loadMilestoneBoard: async (
    cicloId: string,
    cicloAno: number,
    hito: HitoDescargaMeta,
  ): Promise<TableroDescargasData> => {
    const [periodos, informesData] = await Promise.all([
      boletinService.getPeriodosByCiclo(cicloId),
      hito.tipoInforme
        ? informesService.getEtapas(cicloId, hito.tipoInforme)
        : Promise.resolve<EtapasInformeData | null>(null),
    ]);

    const periodo = periodos.find((item) => item.numeroPeriodo === hito.numeroBimestre) || null;

    const [boletinEtapas, asistenciasB4Etapas] = await Promise.all([
      periodo ? boletinService.getEtapasPeriodo(periodo.id) : Promise.resolve<CursoEtapaDto[]>([]),
      periodo && hito.requiereAsistenciasB4
        ? asistenciasB4Service.getStages(periodo.id)
        : Promise.resolve<CursoAsistenciaB4Etapa[]>([]),
    ]);

    const boletinByCourseId = new Map(boletinEtapas.map((item) => [item.cursoId, item]));
    const asistenciasByCourseId = new Map(asistenciasB4Etapas.map((item) => [item.cursoId, item]));
    const materiaById = new Map(
      (informesData?.materiasEspeciales || []).map((materia) => [materia.id, materia]),
    );
    const celdasByCourseId = new Map<string, CeldaEtapaInforme[]>();
    for (const celda of informesData?.celdas || []) {
      const list = celdasByCourseId.get(celda.cursoId) || [];
      list.push(celda);
      celdasByCourseId.set(celda.cursoId, list);
    }

    const courseMetaMap = new Map<
      string,
      {
        cursoId: string;
        cursoNombre: string;
        nivel: 'INICIAL' | 'PRIMARIO';
        orden: number;
        turno: string;
      }
    >();

    for (const curso of informesData?.cursos || []) {
      const isInicial = isInicialCursoInforme(curso);
      if (isInicial && !hito.incluyeNivelInicial) continue;
      courseMetaMap.set(curso.id, {
        cursoId: curso.id,
        cursoNombre: curso.nombre,
        nivel: isInicial ? 'INICIAL' : 'PRIMARIO',
        orden: curso.orden || 0,
        turno: curso.turno || '',
      });
    }

    for (const boletin of boletinEtapas) {
      if (!courseMetaMap.has(boletin.cursoId)) {
        courseMetaMap.set(boletin.cursoId, {
          cursoId: boletin.cursoId,
          cursoNombre: boletin.cursoNombre,
          nivel: 'PRIMARIO',
          orden: 0,
          turno: '',
        });
      }
    }

    const sortedCourses = Array.from(courseMetaMap.values()).sort((a, b) => {
      if (a.orden > 0 && b.orden > 0 && a.orden !== b.orden) {
        return a.orden - b.orden;
      }
      if (a.nivel !== b.nivel) {
        return a.nivel === 'INICIAL' ? -1 : 1;
      }
      return compareCursosInforme(
        { nombre: a.cursoNombre, orden: a.orden },
        { nombre: b.cursoNombre, orden: b.orden },
      ) || compareGrados(a.cursoNombre, b.cursoNombre);
    });

    const cursos: CursoHitoDescargaRow[] = sortedCourses.map((course) => {
      const requisitos: RequisitoDescarga[] = [];

      if (course.nivel === 'PRIMARIO') {
        const boletin = boletinByCourseId.get(course.cursoId);
        const boletinRuta = periodo
          ? `/app/boletines/calificaciones?curso=${encodeURIComponent(course.cursoId)}&periodo=${encodeURIComponent(periodo.id)}`
          : '/app/boletines/calificaciones';
        if (boletin && periodo) {
          requisitos.push({
            key: `boletin:${course.cursoId}`,
            tipo: 'boletin',
            etiqueta: `Boletín ${hito.numeroBimestre}.° Bimestre`,
            etapa: mapBoletinStage(boletin.etapa),
            completados: boletin.visados,
            total: boletin.totalBoletines,
            unitLabel: 'visados',
            cumplido: boletin.etapa === 'LISTO_PARA_PDF',
            motivoPendiente: describeBoletinPendingReason(boletin),
            periodoId: periodo.id,
            rutaDestino: boletinRuta,
          });
        } else {
          requisitos.push({
            key: `boletin:${course.cursoId}`,
            tipo: 'boletin',
            etiqueta: `Boletín ${hito.numeroBimestre}.° Bimestre`,
            etapa: 'SIN_INICIAR',
            etapaLabel: periodo ? 'Sin instancia' : 'Sin bimestre configurado',
            completados: 0,
            total: 0,
            unitLabel: 'visados',
            cumplido: false,
            motivoPendiente: periodo ? 'Sin carga de boletín para este curso' : 'Bimestre no configurado en el ciclo',
            periodoId: periodo?.id || null,
            rutaDestino: boletinRuta,
          });
        }

        if (hito.requiereAsistenciasB4) {
          const asistencia = asistenciasByCourseId.get(course.cursoId);
          const asistenciaRuta = periodo
            ? `/app/boletines/calificaciones?periodo=${encodeURIComponent(periodo.id)}&tab=asistencias&asistenciaCurso=${encodeURIComponent(course.cursoId)}`
            : '/app/boletines/calificaciones';
          requisitos.push({
            key: `asistencias_b4:${course.cursoId}`,
            tipo: 'asistencias_b4',
            etiqueta: 'Asistencias finales (2.ª etapa)',
            etapa: asistencia ? asistencia.etapa : 'SIN_INICIAR',
            completados: asistencia?.alumnosCargados ?? 0,
            total: asistencia?.totalAlumnos ?? 0,
            unitLabel: 'cargados',
            cumplido: asistencia?.etapa === 'COMPLETADO',
            motivoPendiente: describeAsistenciasB4PendingReason(asistencia),
            periodoId: periodo?.id || null,
            rutaDestino: asistenciaRuta,
          });
        }
      }

      if (hito.tipoInforme) {
        const celdas = (celdasByCourseId.get(course.cursoId) || []).slice().sort((a, b) => {
          const matA = a.materiaId ? materiaById.get(a.materiaId) : null;
          const matB = b.materiaId ? materiaById.get(b.materiaId) : null;
          return (matA?.orden ?? 0) - (matB?.orden ?? 0);
        });

        for (const celda of celdas) {
          const materia = celda.materiaId ? materiaById.get(celda.materiaId) : null;
          const etiqueta = materia
            ? `Informe · ${formatMateriaNombreUI(materia.nombre)}`
            : hito.tipoInforme === 'PRIMER_BIMESTRE'
              ? 'Informe 1.er Bimestre (Grado)'
              : 'Informe';
          const mapped = mapInformeStage(celda.etapa);
          const informeRuta = celda.instanciaId
            ? `/app/informes?tipo=${encodeURIComponent(hito.tipoInforme)}&instancia=${encodeURIComponent(celda.instanciaId)}`
            : `/app/informes?tipo=${encodeURIComponent(hito.tipoInforme)}`;
          requisitos.push({
            key: `informe:${course.cursoId}:${celda.materiaId || 'grado'}`,
            tipo: 'informe',
            etiqueta,
            etapa: mapped.stage,
            etapaLabel: mapped.label,
            completados: celda.visados,
            total: celda.totalInformes,
            unitLabel: 'visados',
            cumplido: celda.etapa === 'LISTO_PARA_PDF' && Boolean(celda.instanciaId),
            motivoPendiente: describeInformePendingReason(celda),
            instanciaId: celda.instanciaId,
            materiaId: celda.materiaId,
            rutaDestino: informeRuta,
          });
        }
      }

      const cumplidosCount = requisitos.filter((item) => item.cumplido).length;
      const totalRequisitos = requisitos.length;
      const habilitado = totalRequisitos > 0 && cumplidosCount === totalRequisitos;
      const faltantesResumen = requisitos
        .filter((item) => !item.cumplido)
        .map((item) => `${item.etiqueta}: ${item.motivoPendiente || 'Pendiente'}`);

      return {
        cursoId: course.cursoId,
        cursoNombre: course.cursoNombre,
        nivel: course.nivel,
        orden: course.orden,
        turno: course.turno,
        periodoId: periodo?.id || null,
        requisitos,
        cumplidosCount,
        totalRequisitos,
        habilitado,
        faltantesResumen,
      };
    });

    return {
      hito,
      cicloId,
      cicloAno,
      periodoId: periodo?.id || null,
      periodoNombre: periodo?.nombre || null,
      cursos,
    };
  },

  verifyCoursePackage: async (
    row: CursoHitoDescargaRow,
    hito: HitoDescargaMeta,
    cicloAno: number,
    signal: AbortSignal,
  ): Promise<VerificacionPaqueteCurso> => {
    const erroresCurso: string[] = [];
    const alumnosMap = new Map<string, AlumnoPaqueteVerificacion>();
    const excluidosMap = new Map<string, { nombreCompleto: string; fuentes: Set<string> }>();

    const ensureStudent = (params: {
      inscripcionId: string;
      nombreCompleto: string;
      apellidos?: string;
      nombres?: string;
      numeroOrden?: number | null;
    }): AlumnoPaqueteVerificacion => {
      const existing = alumnosMap.get(params.inscripcionId);
      if (existing) {
        if (!existing.apellidos && params.apellidos) {
          existing.apellidos = params.apellidos;
          existing.nombres = params.nombres || existing.nombres;
          existing.folderName = formatStudentFolderName(
            existing.apellidos,
            existing.nombres,
            existing.nombreCompleto,
          );
        }
        if (existing.numeroOrden === null && params.numeroOrden !== undefined && params.numeroOrden !== null) {
          existing.numeroOrden = params.numeroOrden;
        }
        return existing;
      }
      const apellidos = params.apellidos?.trim() || '';
      const nombres = params.nombres?.trim() || '';
      const entry: AlumnoPaqueteVerificacion = {
        inscripcionId: params.inscripcionId,
        nombreCompleto: params.nombreCompleto,
        apellidos,
        nombres,
        folderName: formatStudentFolderName(apellidos, nombres, params.nombreCompleto),
        numeroOrden: params.numeroOrden ?? null,
        documentos: [],
        bloqueos: [],
        listo: true,
      };
      alumnosMap.set(params.inscripcionId, entry);
      return entry;
    };

    const registerExcluded = (inscripcionId: string, nombreCompleto: string, fuente: string) => {
      const existing = excluidosMap.get(inscripcionId);
      if (existing) {
        existing.fuentes.add(fuente);
      } else {
        excluidosMap.set(inscripcionId, { nombreCompleto, fuentes: new Set([fuente]) });
      }
    };

    const boletinReq = row.requisitos.find((req) => req.tipo === 'boletin');
    const asistenciasReq = row.requisitos.find((req) => req.tipo === 'asistencias_b4');
    const informeReqs = row.requisitos.filter((req) => req.tipo === 'informe');

    if (asistenciasReq && !asistenciasReq.cumplido) {
      erroresCurso.push(
        `${asistenciasReq.etiqueta}: ${asistenciasReq.motivoPendiente || 'Pendiente de completar.'}`,
      );
    }

    const boletinPromise =
      boletinReq && boletinReq.periodoId
        ? getStaffGradebookReview(row.cursoId, boletinReq.periodoId, signal)
        : Promise.resolve(null);

    const informePromises = informeReqs.map(async (req) => {
      if (!req.instanciaId) {
        erroresCurso.push(`${req.etiqueta}: todavía no fue emitida o entregada.`);
        return null;
      }
      const review = await informesService.getRevision(req.instanciaId, signal);
      return { req, review };
    });

    const [boletinReview, ...informeReviews] = await Promise.all([
      boletinPromise,
      ...informePromises,
    ]);

    signal.throwIfAborted();

    if (boletinReq) {
      if (!boletinReview || !boletinReq.periodoId) {
        erroresCurso.push(`${boletinReq.etiqueta}: no se encontró revisión entregada.`);
      } else {
        if (boletinReview.alumnosSinIncorporar > 0) {
          erroresCurso.push(
            `${boletinReq.etiqueta}: hay ${boletinReview.alumnosSinIncorporar} alumno(s) pendientes de incorporar.`,
          );
        }
        if (boletinReview.boletines.length === 0) {
          erroresCurso.push(`${boletinReq.etiqueta}: no hay boletines evaluables en el curso.`);
        }
        for (const bulletin of boletinReview.boletines) {
          const student = ensureStudent({
            inscripcionId: bulletin.inscripcionId,
            nombreCompleto: bulletin.nombreCompleto,
            numeroOrden: bulletin.numeroOrden,
          });
          const readiness = classifyDocumentPreparation(bulletin.preparacionDocumental);
          const approved = Boolean(bulletin.elegibilidadPdf?.elegiblePorVisados);
          const studentRoute = `/app/boletines/calificaciones?curso=${encodeURIComponent(row.cursoId)}&periodo=${encodeURIComponent(boletinReq.periodoId)}&inscripcion=${encodeURIComponent(bulletin.inscripcionId)}`;
          const asistenciasRoute = `/app/boletines/calificaciones?periodo=${encodeURIComponent(boletinReq.periodoId)}&tab=asistencias&asistenciaCurso=${encodeURIComponent(row.cursoId)}`;

          if (readiness.hasDocumentIssues) {
            student.bloqueos.push({
              fuente: boletinReq.etiqueta,
              mensaje: readiness.documentIssues.map((issue) => issue.mensaje).join(' '),
              rutaDestino: studentRoute,
            });
          }
          if (readiness.hasPendingFinalAttendanceStage) {
            student.bloqueos.push({
              fuente: 'Asistencias finales B4',
              mensaje: readiness.finalAttendanceIssues.map((issue) => issue.mensaje).join(' '),
              rutaDestino: asistenciasRoute,
            });
          }
          if (!approved) {
            student.bloqueos.push({
              fuente: boletinReq.etiqueta,
              mensaje:
                bulletin.elegibilidadPdf?.motivos.join(' ') || 'Falta visar el boletín.',
              rutaDestino: studentRoute,
            });
          }
          if (
            !readiness.hasDocumentIssues &&
            !readiness.hasPendingFinalAttendanceStage &&
            approved
          ) {
            student.documentos.push({
              id: `boletin:${boletinReq.periodoId}:${bulletin.inscripcionId}`,
              kind: 'boletin',
              etiqueta: boletinReq.etiqueta,
              inscripcionId: bulletin.inscripcionId,
              periodoId: boletinReq.periodoId,
            });
          }
        }
        for (const excluido of boletinReview.alumnosExcluidos || []) {
          registerExcluded(excluido.inscripcionId, excluido.nombreCompleto, boletinReq.etiqueta);
        }
      }
    }

    for (const item of informeReviews) {
      if (!item) continue;
      const { req, review } = item;
      if (review.alumnosSinIncorporar > 0) {
        erroresCurso.push(
          `${req.etiqueta}: hay ${review.alumnosSinIncorporar} alumno(s) pendientes de incorporar.`,
        );
      }
      if (review.informes.length === 0) {
        erroresCurso.push(`${req.etiqueta}: no hay informes evaluables en el curso.`);
      }
      for (const inf of review.informes) {
        const student = ensureStudent({
          inscripcionId: inf.inscripcionId,
          nombreCompleto: inf.nombreCompleto,
          apellidos: inf.apellidos,
          nombres: inf.nombres,
          numeroOrden: inf.numeroOrden,
        });
        const studentRoute = `/app/informes?tipo=${encodeURIComponent(hito.tipoInforme || 'CICLO_FINAL')}&instancia=${encodeURIComponent(review.instancia.id)}&inscripcion=${encodeURIComponent(inf.inscripcionId)}`;
        const docReady = inf.preparacionDocumental.completa;
        const approved = inf.elegibilidadPdf.elegiblePorVisado;

        if (!docReady) {
          student.bloqueos.push({
            fuente: req.etiqueta,
            mensaje: inf.preparacionDocumental.faltantes.map((f) => f.mensaje).join(' '),
            rutaDestino: studentRoute,
          });
        }
        if (!approved) {
          student.bloqueos.push({
            fuente: req.etiqueta,
            mensaje: inf.elegibilidadPdf.motivos.join(' ') || 'Falta visar el informe.',
            rutaDestino: studentRoute,
          });
        }
        if (docReady && approved) {
          student.documentos.push({
            id: `informe:${review.instancia.id}:${inf.inscripcionId}`,
            kind: 'informe',
            etiqueta: req.etiqueta,
            inscripcionId: inf.inscripcionId,
            instanciaId: review.instancia.id,
          });
        }
      }
      for (const excluido of review.alumnosExcluidos || []) {
        registerExcluded(excluido.inscripcionId, excluido.nombreCompleto, req.etiqueta);
      }
    }

    const alumnos = Array.from(alumnosMap.values())
      .map((student) => ({
        ...student,
        listo: student.bloqueos.length === 0 && student.documentos.length > 0,
      }))
      .sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto, 'es'));

    const alumnosBloqueados = alumnos.filter((student) => !student.listo);
    const totalDocumentos = alumnos.reduce((acc, student) => acc + student.documentos.length, 0);

    const alumnosExcluidos: AlumnoPaqueteExcluido[] = Array.from(excluidosMap.entries())
      .map(([inscripcionId, value]) => ({
        inscripcionId,
        nombreCompleto: value.nombreCompleto,
        fuentesExcluidas: Array.from(value.fuentes),
      }))
      .sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto, 'es'));

    const habilitadoParaExportar =
      erroresCurso.length === 0 &&
      alumnos.length > 0 &&
      alumnosBloqueados.length === 0 &&
      totalDocumentos > 0;

    return {
      cursoId: row.cursoId,
      cursoNombre: row.cursoNombre,
      nivel: row.nivel,
      cicloAno,
      hito,
      rootFolderName: formatCursoPackageRootFolder(row.cursoNombre, hito, cicloAno),
      zipFilename: formatCursoPackageZipFilename(row.cursoNombre, hito, cicloAno),
      totalAlumnosEvaluables: alumnos.length,
      totalDocumentos,
      alumnos,
      alumnosBloqueados,
      alumnosExcluidos,
      erroresCurso,
      habilitadoParaExportar,
    };
  },

  generatePackageDocument: async (
    plan: DocumentoPaquetePlan,
    fallbackFolderName: string,
    signal: AbortSignal,
  ): Promise<GeneratedPackagePdf> => {
    if (plan.kind === 'boletin' && plan.periodoId) {
      const snapshot = await getDocumentSnapshot(plan.inscripcionId, plan.periodoId, signal);
      signal.throwIfAborted();
      const pdf = await downloadDocumentProof(
        plan.inscripcionId,
        plan.periodoId,
        snapshot.huella,
        signal,
      );
      const studentFolderName = snapshot.datos?.alumno
        ? formatStudentFolderName(
            snapshot.datos.alumno.apellidos,
            snapshot.datos.alumno.nombres,
            fallbackFolderName,
          )
        : fallbackFolderName;
      return {
        bytes: pdf.bytes,
        baseFilename: formatBulletinPdfBaseName(snapshot.datos),
        studentFolderName,
        huella: snapshot.huella,
      };
    }

    if (plan.kind === 'informe' && plan.instanciaId) {
      const snapshot = await getInformeDocumentSnapshot(
        plan.instanciaId,
        plan.inscripcionId,
        signal,
      );
      signal.throwIfAborted();
      const pdf = await downloadInformeProof(
        plan.instanciaId,
        plan.inscripcionId,
        snapshot.huella,
        signal,
      );
      const studentFolderName = snapshot.datos?.alumno
        ? formatStudentFolderName(
            snapshot.datos.alumno.apellidos,
            snapshot.datos.alumno.nombres,
            fallbackFolderName,
          )
        : fallbackFolderName;
      return {
        bytes: pdf.bytes,
        baseFilename: formatInformePdfBaseName(snapshot.datos),
        studentFolderName,
        huella: snapshot.huella,
      };
    }

    throw new Error('Documento inválido en el paquete de descarga.');
  },
};
