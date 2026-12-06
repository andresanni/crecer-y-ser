import {
  sanitizePathSegment,
  sanitizePdfFilename,
} from '../../../shared/pdf';
import type { CanonicalWorkflowStage } from '../../../shared/ui';
import type { TipoInforme } from '../../informes/models/informe.model';

export type HitoDescargaCodigo = 'B1' | 'B2' | 'B3' | 'B4';

export interface HitoDescargaMeta {
  codigo: HitoDescargaCodigo;
  numeroBimestre: 1 | 2 | 3 | 4;
  titulo: string;
  tituloCorto: string;
  alcanceLabel: string;
  tipoInforme: TipoInforme | null;
  requiereAsistenciasB4: boolean;
  incluyeNivelInicial: boolean;
  carpetaSufijo: string;
}

export const HITOS_DESCARGA_META: Record<HitoDescargaCodigo, HitoDescargaMeta> = {
  B1: {
    codigo: 'B1',
    numeroBimestre: 1,
    titulo: '1.er Bimestre',
    tituloCorto: '1.er Bimestre',
    alcanceLabel: 'Boletín + Informe 1.er Bimestre',
    tipoInforme: 'PRIMER_BIMESTRE',
    requiereAsistenciasB4: false,
    incluyeNivelInicial: false,
    carpetaSufijo: '1 BIMESTRE',
  },
  B2: {
    codigo: 'B2',
    numeroBimestre: 2,
    titulo: '2.° Bimestre',
    tituloCorto: '2.° Bimestre',
    alcanceLabel: 'Boletín + Informes 1.er Cuatrimestre',
    tipoInforme: 'PRIMER_CUATRIMESTRE',
    requiereAsistenciasB4: false,
    incluyeNivelInicial: false,
    carpetaSufijo: '2 BIMESTRE',
  },
  B3: {
    codigo: 'B3',
    numeroBimestre: 3,
    titulo: '3.er Bimestre',
    tituloCorto: '3.er Bimestre',
    alcanceLabel: 'Solo Boletín',
    tipoInforme: null,
    requiereAsistenciasB4: false,
    incluyeNivelInicial: false,
    carpetaSufijo: '3 BIMESTRE',
  },
  B4: {
    codigo: 'B4',
    numeroBimestre: 4,
    titulo: '4.° Bimestre · Cierre de Ciclo',
    tituloCorto: '4.° Bimestre · Cierre',
    alcanceLabel: 'Boletín + Informes Ciclo Final',
    tipoInforme: 'CICLO_FINAL',
    requiereAsistenciasB4: true,
    incluyeNivelInicial: true,
    carpetaSufijo: 'CIERRE',
  },
};

export const HITOS_DESCARGA_LIST: HitoDescargaMeta[] = [
  HITOS_DESCARGA_META.B1,
  HITOS_DESCARGA_META.B2,
  HITOS_DESCARGA_META.B3,
  HITOS_DESCARGA_META.B4,
];

export const isValidHitoDescargaCodigo = (
  value: string | null | undefined,
): value is HitoDescargaCodigo => (
  value === 'B1' || value === 'B2' || value === 'B3' || value === 'B4'
);

export type RequisitoDescargaTipo = 'boletin' | 'asistencias_b4' | 'informe';

export interface RequisitoDescarga {
  key: string;
  tipo: RequisitoDescargaTipo;
  etiqueta: string;
  etapa: CanonicalWorkflowStage;
  etapaLabel?: string;
  completados: number;
  total: number;
  unitLabel: string;
  cumplido: boolean;
  motivoPendiente?: string;
  instanciaId?: string | null;
  materiaId?: string | null;
  periodoId?: string | null;
  rutaDestino: string;
}

export interface CursoHitoDescargaRow {
  cursoId: string;
  cursoNombre: string;
  nivel: 'INICIAL' | 'PRIMARIO';
  orden: number;
  turno: string;
  periodoId: string | null;
  requisitos: RequisitoDescarga[];
  cumplidosCount: number;
  totalRequisitos: number;
  habilitado: boolean;
  faltantesResumen: string[];
}

export interface TableroDescargasData {
  hito: HitoDescargaMeta;
  cicloId: string;
  cicloAno: number;
  periodoId: string | null;
  periodoNombre: string | null;
  cursos: CursoHitoDescargaRow[];
}

export interface DocumentoPaquetePlan {
  id: string;
  kind: 'boletin' | 'informe';
  etiqueta: string;
  inscripcionId: string;
  periodoId?: string;
  instanciaId?: string;
}

export interface BloqueoPaqueteAlumno {
  fuente: string;
  mensaje: string;
  rutaDestino?: string;
}

export interface AlumnoPaqueteVerificacion {
  inscripcionId: string;
  nombreCompleto: string;
  apellidos: string;
  nombres: string;
  folderName: string;
  numeroOrden: number | null;
  documentos: DocumentoPaquetePlan[];
  bloqueos: BloqueoPaqueteAlumno[];
  listo: boolean;
}

export interface AlumnoPaqueteExcluido {
  inscripcionId: string;
  nombreCompleto: string;
  fuentesExcluidas: string[];
}

export interface VerificacionPaqueteCurso {
  cursoId: string;
  cursoNombre: string;
  nivel: 'INICIAL' | 'PRIMARIO';
  cicloAno: number;
  hito: HitoDescargaMeta;
  rootFolderName: string;
  zipFilename: string;
  totalAlumnosEvaluables: number;
  totalDocumentos: number;
  alumnos: AlumnoPaqueteVerificacion[];
  alumnosBloqueados: AlumnoPaqueteVerificacion[];
  alumnosExcluidos: AlumnoPaqueteExcluido[];
  erroresCurso: string[];
  habilitadoParaExportar: boolean;
}

export function formatCursoPackageRootFolder(
  cursoNombre: string,
  hito: HitoDescargaMeta,
  cicloAno: number,
): string {
  return sanitizePathSegment(`${cursoNombre} - ${hito.carpetaSufijo} ${cicloAno}`, 80);
}

export function formatCursoPackageZipFilename(
  cursoNombre: string,
  hito: HitoDescargaMeta,
  cicloAno: number,
): string {
  return `${sanitizePdfFilename(`${cursoNombre} - PAQUETE ${hito.carpetaSufijo} ${cicloAno}`, 120)}.zip`;
}

export function formatStudentFolderName(
  apellidos: string,
  nombres: string,
  fallbackNombreCompleto: string,
): string {
  const joined = [apellidos.trim(), nombres.trim()].filter(Boolean).join(', ');
  return sanitizePathSegment(joined || fallbackNombreCompleto, 70);
}

export interface ControlEnvioAlumnoResultado {
  folderName: string;
  nombreCompleto: string;
  archivos: string[];
}

export function buildControlEnvioText(params: {
  verificacion: VerificacionPaqueteCurso;
  exportadoEn: Date;
  destinoLabel: string;
  resultadosPorAlumno: ControlEnvioAlumnoResultado[];
}): string {
  const { verificacion, exportadoEn, destinoLabel, resultadosPorAlumno } = params;
  const fechaTexto = exportadoEn.toLocaleString('es-AR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
  const totalArchivos = resultadosPorAlumno.reduce((acc, item) => acc + item.archivos.length, 0);

  const lines: string[] = [
    'COLEGIO CRECER Y SER — CONTROL DE ENVÍO',
    '========================================',
    `Curso: ${verificacion.cursoNombre}`,
    `Período: ${verificacion.hito.titulo} (${verificacion.hito.alcanceLabel})`,
    `Ciclo lectivo: ${verificacion.cicloAno}`,
    `Exportado: ${fechaTexto}`,
    `Destino: ${destinoLabel}`,
    `Alumnos incluidos: ${resultadosPorAlumno.length}`,
    `PDFs generados: ${totalArchivos}`,
    '',
    'ALUMNOS EXPORTADOS (1 CARPETA POR ALUMNO)',
    '-----------------------------------------',
  ];

  resultadosPorAlumno.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.folderName} (${item.archivos.length} PDF)`);
    item.archivos.forEach((archivo) => {
      lines.push(`   - ${archivo}`);
    });
  });

  if (verificacion.alumnosExcluidos.length > 0) {
    lines.push('');
    lines.push('ALUMNOS NO EVALUABLES / EXCLUIDOS EN ALGUNA INSTANCIA');
    lines.push('-----------------------------------------------------');
    verificacion.alumnosExcluidos.forEach((excluido) => {
      lines.push(`- ${excluido.nombreCompleto} (${excluido.fuentesExcluidas.join(', ')})`);
    });
  }

  return `${lines.join('\r\n')}\r\n`;
}
