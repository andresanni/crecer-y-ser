import { useEffect } from 'react';
import pb from '../../../core/pocketbase';

const REALTIME_COLLECTIONS = [
  'instancias_carga_boletin',
  'visados_boletin',
  'instancias_asistencia_b4',
  'instancias_informe',
  'visados_informe',
  'nomina_informe_alumno',
  'inscripciones',
];

export type DescargasRealtimeSource = 'realtime' | 'focus';

export const useDescargasRealtime = (
  onChange: (source: DescargasRealtimeSource) => void,
) => {
  useEffect(() => {
    let active = true;
    const stops: Array<() => void> = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pendingSince = 0;
    let lastFocusAt = 0;

    const triggerRealtime = () => {
      if (!active) return;
      if (timer) clearTimeout(timer);
      if (!pendingSince) pendingSince = Date.now();
      const remaining = 1500 - (Date.now() - pendingSince);
      const wait = Math.max(0, Math.min(450, remaining));
      timer = setTimeout(() => {
        timer = undefined;
        pendingSince = 0;
        if (active) onChange('realtime');
      }, wait);
    };

    for (const collection of REALTIME_COLLECTIONS) {
      void pb
        .collection(collection)
        .subscribe('*', () => {
          triggerRealtime();
        })
        .then((stop) => {
          if (active) stops.push(stop);
          else stop();
        })
        .catch(() => undefined);
    }

    const handleFocus = () => {
      if (!active) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastFocusAt < 5000) return;
      lastFocusAt = now;
      onChange('focus');
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
      stops.forEach((stop) => stop());
    };
  }, [onChange]);
};
