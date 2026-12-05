import React, { useEffect, useState } from 'react';
import { CalendarOutlined } from '@ant-design/icons';
import { Alert } from 'antd';
import {
  NavigationCard,
  NavigationCardGrid,
  SectionLayout,
  StatePanel,
} from '../../../shared/ui';
import { useAppStore } from '../../../store/appStore';
import { boletinService } from '../services/boletin.service';
import type { Periodo } from '../models/boletin.model';

interface SeleccionBimestrePageProps {
  onSelectPeriod: (periodoId: string) => void;
}

export const SeleccionBimestrePage: React.FC<SeleccionBimestrePageProps> = ({
  onSelectPeriod,
}) => {
  const { cicloActual, isCicloLoading } = useAppStore();
  const cycleId = cicloActual?.id;
  const requestKey = cycleId || 'none';
  const [result, setResult] = useState<{
    key: string;
    periodos: Periodo[];
    failed: boolean;
  }>();
  const loading = isCicloLoading || result?.key !== requestKey;
  const periodos = result?.key === requestKey ? result.periodos : [];
  const failed = result?.key === requestKey && result.failed;

  useEffect(() => {
    if (isCicloLoading) return;
    let active = true;
    const request = cycleId
      ? boletinService.getPeriodosByCiclo(cycleId)
      : Promise.resolve([]);
    request
      .then((res) => {
        if (active) setResult({ key: requestKey, periodos: res, failed: false });
      })
      .catch((error: unknown) => {
        console.error(error);
        if (active) setResult({ key: requestKey, periodos: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, [cycleId, isCicloLoading, requestKey]);

  return (
    <SectionLayout title="Bimestres" icon={<CalendarOutlined />}>
      {failed ? (
        <Alert
          type="error"
          showIcon
          title="No pudimos cargar los bimestres"
          description="Actualizá la página para volver a intentarlo."
        />
      ) : loading || isCicloLoading ? (
        <StatePanel variant="loading" description="Cargando bimestres..." />
      ) : periodos.length === 0 ? (
        <StatePanel
          variant="empty"
          description="No hay bimestres configurados para el ciclo lectivo actual."
        />
      ) : (
        <NavigationCardGrid>
          {periodos.map((periodo) => (
            <NavigationCard
              key={periodo.id}
              title={periodo.nombre}
              marker={periodo.numeroPeriodo}
              onClick={() => onSelectPeriod(periodo.id)}
            />
          ))}
        </NavigationCardGrid>
      )}
    </SectionLayout>
  );
};
