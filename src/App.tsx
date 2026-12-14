import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { ErrorMessage, Loading } from '../components/ui/Feedback';
import { AuthProvider } from '../context/AuthContext';
import { useAuth } from '../context/auth-context';
import { CollectionsPage } from '../pages/CollectionsPage';
import { CreateProjectPage } from '../pages/CreateProjectPage';
import { DashboardPage } from '../pages/DashboardPage';
import { FixedExpensesPage } from '../pages/FixedExpensesPage';
import { LoginPage } from '../pages/LoginPage';
import { ProjectDetailPage } from '../pages/ProjectDetailPage';
import { ProjectsBoardPage } from '../pages/ProjectsBoardPage';
import { RecurringServicesPage } from '../pages/RecurringServicesPage';

function PendingPage({ title }: { title: string }) {
  return (
    <div className="page">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-muted">Este módulo aún no está disponible.</p>
    </div>
  );
}

function AppRoutes() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'checking') {
    return (
      <main className="grid min-h-dvh place-items-center text-primary">
        <Loading label="Validando sesión…" />
      </main>
    );
  }

  if (auth.status === 'unavailable') {
    return (
      <main className="grid min-h-dvh place-items-center p-4">
        <section className="card w-full max-w-sm space-y-4 p-6">
          <h1 className="section-title">No se pudo validar la sesión</h1>
          <ErrorMessage message={auth.error} />
          <div className="toolbar">
            <button className="btn btn-secondary" onClick={auth.logout}>
              Cerrar sesión
            </button>
            <button className="btn" onClick={auth.retry}>
              Reintentar
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (auth.status === 'not-authenticated') {
    return location.pathname === '/login' ? (
      <LoginPage />
    ) : (
      <Navigate to="/login" replace state={{ from: location.pathname }} />
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Navigate to={location.state?.from ?? '/'} replace />} />
      <Route element={<DashboardLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="folios" element={<ProjectsBoardPage />}>
          <Route path="nuevo" element={<CreateProjectPage />} />
        </Route>
        <Route path="folios/detalle/:term?" element={<ProjectDetailPage />} />
        <Route path="cobranzas" element={<CollectionsPage />} />
        <Route path="servicios" element={<RecurringServicesPage />} />
        <Route path="gastos" element={<FixedExpensesPage />} />

        <Route path="projects" element={<Navigate to="/folios" replace />} />
        <Route path="invoices" element={<Navigate to="/cobranzas" replace />} />
        <Route path="debts" element={<Navigate to="/gastos" replace />} />
        <Route path="clients" element={<PendingPage title="Clientes" />} />
        <Route path="materials" element={<PendingPage title="Compras y materiales" />} />
        <Route path="tax" element={<PendingPage title="Estimación de IVA" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
