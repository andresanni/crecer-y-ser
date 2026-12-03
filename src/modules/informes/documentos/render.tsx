import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { InformeDocument } from './InformeDocument';
import { formatMateriaNombreUI } from '../models/informe.model';
import type { InformeDocumentSnapshot, InformeDocumentSnapshotDatos } from './informeSnapshot.model';

export function RenderInformeDocument({ data }: { data: InformeDocumentSnapshotDatos }) {
  useEffect(() => {
    void (async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((image) => image.decode().catch(() => undefined)));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      document.body.dataset.renderState = 'ready';
    })().catch((error: Error) => {
      document.body.dataset.renderError = error.message;
      document.body.dataset.renderState = 'error';
    });
  }, []);
  return <InformeDocument data={data} />;
}

if (import.meta.env.DEV || import.meta.env.VITE_DOCUMENT_RENDER === 'true') {
  void fetch('/__cys/render-informe-input')
    .then(async (response) => {
      if (!response.ok) throw new Error('No hay una instantánea de informe para renderizar.');
      const snapshot = (await response.json()) as InformeDocumentSnapshot;
      if (snapshot?.datos?.alumno) {
        const prefix =
          snapshot.datos.tipoInforme === 'CICLO_FINAL'
            ? 'INFORME FINAL'
            : snapshot.datos.tipoInforme === 'PRIMER_CUATRIMESTRE'
              ? 'INFORME 1 CUATRIMESTRE'
              : 'INFORME 1 BIMESTRE';
        const rawSubjectLabel = snapshot.datos.materia?.etiquetaPdf || snapshot.datos.materia?.nombre;
        const formattedSubjectLabel = rawSubjectLabel ? formatMateriaNombreUI(rawSubjectLabel) : '';
        const suffix = formattedSubjectLabel
          ? ` - ${formattedSubjectLabel.toUpperCase()}`
          : '';
        document.title = `${snapshot.datos.alumno.apellidos}, ${snapshot.datos.alumno.nombres} - ${prefix}${suffix}`;
      }
      createRoot(document.getElementById('root')!).render(
        <RenderInformeDocument data={snapshot.datos} />,
      );
    })
    .catch((error: Error) => {
      document.body.dataset.renderError = error.message;
      document.body.dataset.renderState = 'error';
    });
}
