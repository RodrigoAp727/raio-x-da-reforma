import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Loading } from './components/ui';
import { useAuth } from './lib/auth';
import type { Role } from './lib/types';
import { ClientApp } from './pages/app/ClientApp';
import { Login } from './pages/Login';
import { ClientDetail } from './pages/office/ClientDetail';
import { ClientsPage } from './pages/office/ClientsPage';
import { OfficeDashboard } from './pages/office/OfficeDashboard';
import { OfficeLayout } from './pages/office/OfficeLayout';
import { ParametersPage } from './pages/office/ParametersPage';
import { SettingsPage } from './pages/office/SettingsPage';
import { Terms } from './pages/Terms';

function Guard({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading label="Abrindo…" />;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to={user.role === 'CLIENT' ? '/app' : '/escritorio'} replace />;
  return <>{children}</>;
}

function Home() {
  const { user, loading } = useAuth();
  if (loading) return <Loading label="Abrindo…" />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'CLIENT' ? '/app' : '/escritorio'} replace />;
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/termos" element={<Terms />} />
      <Route path="/app" element={<Guard roles={['CLIENT']}><ClientApp /></Guard>} />
      <Route path="/escritorio" element={<Guard roles={['ADMIN', 'ACCOUNTANT']}><OfficeLayout /></Guard>}>
        <Route index element={<OfficeDashboard />} />
        <Route path="clientes" element={<ClientsPage />} />
        <Route path="clientes/:id" element={<ClientDetail />} />
        <Route path="parametros" element={<ParametersPage />} />
        <Route path="configuracoes" element={<Guard roles={['ADMIN']}><SettingsPage /></Guard>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
