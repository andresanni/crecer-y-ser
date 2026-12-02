import { useCallback } from 'react';
import { ClientResponseError } from 'pocketbase';
import {
  type BatchStudentReviewItem,
  type PreparedStudentPdf,
  SharedBatchPdfModal,
} from '../../../shared/pdf';
import {
  DocumentPdfError,
  downloadDocumentProof,
  formatBulletinPdfBaseName,
  formatBulletinZipFilename,
  getDocumentSnapshot,
} from '../services/documentSnapshot.service';
import { getStaffGradebookReview } from '../services/gradebookDataSource.service';
import { classifyDocumentPreparation } from '../utils/documentReadiness';

export default function BatchDocumentModal({
  cursoId,
  periodoId,
  cursoNombre,
  onClose,
  onReview,
  onOpenAsistenciasB4,
}: {
  cursoId: string;
  periodoId: string;
  cursoNombre: string;
  onClose: () => void;
  onReview?: (inscripcionId: string) => void;
  onOpenAsistenciasB4?: () => void;
}) {
  const loadCourseReview = useCallback(
    async (signal: AbortSignal) => {
      const review = await getStaffGradebookReview(cursoId, periodoId, signal);
      const items: BatchStudentReviewItem[] = review.boletines.map((item) => {
        const readiness = classifyDocumentPreparation(item.preparacionDocumental);
        return {
          inscripcionId: item.inscripcionId,
          nombreCompleto: item.nombreCompleto,
          documentalCompleta: !readiness.hasDocumentIssues,
          mensajesFaltantesDocumentales: readiness.documentIssues.map((issue) => issue.mensaje),
          pendienteEtapa: readiness.hasPendingFinalAttendanceStage,
          motivosPendienteEtapa: readiness.finalAttendanceIssues.map((issue) => issue.mensaje),
          elegiblePorVisado: Boolean(item.elegibilidadPdf?.elegiblePorVisados),
          motivosVisado: item.elegibilidadPdf?.motivos || [],
          visadoIndeterminado: !item.elegibilidadPdf,
        };
      });
      return {
        alumnosSinIncorporar: review.alumnosSinIncorporar,
        items,
      };
    },
    [cursoId, periodoId],
  );

  const prepareStudentPdf = useCallback(
    async (inscripcionId: string, signal: AbortSignal) => {
      const snapshot = await getDocumentSnapshot(inscripcionId, periodoId, signal);
      signal.throwIfAborted();
      const pdf = await downloadDocumentProof(inscripcionId, periodoId, snapshot.huella, signal);
      return {
        inscripcionId,
        huella: snapshot.huella,
        baseFilename: formatBulletinPdfBaseName(snapshot.datos),
        bytes: pdf.bytes || new Uint8Array(),
        zipFilename: formatBulletinZipFilename(snapshot.datos),
      };
    },
    [periodoId],
  );

  const revalidateStudentPdf = useCallback(
    async (prepared: PreparedStudentPdf, signal: AbortSignal) => {
      const current = await getDocumentSnapshot(prepared.inscripcionId, periodoId, signal);
      if (
        current.huella !== prepared.huella ||
        (current.datos?.curso && current.datos.curso.id !== cursoId)
      ) {
        throw new DocumentPdfError(
          'Un boletín del lote cambió o dejó de estar disponible. Volvé a preparar el lote.',
          409,
        );
      }
    },
    [cursoId, periodoId],
  );

  const isMissingApprovalError = useCallback(
    (cause: unknown) =>
      cause instanceof ClientResponseError &&
      cause.response?.elegibilidadPdf?.elegiblePorVisados === false,
    [],
  );

  return (
    <SharedBatchPdfModal
      title={`PDFs del curso · ${cursoNombre}`}
      itemSingularLabel="boletín"
      itemPluralLabel="boletín(es)"
      maxItemsErrorMessage="El lote admite hasta 100 boletines por curso."
      emptyCourseMessage="No hay boletines en este curso."
      loadingCourseMessage="Consultando boletines…"
      missingApprovalFallbackMessage="Actualizá el curso para comprobar el visado."
      fallbackReadErrorMessage="No se pudo consultar el boletín."
      fallbackPrepareErrorMessage="No se pudo preparar el boletín."
      loadCourseReview={loadCourseReview}
      prepareStudentPdf={prepareStudentPdf}
      revalidateStudentPdf={revalidateStudentPdf}
      isMissingApprovalError={isMissingApprovalError}
      pendingStageTagLabel="Falta 2.ª etapa (asistencias)"
      pendingStageAlertTitle={(pendingCount, totalCount) =>
        pendingCount === totalCount && totalCount > 0
          ? 'Emisión de PDF en espera de asistencias finales (2.ª etapa de 4.° bimestre).'
          : `${pendingCount} boletín(es) en espera de asistencias finales (2.ª etapa de 4.° bimestre).`
      }
      pendingStageAlertDescription="Podés visar las calificaciones normalmente. Los PDFs se habilitarán cuando se completen y entreguen las asistencias finales del curso."
      pendingStageActionLabel={onOpenAsistenciasB4 ? 'Ir a Asistencias finales' : undefined}
      onPendingStageAction={onOpenAsistenciasB4}
      onClose={onClose}
      onReview={onReview}
    />
  );
}
