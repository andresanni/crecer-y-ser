import { useCallback, useEffect, useRef, useState } from 'react';
import { FileZipOutlined, FolderOpenOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Modal,
  Progress,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { ClientResponseError } from 'pocketbase';
import { RefreshSyncButton } from '../ui';
import {
  isDirectoryExportSupported,
  isDirectoryPickerAbortError,
  pickExportBaseDirectory,
  writePdfArchiveToDirectory,
} from './pdfDirectoryWriter';
import { describePdfError, PdfGenerationError } from './pdfError';
import {
  buildInMemoryPdfZip,
  stripZipExtension,
  triggerBlobDownload,
} from './pdfZipBuilder';

export type BatchRowStatus =
  | 'Por comprobar'
  | 'Procesando PDF…'
  | 'PDF listo'
  | 'Falta visar'
  | 'Revisar datos'
  | 'Pendiente de etapa'
  | 'Reintentar';

export interface BatchStudentReviewItem {
  inscripcionId: string;
  nombreCompleto: string;
  documentalCompleta: boolean;
  mensajesFaltantesDocumentales: string[];
  pendienteEtapa?: boolean;
  motivosPendienteEtapa?: string[];
  elegiblePorVisado: boolean;
  motivosVisado: string[];
  visadoIndeterminado?: boolean;
}

export interface PreparedStudentPdf {
  inscripcionId: string;
  huella: string;
  baseFilename: string;
  bytes: Uint8Array;
  zipFilename: string;
}

export interface SharedBatchPdfModalProps {
  title: string;
  itemSingularLabel: string;
  itemPluralLabel: string;
  maxItemsErrorMessage: string;
  emptyCourseMessage: string;
  loadingCourseMessage: string;
  missingApprovalFallbackMessage: string;
  fallbackReadErrorMessage: string;
  fallbackPrepareErrorMessage: string;
  loadCourseReview: (signal: AbortSignal) => Promise<{
    alumnosSinIncorporar: number;
    items: BatchStudentReviewItem[];
  }>;
  prepareStudentPdf: (
    inscripcionId: string,
    signal: AbortSignal,
  ) => Promise<PreparedStudentPdf>;
  revalidateStudentPdf?: (
    prepared: PreparedStudentPdf,
    signal: AbortSignal,
  ) => Promise<void>;
  isMissingApprovalError?: (cause: unknown) => boolean;
  pendingStageTagLabel?: string;
  pendingStageAlertTitle?: (pendingCount: number, totalCount: number) => string;
  pendingStageAlertDescription?: string;
  pendingStageActionLabel?: string;
  onPendingStageAction?: () => void;
  onClose: () => void;
  onReview?: (inscripcionId: string) => void;
}

interface BatchRow {
  id: string;
  nombre: string;
  estado: BatchRowStatus;
  motivo?: string;
}

export function SharedBatchPdfModal({
  title,
  itemSingularLabel,
  itemPluralLabel,
  maxItemsErrorMessage,
  emptyCourseMessage,
  loadingCourseMessage,
  missingApprovalFallbackMessage,
  fallbackReadErrorMessage,
  fallbackPrepareErrorMessage,
  loadCourseReview,
  prepareStudentPdf,
  revalidateStudentPdf,
  isMissingApprovalError,
  pendingStageTagLabel,
  pendingStageAlertTitle,
  pendingStageAlertDescription,
  pendingStageActionLabel,
  onPendingStageAction,
  onClose,
  onReview,
}: SharedBatchPdfModalProps) {
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [preparedPdfs, setPreparedPdfs] = useState<PreparedStudentPdf[]>([]);
  const [operation, setOperation] = useState<'pdfs' | 'zip' | 'folder' | null>('pdfs');
  const busy = operation !== null;
  const [reviewLoading, setReviewLoading] = useState(true);
  const [error, setError] = useState('');
  const [exportSuccess, setExportSuccess] = useState('');
  const [extra, setExtra] = useState(0);
  const [pendingStageTotal, setPendingStageTotal] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const directorySupported = isDirectoryExportSupported();

  const prepare = useCallback(async () => {
    if (controller.current && !controller.current.signal.aborted) return;
    const current = new AbortController();
    controller.current = current;
    setOperation('pdfs');
    setReviewLoading(true);
    setError('');
    setExportSuccess('');
    setRows([]);
    setPreparedPdfs([]);
    setExtra(0);
    setPendingStageTotal(0);
    try {
      const review = await loadCourseReview(current.signal);
      if (current.signal.aborted) return;
      setReviewLoading(false);
      setExtra(review.alumnosSinIncorporar);
      setPendingStageTotal(review.items.filter((item) => item.pendienteEtapa).length);
      if (review.items.length > 100) {
        throw new Error(maxItemsErrorMessage);
      }
      setRows(
        review.items.map((item) => ({
          id: item.inscripcionId,
          nombre: item.nombreCompleto,
          estado: 'Por comprobar',
        })),
      );
      for (const item of review.items) {
        current.signal.throwIfAborted();
        const update = (estado: BatchRowStatus, motivo?: string) =>
          setRows((previous) =>
            previous.map((row) =>
              row.id === item.inscripcionId ? { ...row, estado, motivo } : row,
            ),
          );
        if (!item.documentalCompleta) {
          update('Revisar datos', item.mensajesFaltantesDocumentales.join(' '));
          continue;
        }
        if (!item.elegiblePorVisado) {
          update(
            item.visadoIndeterminado ? 'Revisar datos' : 'Falta visar',
            item.motivosVisado.join(' ') || missingApprovalFallbackMessage,
          );
          continue;
        }
        if (item.pendienteEtapa) {
          update('Pendiente de etapa', (item.motivosPendienteEtapa || []).join(' '));
          continue;
        }
        update('Procesando PDF…');
        try {
          const prepared = await prepareStudentPdf(item.inscripcionId, current.signal);
          current.signal.throwIfAborted();
          setPreparedPdfs((previous) => [...previous, prepared]);
          update('PDF listo');
        } catch (cause) {
          if (current.signal.aborted) return;
          if (cause instanceof PdfGenerationError && cause.status === 429) {
            setError(
              'El servicio está terminando otro PDF. Esperá unos segundos y seleccioná Actualizar PDFs del curso.',
            );
          }
          const needsReview =
            (cause instanceof ClientResponseError || cause instanceof PdfGenerationError) &&
            cause.status === 422;
          const missingApproval = isMissingApprovalError
            ? isMissingApprovalError(cause)
            : false;
          update(
            missingApproval ? 'Falta visar' : needsReview ? 'Revisar datos' : 'Reintentar',
            describePdfError(cause, fallbackReadErrorMessage, fallbackPrepareErrorMessage),
          );
        }
      }
    } catch (cause) {
      if (!current.signal.aborted) {
        setError(describePdfError(cause, fallbackReadErrorMessage, fallbackPrepareErrorMessage));
      }
    } finally {
      if (!current.signal.aborted && controller.current === current) {
        setOperation(null);
        setReviewLoading(false);
        controller.current = null;
      }
    }
  }, [
    fallbackPrepareErrorMessage,
    fallbackReadErrorMessage,
    isMissingApprovalError,
    loadCourseReview,
    maxItemsErrorMessage,
    missingApprovalFallbackMessage,
    prepareStudentPdf,
  ]);

  useEffect(() => {
    const start = window.setTimeout(() => void prepare(), 0);
    return () => {
      window.clearTimeout(start);
      controller.current?.abort();
    };
  }, [prepare]);

  const download = async () => {
    if (controller.current || !preparedPdfs.length) return;
    const current = new AbortController();
    controller.current = current;
    setOperation('zip');
    setError('');
    setExportSuccess('');
    try {
      if (revalidateStudentPdf) {
        for (const prepared of preparedPdfs) {
          current.signal.throwIfAborted();
          await revalidateStudentPdf(prepared, current.signal);
        }
      }
      current.signal.throwIfAborted();
      const zipFilename =
        preparedPdfs[preparedPdfs.length - 1]?.zipFilename || 'DOCUMENTOS.zip';
      const blob = buildInMemoryPdfZip(
        preparedPdfs.map((item) => ({
          baseFilename: item.baseFilename,
          bytes: item.bytes,
        })),
        { rootFolder: stripZipExtension(zipFilename) },
      );
      triggerBlobDownload(blob, zipFilename);
    } catch (cause) {
      if (!current.signal.aborted) {
        setError(describePdfError(cause, fallbackReadErrorMessage, fallbackPrepareErrorMessage));
      }
    } finally {
      if (!current.signal.aborted) {
        setOperation(null);
        controller.current = null;
      }
    }
  };

  const saveToDirectory = async () => {
    if (controller.current || !preparedPdfs.length) return;
    let baseHandle;
    try {
      baseHandle = await pickExportBaseDirectory('cys-course-batch');
    } catch (cause) {
      if (isDirectoryPickerAbortError(cause)) return;
      setError(describePdfError(cause, fallbackReadErrorMessage, fallbackPrepareErrorMessage));
      return;
    }

    const current = new AbortController();
    controller.current = current;
    setOperation('folder');
    setError('');
    setExportSuccess('');
    try {
      if (revalidateStudentPdf) {
        for (const prepared of preparedPdfs) {
          current.signal.throwIfAborted();
          await revalidateStudentPdf(prepared, current.signal);
        }
      }
      current.signal.throwIfAborted();
      const zipFilename =
        preparedPdfs[preparedPdfs.length - 1]?.zipFilename || 'DOCUMENTOS.zip';
      const { writtenCount, rootFolderName } = await writePdfArchiveToDirectory(
        baseHandle,
        preparedPdfs.map((item) => ({
          baseFilename: item.baseFilename,
          bytes: item.bytes,
        })),
        { rootFolder: stripZipExtension(zipFilename) },
      );
      setExportSuccess(
        `Se guardaron ${writtenCount} PDF(s) en la carpeta «${rootFolderName}».`,
      );
    } catch (cause) {
      if (!current.signal.aborted && !isDirectoryPickerAbortError(cause)) {
        setError(describePdfError(cause, fallbackReadErrorMessage, fallbackPrepareErrorMessage));
      }
    } finally {
      if (!current.signal.aborted) {
        setOperation(null);
        controller.current = null;
      }
    }
  };

  const close = () => {
    controller.current?.abort();
    onClose();
  };

  const processed = rows.filter(
    (row) => row.estado !== 'Por comprobar' && row.estado !== 'Procesando PDF…',
  ).length;
  const pendingApproval = rows.filter((row) => row.estado === 'Falta visar').length;
  const needsReview = rows.filter((row) => row.estado === 'Revisar datos').length;
  const pendingStage = rows.filter((row) => row.estado === 'Pendiente de etapa').length;
  const failed = rows.filter((row) => row.estado === 'Reintentar').length;
  const itemDisplayLabel =
    itemPluralLabel ||
    (itemSingularLabel.endsWith('n')
      ? `${itemSingularLabel}(es)`
      : `${itemSingularLabel}(s)`);

  return (
    <Modal
      open
      centered
      title={title}
      width={850}
      onCancel={close}
      footer={
        <Space wrap>
          <Button onClick={close}>{busy ? 'Interrumpir y cerrar' : 'Cerrar'}</Button>
          {directorySupported && (
            <Button
              type="primary"
              icon={<FolderOpenOutlined aria-hidden="true" />}
              loading={operation === 'folder'}
              disabled={busy || !preparedPdfs.length}
              onClick={() => void saveToDirectory()}
            >
              {operation === 'folder' ? 'Guardando…' : 'Guardar'}
            </Button>
          )}
          <Button
            type={directorySupported ? 'default' : 'primary'}
            icon={<FileZipOutlined aria-hidden="true" />}
            loading={operation === 'zip'}
            disabled={busy || !preparedPdfs.length}
            onClick={() => void download()}
          >
            {operation === 'zip'
              ? 'Generando ZIP…'
              : `Descargar ZIP (${preparedPdfs.length})`}
          </Button>
        </Space>
      }
    >
      <Space orientation="vertical" size={10} style={{ width: '100%' }}>
        {!!error && <Alert type="error" showIcon title={error} />}
        {!!exportSuccess && <Alert type="success" showIcon title={exportSuccess} />}
        {!!extra && (
          <Alert
            type="warning"
            showIcon
            title={`${extra} alumno(s) todavía no incorporados a la revisión: no se incluirán.`}
          />
        )}
        {!!pendingStageTotal && (
          <Alert
            type="info"
            showIcon
            title={
              pendingStageAlertTitle
                ? pendingStageAlertTitle(pendingStageTotal, rows.length)
                : `${pendingStageTotal} ${itemDisplayLabel} en espera de completar una etapa pendiente antes de descargar.`
            }
            description={pendingStageAlertDescription}
            action={
              pendingStageActionLabel && onPendingStageAction ? (
                <Button size="small" onClick={onPendingStageAction}>
                  {pendingStageActionLabel}
                </Button>
              ) : undefined
            }
          />
        )}
        {!!pendingApproval && (
          <Alert
            type="warning"
            showIcon
            title={`${pendingApproval} ${itemDisplayLabel} pendientes de visado. La descarga incluirá sólo los PDFs listos.`}
          />
        )}
        {!!needsReview && (
          <Alert
            type="warning"
            showIcon
            title={`${needsReview} ${itemDisplayLabel} requieren revisar sus datos antes de descargar.`}
          />
        )}
        {!!failed && (
          <Alert
            type="error"
            showIcon
            title={`No se pudieron obtener ${failed} PDF(s). Podés volver a intentarlo con Actualizar PDFs del curso.`}
          />
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            {rows.length > 0 && (
              <Progress
                percent={rows.length ? Math.round((processed / rows.length) * 100) : 0}
                status={
                  operation === 'pdfs'
                    ? 'active'
                    : failed || error
                      ? 'exception'
                      : pendingApproval || needsReview || pendingStage
                        ? 'normal'
                        : undefined
                }
              />
            )}
          </div>
          <RefreshSyncButton
            loading={operation === 'pdfs'}
            disabled={busy}
            tooltip="Actualizar PDFs del curso"
            onClick={() => void prepare()}
          />
        </div>
        {operation !== 'pdfs' && preparedPdfs.length > 0 && (
          <Typography.Text>{preparedPdfs.length} PDFs listos para descargar.</Typography.Text>
        )}
        <Table<BatchRow>
          loading={reviewLoading}
          locale={{
            emptyText: reviewLoading
              ? loadingCourseMessage
              : error
                ? 'No se pudo consultar el curso.'
                : emptyCourseMessage,
          }}
          size="small"
          rowKey="id"
          dataSource={rows}
          pagination={false}
          columns={[
            { title: 'Alumno/a', dataIndex: 'nombre' },
            {
              title: 'Estado',
              dataIndex: 'estado',
              render: (estado: BatchRowStatus, row) => (
                <Space wrap>
                  <Tooltip title={row.motivo}>
                    <Tag
                      color={
                        estado === 'PDF listo'
                          ? 'success'
                          : estado === 'Reintentar'
                            ? 'error'
                            : estado === 'Falta visar' || estado === 'Revisar datos'
                              ? 'warning'
                              : estado === 'Pendiente de etapa'
                                ? 'blue'
                                : 'processing'
                      }
                    >
                      {estado === 'Pendiente de etapa' && pendingStageTagLabel
                        ? pendingStageTagLabel
                        : estado}
                    </Tag>
                  </Tooltip>
                  {estado === 'Revisar datos' && onReview && (
                    <Button
                      size="small"
                      onClick={() => {
                        onClose();
                        onReview(row.id);
                      }}
                    >
                      Completar datos
                    </Button>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Space>
    </Modal>
  );
}
