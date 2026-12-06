import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  FileZipOutlined,
  FolderOpenOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Modal,
  Progress,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useNavigate } from 'react-router-dom';
import { RefreshSyncButton } from '../../../shared/ui';
import {
  buildInMemoryPdfZip,
  createScopedDirectoryWriter,
  describePdfError,
  isDirectoryExportSupported,
  isDirectoryPickerAbortError,
  pickExportBaseDirectory,
  triggerBlobDownload,
  type InMemoryPdfEntry,
} from '../../../shared/pdf';
import {
  buildControlEnvioText,
  type AlumnoPaqueteVerificacion,
  type ControlEnvioAlumnoResultado,
  type CursoHitoDescargaRow,
  type HitoDescargaMeta,
  type VerificacionPaqueteCurso,
} from '../models/descarga.model';
import { descargasService } from '../services/descargas.service';
import styles from './PaqueteCursoModal.module.css';

const { Text } = Typography;
const MAX_PACKAGE_ZIP_BYTES = 250 * 1024 * 1024;

type StudentExportState =
  | 'listo'
  | 'bloqueado'
  | 'generando'
  | 'completado'
  | 'error';

interface StudentProgressRecord {
  estado: StudentExportState;
  hechos: number;
  total: number;
  errorMensaje?: string;
}

interface PaqueteCursoModalProps {
  row: CursoHitoDescargaRow;
  hito: HitoDescargaMeta;
  cicloAno: number;
  onClose: () => void;
  onMilestoneInvalidated?: () => void;
}

export function PaqueteCursoModal({
  row,
  hito,
  cicloAno,
  onClose,
  onMilestoneInvalidated,
}: PaqueteCursoModalProps) {
  const navigate = useNavigate();
  const [verifying, setVerifying] = useState(true);
  const [verificacion, setVerificacion] = useState<VerificacionPaqueteCurso | null>(null);
  const [verifyError, setVerifyError] = useState('');
  const [exportMode, setExportMode] = useState<'folder' | 'zip' | null>(null);
  const [exportError, setExportError] = useState('');
  const [exportSuccess, setExportSuccess] = useState('');
  const [completedDocs, setCompletedDocs] = useState(0);
  const [studentProgress, setStudentProgress] = useState<Record<string, StudentProgressRecord>>({});
  const verifyControllerRef = useRef<AbortController | null>(null);
  const exportControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const rowRef = useRef(row);
  const onMilestoneInvalidatedRef = useRef(onMilestoneInvalidated);
  const directorySupported = isDirectoryExportSupported();
  const exporting = exportMode !== null;

  useEffect(() => {
    rowRef.current = row;
    onMilestoneInvalidatedRef.current = onMilestoneInvalidated;
  }, [onMilestoneInvalidated, row]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      verifyControllerRef.current?.abort();
      exportControllerRef.current?.abort();
    };
  }, []);

  const runVerification = useCallback(async () => {
    verifyControllerRef.current?.abort();
    const current = new AbortController();
    verifyControllerRef.current = current;

    setVerifying(true);
    setVerifyError('');
    setExportError('');
    setExportSuccess('');
    setCompletedDocs(0);

    try {
      const result = await descargasService.verifyCoursePackage(
        rowRef.current,
        hito,
        cicloAno,
        current.signal,
      );
      if (current.signal.aborted || !mountedRef.current) return;

      const initialProgress: Record<string, StudentProgressRecord> = {};
      for (const student of result.alumnos) {
        initialProgress[student.inscripcionId] = {
          estado: student.listo ? 'listo' : 'bloqueado',
          hechos: 0,
          total: student.documentos.length,
        };
      }
      setVerificacion(result);
      setStudentProgress(initialProgress);
      if (!result.habilitadoParaExportar) {
        onMilestoneInvalidatedRef.current?.();
      }
    } catch (cause) {
      if (!current.signal.aborted && mountedRef.current) {
        setVerifyError(
          describePdfError(
            cause,
            'No se pudo verificar el estado documental del curso.',
            'No se pudo verificar el paquete del curso.',
          ),
        );
      }
    } finally {
      if (verifyControllerRef.current === current) {
        verifyControllerRef.current = null;
        if (mountedRef.current) {
          setVerifying(false);
        }
      }
    }
  }, [cicloAno, hito]);

  useEffect(() => {
    const timer = window.setTimeout(() => void runVerification(), 0);
    return () => {
      window.clearTimeout(timer);
      verifyControllerRef.current?.abort();
    };
  }, [runVerification, row.cursoId]);

  const handleClose = () => {
    verifyControllerRef.current?.abort();
    exportControllerRef.current?.abort();
    onClose();
  };

  const resetProgressForExport = (target: VerificacionPaqueteCurso) => {
    const next: Record<string, StudentProgressRecord> = {};
    for (const student of target.alumnos) {
      next[student.inscripcionId] = {
        estado: 'listo',
        hechos: 0,
        total: student.documentos.length,
      };
    }
    setStudentProgress(next);
    setCompletedDocs(0);
    setExportError('');
    setExportSuccess('');
  };

  const executeExport = async (mode: 'folder' | 'zip') => {
    if (!verificacion || !verificacion.habilitadoParaExportar || exporting || verifying) {
      return;
    }

    let directoryHandle = null;
    if (mode === 'folder') {
      try {
        directoryHandle = await pickExportBaseDirectory('cys-descargas-masivas');
      } catch (cause) {
        if (isDirectoryPickerAbortError(cause)) return;
        setExportError(
          describePdfError(
            cause,
            'No se pudo abrir la carpeta seleccionada.',
            'No se pudo acceder a la carpeta local.',
          ),
        );
        return;
      }
    }

    const current = new AbortController();
    exportControllerRef.current = current;
    setExportMode(mode);
    resetProgressForExport(verificacion);

    try {
      const directoryWriter =
        mode === 'folder' && directoryHandle
          ? await createScopedDirectoryWriter(directoryHandle, verificacion.rootFolderName)
          : null;

      const zipEntries: InMemoryPdfEntry[] = [];
      const resultadosPorAlumno: ControlEnvioAlumnoResultado[] = [];
      let doneCount = 0;

      for (const student of verificacion.alumnos) {
        current.signal.throwIfAborted();
        setStudentProgress((prev) => ({
          ...prev,
          [student.inscripcionId]: {
            estado: 'generando',
            hechos: 0,
            total: student.documentos.length,
          },
        }));

        const archivosAlumno: string[] = [];
        let folderNameForStudent = student.folderName;
        let studentDone = 0;

        try {
          for (const docPlan of student.documentos) {
            current.signal.throwIfAborted();
            const generated = await descargasService.generatePackageDocument(
              docPlan,
              student.folderName,
              current.signal,
            );
            current.signal.throwIfAborted();
            folderNameForStudent = generated.studentFolderName || folderNameForStudent;

            const entry: InMemoryPdfEntry = {
              baseFilename: generated.baseFilename,
              bytes: generated.bytes,
              folderSegments: [folderNameForStudent],
            };

            if (directoryWriter) {
              await directoryWriter.writePdf(entry);
            } else {
              zipEntries.push(entry);
            }

            archivosAlumno.push(`${generated.baseFilename}.pdf`);
            studentDone += 1;
            doneCount += 1;
            setCompletedDocs(doneCount);
            setStudentProgress((prev) => ({
              ...prev,
              [student.inscripcionId]: {
                estado: 'generando',
                hechos: studentDone,
                total: student.documentos.length,
              },
            }));
          }
        } catch (cause) {
          if (current.signal.aborted) return;
          const reason = describePdfError(
            cause,
            'El documento dejó de estar disponible o cambió durante la generación.',
            'No se pudo generar uno de los PDFs del alumno.',
          );
          setStudentProgress((prev) => ({
            ...prev,
            [student.inscripcionId]: {
              estado: 'error',
              hechos: studentDone,
              total: student.documentos.length,
              errorMensaje: reason,
            },
          }));
          throw new Error(`${student.nombreCompleto}: ${reason}`, { cause });
        }

        resultadosPorAlumno.push({
          folderName: folderNameForStudent,
          nombreCompleto: student.nombreCompleto,
          archivos: archivosAlumno,
        });

        setStudentProgress((prev) => ({
          ...prev,
          [student.inscripcionId]: {
            estado: 'completado',
            hechos: studentDone,
            total: student.documentos.length,
          },
        }));
      }

      current.signal.throwIfAborted();

      const controlText = buildControlEnvioText({
        verificacion,
        exportadoEn: new Date(),
        destinoLabel: directoryWriter
          ? `Carpeta local · ${directoryWriter.rootFolderName}`
          : `Archivo ZIP · ${verificacion.zipFilename}`,
        resultadosPorAlumno,
      });

      if (directoryWriter) {
        await directoryWriter.writeTextFile({
          filename: '_Control_Envio.txt',
          content: controlText,
        });
        setExportSuccess(
          `Se guardaron ${doneCount} PDFs de ${resultadosPorAlumno.length} alumno(s) en la carpeta «${directoryWriter.rootFolderName}».`,
        );
      } else {
        const blob = buildInMemoryPdfZip(zipEntries, {
          rootFolder: verificacion.rootFolderName,
          textFiles: [{ filename: '_Control_Envio.txt', content: controlText }],
          maxTotalBytes: MAX_PACKAGE_ZIP_BYTES,
        });
        triggerBlobDownload(blob, verificacion.zipFilename);
        setExportSuccess(
          `Descarga iniciada: ${verificacion.zipFilename} (${doneCount} PDFs en ${resultadosPorAlumno.length} carpetas de alumnos).`,
        );
      }
    } catch (cause) {
      if (!current.signal.aborted && mountedRef.current && !isDirectoryPickerAbortError(cause)) {
        setExportError(
          describePdfError(
            cause,
            'Uno de los documentos cambió durante la exportación. Volvé a verificar el paquete.',
            'No se pudo completar la exportación del paquete.',
          ),
        );
        onMilestoneInvalidatedRef.current?.();
      }
    } finally {
      if (exportControllerRef.current === current) {
        exportControllerRef.current = null;
        if (mountedRef.current) {
          setExportMode(null);
        }
      }
    }
  };

  const totalDocs = verificacion?.totalDocumentos ?? 0;
  const percent = totalDocs > 0 ? Math.round((completedDocs / totalDocs) * 100) : 0;
  const canExport = Boolean(verificacion?.habilitadoParaExportar) && !verifying && !exporting;

  return (
    <Modal
      open
      centered
      width={880}
      title={`Paquete de envío · ${row.cursoNombre} (${hito.tituloCorto})`}
      onCancel={handleClose}
      footer={
        <Space wrap>
          <Button onClick={handleClose}>
            {exporting ? 'Interrumpir y cerrar' : 'Cerrar'}
          </Button>
          {directorySupported && (
            <Button
              type="primary"
              icon={<FolderOpenOutlined aria-hidden="true" />}
              loading={exportMode === 'folder'}
              disabled={!canExport}
              onClick={() => void executeExport('folder')}
            >
              {exportMode === 'folder' ? 'Guardando…' : 'Guardar'}
            </Button>
          )}
          <Button
            type={directorySupported ? 'default' : 'primary'}
            icon={<FileZipOutlined aria-hidden="true" />}
            loading={exportMode === 'zip'}
            disabled={!canExport}
            onClick={() => void executeExport('zip')}
          >
            {exportMode === 'zip' ? 'Generando ZIP…' : 'Descargar ZIP'}
          </Button>
        </Space>
      }
    >
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        {!!verifyError && <Alert type="error" showIcon title={verifyError} />}
        {!!exportError && <Alert type="error" showIcon title={exportError} />}
        {!!exportSuccess && <Alert type="success" showIcon title={exportSuccess} />}

        {verificacion ? (
          <div className={styles.summaryStrip}>
            <div className={styles.summaryMeta}>
              <Text strong>
                {verificacion.totalAlumnosEvaluables} alumno(s) · {verificacion.totalDocumentos} PDF(s) separados
              </Text>
              <Text type="secondary">
                Árbol: <span className={styles.folderCode}>{verificacion.rootFolderName}/Apellido, Nombre/*.pdf</span>
              </Text>
            </div>
            <Space size={8}>
              {verificacion.habilitadoParaExportar ? (
                <Tag color="success" icon={<CheckCircleOutlined />}>
                  Paquete completo verificado
                </Tag>
              ) : (
                <Tag color="warning" icon={<ExclamationCircleOutlined />}>
                  Descarga bloqueada por faltantes
                </Tag>
              )}
              <RefreshSyncButton
                loading={verifying}
                disabled={verifying || exporting}
                tooltip="Reverificar curso"
                onClick={() => void runVerification()}
              />
            </Space>
          </div>
        ) : !verifying ? (
          <div className={styles.summaryStrip}>
            <Text type="secondary">No se pudo verificar el curso.</Text>
            <RefreshSyncButton
              loading={verifying}
              disabled={verifying || exporting}
              tooltip="Reverificar curso"
              onClick={() => void runVerification()}
            />
          </div>
        ) : null}

        {verificacion && verificacion.erroresCurso.length > 0 && (
          <Alert
            type="warning"
            showIcon
            title="El paquete del curso todavía tiene requisitos pendientes"
            description={verificacion.erroresCurso.join(' · ')}
          />
        )}

        {verificacion && verificacion.alumnosBloqueados.length > 0 && (
          <Alert
            type="warning"
            showIcon
            title={`${verificacion.alumnosBloqueados.length} alumno(s) requieren corrección antes de habilitar el paquete completo`}
            description="La descarga masiva exige que todos los alumnos evaluables estén 100% completos y visados."
          />
        )}

        {(exporting || completedDocs > 0) && totalDocs > 0 && (
          <div>
            <Text type="secondary">
              {exporting
                ? `Generando PDFs (${completedDocs} de ${totalDocs})…`
                : `Completados ${completedDocs} de ${totalDocs} PDFs.`}
            </Text>
            <Progress
              percent={percent}
              status={exporting ? 'active' : exportError ? 'exception' : 'success'}
            />
          </div>
        )}

        <Table<AlumnoPaqueteVerificacion>
          size="small"
          rowKey="inscripcionId"
          loading={verifying}
          pagination={false}
          dataSource={verificacion?.alumnos || []}
          locale={{
            emptyText: verifying
              ? 'Verificando visados y datos documentales del curso…'
              : 'No hay alumnos evaluables en este curso.',
          }}
          columns={[
            {
              title: 'Carpeta del alumno',
              dataIndex: 'folderName',
              width: '32%',
              render: (folderName: string) => <Text strong>{folderName}</Text>,
            },
            {
              title: 'Documentos',
              key: 'documentos',
              width: '20%',
              render: (_, student) => {
                const progress = studentProgress[student.inscripcionId];
                if (progress && (progress.estado === 'generando' || progress.estado === 'completado')) {
                  return `${progress.hechos}/${progress.total} PDF(s)`;
                }
                return `${student.documentos.length} PDF(s)`;
              },
            },
            {
              title: 'Estado',
              key: 'estado',
              render: (_, student) => {
                const progress = studentProgress[student.inscripcionId];
                if (!student.listo) {
                  return (
                    <div className={styles.blockerList}>
                      {student.bloqueos.map((bloqueo, idx) => (
                        <div key={`${bloqueo.fuente}-${idx}`} className={styles.blockerRow}>
                          <Text type="danger">
                            <strong>{bloqueo.fuente}:</strong> {bloqueo.mensaje}
                          </Text>
                          {bloqueo.rutaDestino && (
                            <Button
                              size="small"
                              type="link"
                              onClick={() => {
                                handleClose();
                                navigate(bloqueo.rutaDestino!);
                              }}
                            >
                              Revisar
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                }
                if (progress?.estado === 'generando') {
                  return <Tag color="processing">Generando PDFs…</Tag>;
                }
                if (progress?.estado === 'completado') {
                  return <Tag color="success">Exportado</Tag>;
                }
                if (progress?.estado === 'error') {
                  return <Tag color="error">{progress.errorMensaje || 'Error al generar'}</Tag>;
                }
                return <Tag color="success">Listo para exportar</Tag>;
              },
            },
          ]}
        />

        {verificacion && verificacion.alumnosExcluidos.length > 0 && (
          <Text type="secondary" className={styles.excludedHint}>
            Se omiten automáticamente {verificacion.alumnosExcluidos.length} alumno(s) marcados como no evaluables en 4. Evaluaciones (quedan registrados en _Control_Envio.txt).
          </Text>
        )}
      </Space>
    </Modal>
  );
}
