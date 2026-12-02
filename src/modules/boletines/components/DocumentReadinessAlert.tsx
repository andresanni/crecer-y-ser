import { Alert, Button, Space } from 'antd';
import type { DocumentPreparation } from '../services/gradebookDataSource.service';
import { classifyDocumentPreparation } from '../utils/documentReadiness';

export function DocumentReadinessAlert({ preparation, disabled, onStudent, onSupport, onCursada, onAsistenciasB4, onRefresh }: {
  preparation?: DocumentPreparation;
  disabled: boolean;
  onStudent: (section: 'alumno' | 'responsable' | 'vinculos') => void;
  onSupport: (term: number) => void;
  onCursada?: () => void;
  onAsistenciasB4?: () => void;
  onRefresh: () => void;
}) {
  if (!preparation) return <Alert type="info" showIcon title="Preparación del PDF pendiente de comprobar" action={<Button onClick={onRefresh}>Actualizar</Button>} />;
  if (preparation.completa) return null;

  const {
    hasDocumentIssues,
    hasPendingFinalAttendanceStage,
    documentIssues,
  } = classifyDocumentPreparation(preparation);

  const supportTerms = [...new Set(documentIssues.filter(issue => issue.origen === 'apoyos' && issue.bimestre).map(issue => issue.bimestre!))];

  const documentIssuesAlert = hasDocumentIssues ? (
    <Alert
      type="warning"
      showIcon
      title="Faltan datos para el PDF"
      description={
        <Space orientation="vertical">
          <ul>{documentIssues.map(issue => <li key={issue.campo}>{issue.mensaje}</li>)}</ul>
          <Space wrap>
            {documentIssues.some(issue => issue.origen === 'alumno') && <Button disabled={disabled} onClick={() => onStudent('alumno')}>Completar ficha</Button>}
            {documentIssues.some(issue => issue.origen === 'responsable') && <Button disabled={disabled} onClick={() => onStudent(documentIssues.some(issue => issue.campo === 'responsable.vinculo') ? 'vinculos' : 'responsable')}>Revisar responsable</Button>}
            {supportTerms.map(term => <Button key={term} disabled={disabled} onClick={() => onSupport(term)}>Revisar apoyos · {term}.º bimestre</Button>)}
            {documentIssues.some(issue => issue.origen === 'cursada') && onCursada && <Button disabled={disabled} onClick={onCursada}>Completar evaluaciones y pases</Button>}
          </Space>
        </Space>
      }
    />
  ) : null;

  const finalAttendanceStageAlert = hasPendingFinalAttendanceStage ? (
    <Alert
      type="info"
      showIcon
      title="PDF en espera de asistencias finales (2.ª etapa de 4.° bimestre)"
      description={
        hasDocumentIssues
          ? 'Podés avanzar con el visado de calificaciones normalmente. Además de los datos pendientes arriba, el PDF de 4.° bimestre requiere completar y entregar las asistencias finales del curso.'
          : 'Los datos documentales del alumno están completos y podés visar este boletín normalmente. El PDF se habilitará cuando se entreguen las asistencias finales de 4.° bimestre.'
      }
      action={
        onAsistenciasB4 ? (
          <Button disabled={disabled} onClick={onAsistenciasB4}>
            Ir a Asistencias finales
          </Button>
        ) : undefined
      }
    />
  ) : null;

  if (documentIssuesAlert && finalAttendanceStageAlert) {
    return (
      <Space orientation="vertical" size="small" style={{ width: '100%' }}>
        {documentIssuesAlert}
        {finalAttendanceStageAlert}
      </Space>
    );
  }

  return documentIssuesAlert || finalAttendanceStageAlert;
}
