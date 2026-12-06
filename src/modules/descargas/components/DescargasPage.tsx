import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  isValidHitoDescargaCodigo,
  type HitoDescargaCodigo,
} from '../models/descarga.model';
import { SeleccionHitoDescargaPage } from './SeleccionHitoDescargaPage';
import { TableroDescargasPage } from './TableroDescargasPage';

export const DescargasPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const rawHito = searchParams.get('hito');
  const hitoCodigo: HitoDescargaCodigo | null = isValidHitoDescargaCodigo(rawHito)
    ? rawHito
    : null;

  if (!hitoCodigo) {
    return (
      <SeleccionHitoDescargaPage
        onSelectHito={(selected) => {
          navigate(`/app/descargas?hito=${encodeURIComponent(selected)}`);
        }}
      />
    );
  }

  return (
    <TableroDescargasPage
      key={hitoCodigo}
      hitoCodigo={hitoCodigo}
      onBackToSelection={() => navigate('/app/descargas')}
    />
  );
};
