import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App, Button, Card, Result } from 'antd';
import { CalendarOutlined, UserOutlined } from '@ant-design/icons';
import ui from '../../../shared/styles/ui.module.css';
import { PublicPortalHeader, StatePanel } from '../../../shared/ui';
import { createMagicLinkGradebookAccess } from '../models/gradebookAccess.model';
import type { GradebookSubmissionResult } from '../models/gradebookDataSource.model';
import {
  accesoDocenteService,
  TeacherAccessDeniedError,
  type TeacherGradebookContext,
} from '../services/accesoDocente.service';
import { VistaPorAlumno } from './VistaPorAlumno';

export const CargaDocentePublicaPage: React.FC = () => {
  const { message } = App.useApp();
  const [token] = useState(() => accesoDocenteService.readTokenFromLocation());
  const [context, setContext] = useState<TeacherGradebookContext | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<string | null>(
    token ? null : 'No se proporcionó ningún enlace de acceso.',
  );
  const [revision, setRevision] = useState(0);
  const [submission, setSubmission] = useState<GradebookSubmissionResult | null>(null);
  const [hasPendingStudentChanges, setHasPendingStudentChanges] = useState(false);
  const lastSilentCheckRef = useRef(0);

  const handleAccessDenied = useCallback(() => {
    setContext(null);
    setError('El enlace ya no está disponible.');
  }, []);

  const handleRosterChanged = useCallback(
    (reason?: string) => {
      if (reason) {
        message.info(reason, 6);
      }
      setHasPendingStudentChanges(false);
      setLoading(true);
      setError(null);
      setRevision((current) => current + 1);
    },
    [message],
  );

  const handlePeriodSubmitted = useCallback((result: GradebookSubmissionResult) => {
    setSubmission(result);
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    accesoDocenteService.getContext(token)
      .then((result) => {
        if (!active) return;
        setContext(result);
        setError(null);
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        console.error(requestError);
        setContext(null);
        setError(requestError instanceof TeacherAccessDeniedError
          ? 'El enlace es inválido o ya no está disponible.'
          : 'No pudimos conectar con la planilla. Intentá nuevamente.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [revision, token]);

  const reloadContext = () => {
    setLoading(true);
    setError(null);
    setRevision((current) => current + 1);
  };

  useEffect(() => {
    if (!token || !context || submission || hasPendingStudentChanges) return;
    let active = true;
    const syncRosterIfNeeded = () => {
      if (!active || document.visibilityState !== 'visible' || hasPendingStudentChanges) return;
      const now = Date.now();
      if (now - lastSilentCheckRef.current < 12000) return;
      lastSilentCheckRef.current = now;
      void accesoDocenteService
        .getContext(token)
        .then((next) => {
          if (!active) return;
          const prevIds = context.alumnos.map((a) => a.inscripcionId).join(',');
          const nextIds = next.alumnos.map((a) => a.inscripcionId).join(',');
          if (prevIds !== nextIds) {
            setContext(next);
            message.info('Dirección actualizó la nómina de alumnos del curso.', 5);
          }
        })
        .catch(() => undefined);
    };
    window.addEventListener('focus', syncRosterIfNeeded);
    document.addEventListener('visibilitychange', syncRosterIfNeeded);
    return () => {
      active = false;
      window.removeEventListener('focus', syncRosterIfNeeded);
      document.removeEventListener('visibilitychange', syncRosterIfNeeded);
    };
  }, [context, hasPendingStudentChanges, message, submission, token]);

  const dataSource = useMemo(() => (
    token && context ? accesoDocenteService.createDataSource(token, context) : null
  ), [context, token]);

  const access = useMemo(() => (
    context && dataSource
      ? createMagicLinkGradebookAccess(dataSource, handleAccessDenied, handlePeriodSubmitted, handleRosterChanged)
      : null
  ), [context, dataSource, handleAccessDenied, handlePeriodSubmitted, handleRosterChanged]);

  if (loading) {
    return (
      <div className={ui.publicPage}>
        <StatePanel
          variant="loading"
          description="Validando el acceso y preparando la planilla..."
          className={ui.operationalContent}
        />
      </div>
    );
  }

  if (submission) {
    return (
      <div className={ui.publicPage}>
        <Card className={`${ui.operationalContent} ${ui.emptyPanel}`}>
          <Result
            status="success"
            title="Bimestre enviado correctamente"
            subTitle={`La entrega de ${submission.totalAlumnos} estudiantes quedó bajo control del equipo directivo. Ya no necesitás realizar más cambios.`}
          />
        </Card>
      </div>
    );
  }

  if (error || !context || !access) {
    return (
      <div className={ui.publicPage}>
        <Card className={`${ui.operationalContent} ${ui.emptyPanel}`}>
          <Result
            status="403"
            title="Enlace no disponible"
            subTitle={error || 'No tenés autorización para acceder a esta planilla.'}
            extra={token ? <Button onClick={reloadContext}>Reintentar</Button> : undefined}
          />
        </Card>
      </div>
    );
  }

  const { acceso, curso, periodo, materias, valoresEscala, alumnos } = context;

  return (
    <div className={ui.publicPage}>
      <PublicPortalHeader
        className={ui.operationalContent}
        teacherName={acceso.docenteNombre}
        subtitle="Carga de boletín"
        scopeItems={[
          {
            key: 'course',
            icon: <UserOutlined />,
            label: 'Grado y turno',
            value: `${curso.nombre} · ${curso.turno}`,
          },
          {
            key: 'period',
            icon: <CalendarOutlined />,
            label: 'Período',
            value: periodo.nombre,
          },
        ]}
      />

      {alumnos.length === 0 ? (
        <StatePanel
          variant="empty"
          description="No hay estudiantes para evaluar en este bimestre."
          className={ui.operationalContent}
        />
      ) : (
        <VistaPorAlumno
          periodoId={periodo.id}
          cursoNombre={curso.nombre}
          alumnos={alumnos}
          cursoMaterias={materias}
          valoresEscala={valoresEscala}
          periodo={periodo}
          access={access}
          onPendingChangesChange={setHasPendingStudentChanges}
        />
      )}
    </div>
  );
};
