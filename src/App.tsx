import { ConfigProvider, App as AntdApp } from 'antd';
import esES from 'antd/locale/es_ES';
import dayjs from 'dayjs';
import 'dayjs/locale/es';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MainLayout } from './shared/components/MainLayout';
import { BottomToastScope } from './shared/components/BottomToastScope';
import { AlumnoList } from './modules/alumnos/components/AlumnoList';
import { CargaNotasPage } from './modules/boletines/components/CargaNotasPage';
import { BoletinConfigPage } from './modules/boletines/components/BoletinConfigPage';
import { CargaDocentePublicaPage } from './modules/boletines/components/CargaDocentePublicaPage';
import { CargaAsistenciasB4PublicaPage } from './modules/boletines/components/CargaAsistenciasB4PublicaPage';
import { AsistenciasPage } from './modules/asistencias';
import { InformesPage, CargaInformePublicaPage } from './modules/informes';
import { DescargasPage } from './modules/descargas';
import { Login } from './modules/auth/components/Login';
import { ProtectedRoute } from './shared/components/ProtectedRoute';
import { LandingPage } from './modules/landing/LandingPage';
import { getAntdTheme } from './theme';
import './index.css';

dayjs.locale('es');

const MODAL_CONFIG = {
  centered: true,
  styles: {
    container: {
      display: 'flex',
      flexDirection: 'column' as const,
      maxHeight: 'calc(100dvh - 32px)',
      overflow: 'hidden',
    },
    header: {
      flex: '0 0 auto',
    },
    body: {
      flex: '1 1 auto',
      minHeight: 0,
      overflowY: 'auto' as const,
      overscrollBehavior: 'contain' as const,
    },
    footer: {
      flex: '0 0 auto',
    },
  },
};

function App() {
  return (
    <ConfigProvider locale={esES} theme={getAntdTheme()} modal={MODAL_CONFIG}>
      <AntdApp>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<Login />} />
            <Route element={<BottomToastScope />}>
              <Route path="/carga" element={<CargaDocentePublicaPage />} />
              <Route path="/carga-asistencias" element={<CargaAsistenciasB4PublicaPage />} />
              <Route path="/carga-informe" element={<CargaInformePublicaPage />} />
            </Route>
            <Route path="/app" element={<ProtectedRoute />}>
              <Route element={<MainLayout />}>
                <Route index element={<Navigate replace to="/app/alumnos" />} />
                <Route path="alumnos" element={<AlumnoList />} />
                <Route path="boletines" element={<Navigate replace to="/app/boletines/calificaciones" />} />
                <Route path="boletines/calificaciones" element={<CargaNotasPage />} />
                <Route path="boletines/monitoreo" element={<Navigate replace to="/app/boletines/calificaciones" />} />
                <Route path="boletines/constructor" element={<BoletinConfigPage />} />
                <Route path="asistencias" element={<AsistenciasPage />} />
                <Route path="informes" element={<InformesPage />} />
                <Route path="descargas" element={<DescargasPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate replace to="/" />} />
          </Routes>
        </BrowserRouter>
      </AntdApp>
    </ConfigProvider>
  );
}

export default App;
