import React from 'react';
import { CloudDownloadOutlined } from '@ant-design/icons';
import {
  NavigationCard,
  NavigationCardGrid,
  SectionLayout,
  StatePanel,
} from '../../../shared/ui';
import { useAppStore } from '../../../store/appStore';
import {
  HITOS_DESCARGA_LIST,
  type HitoDescargaCodigo,
} from '../models/descarga.model';

interface SeleccionHitoDescargaPageProps {
  onSelectHito: (codigo: HitoDescargaCodigo) => void;
}

export const SeleccionHitoDescargaPage: React.FC<SeleccionHitoDescargaPageProps> = ({
  onSelectHito,
}) => {
  const { cicloActual, isCicloLoading } = useAppStore();

  return (
    <SectionLayout title="Descargas masivas" icon={<CloudDownloadOutlined />}>
      {isCicloLoading ? (
        <StatePanel variant="loading" description="Cargando ciclo lectivo..." />
      ) : !cicloActual ? (
        <StatePanel
          variant="empty"
          description="No hay un ciclo lectivo activo configurado."
        />
      ) : (
        <NavigationCardGrid>
          {HITOS_DESCARGA_LIST.map((hito) => (
            <NavigationCard
              key={hito.codigo}
              title={hito.tituloCorto}
              marker={hito.numeroBimestre}
              status={{
                color: hito.tipoInforme ? 'blue' : 'green',
                label: hito.alcanceLabel,
              }}
              onClick={() => onSelectHito(hito.codigo)}
            />
          ))}
        </NavigationCardGrid>
      )}
    </SectionLayout>
  );
};
