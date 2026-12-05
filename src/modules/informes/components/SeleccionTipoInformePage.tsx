import React from 'react';
import { FileTextOutlined } from '@ant-design/icons';
import {
  NavigationCard,
  NavigationCardGrid,
  SectionLayout,
  StatePanel,
} from '../../../shared/ui';
import { useAppStore } from '../../../store/appStore';
import { TIPOS_INFORME_LIST, type TipoInforme } from '../models/informe.model';

interface SeleccionTipoInformePageProps {
  onSelectTipo: (tipoInforme: TipoInforme) => void;
}

export const SeleccionTipoInformePage: React.FC<SeleccionTipoInformePageProps> = ({
  onSelectTipo,
}) => {
  const { cicloActual, isCicloLoading } = useAppStore();

  return (
    <SectionLayout title="Informes" icon={<FileTextOutlined />}>
      {isCicloLoading ? (
        <StatePanel variant="loading" description="Cargando ciclo lectivo..." />
      ) : !cicloActual ? (
        <StatePanel
          variant="empty"
          description="No hay un ciclo lectivo activo configurado."
        />
      ) : (
        <NavigationCardGrid>
          {TIPOS_INFORME_LIST.map((meta) => (
            <NavigationCard
              key={meta.codigo}
              title={meta.tituloCorto}
              marker={meta.numeroOrden}
              status={{
                color: meta.requiereMateriaEspecial ? 'blue' : 'green',
                label: meta.responsable,
              }}
              onClick={() => onSelectTipo(meta.codigo)}
            />
          ))}
        </NavigationCardGrid>
      )}
    </SectionLayout>
  );
};
