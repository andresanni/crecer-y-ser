import type { DocumentPreparation } from '../services/gradebookDataSource.service';

export type DocumentPreparationIssue = DocumentPreparation['faltantes'][number];

export interface ClassifiedDocumentPreparation {
  hasDocumentIssues: boolean;
  hasPendingFinalAttendanceStage: boolean;
  documentIssues: DocumentPreparationIssue[];
  finalAttendanceIssues: DocumentPreparationIssue[];
}

export function classifyDocumentPreparation(
  preparation?: DocumentPreparation,
): ClassifiedDocumentPreparation {
  const issues = preparation?.faltantes ?? [];
  const documentIssues = issues.filter((issue) => issue.origen !== 'asistencias_b4');
  const finalAttendanceIssues = issues.filter((issue) => issue.origen === 'asistencias_b4');
  return {
    hasDocumentIssues: documentIssues.length > 0,
    hasPendingFinalAttendanceStage: finalAttendanceIssues.length > 0,
    documentIssues,
    finalAttendanceIssues,
  };
}
