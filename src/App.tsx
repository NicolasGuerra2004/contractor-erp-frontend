import { Updater } from '../components/layout/Updater';
import {
  createBrowserRouter,
  createRoutesFromElements,
  Navigate,
  Outlet,
  Route,
  RouterProvider,
  useLocation,
} from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { ErrorMessage, Loading } from '../components/ui/Feedback';
import { AuthProvider } from '../context/AuthContext';
import { useAuth } from '../context/auth-context';
import { DashboardPage } from '../pages/DashboardPage';
import { LoginPage } from '../pages/LoginPage';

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

  return location.pathname === '/login' ? (
    <Navigate to={location.state?.from ?? '/'} replace />
  ) : (
    <Outlet />
  );
}

async function loadProjectEditor() {
  const { CreateProjectPage } = await import('../pages/CreateProjectPage');
  return { Component: CreateProjectPage };
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={<AppRoutes />}>
      <Route path="/login" />
      <Route element={<DashboardLayout />}>
        <Route index element={<DashboardPage />} />
        <Route
          path="folios"
          lazy={async () => ({
            Component: (await import('../pages/ProjectsBoardPage')).ProjectsBoardPage,
          })}
        >
          <Route path="nuevo" lazy={loadProjectEditor} />
          <Route path="editar/:id" lazy={loadProjectEditor} />
        </Route>
        <Route
          path="folios/detalle/:term"
          lazy={async () => ({
            Component: (await import('../pages/ProjectDetailPage')).ProjectDetailPage,
          })}
        />
        <Route path="folios/detalle" element={<Navigate to="/folios" replace />} />
        <Route
          path="cobranzas"
          lazy={async () => ({
            Component: (await import('../pages/CollectionsPage')).CollectionsPage,
          })}
        />
        <Route
          path="alertas"
          lazy={async () => ({ Component: (await import('../pages/AlertsPage')).AlertsPage })}
        />
        <Route
          path="papelera"
          lazy={async () => ({ Component: (await import('../pages/RecoveryPage')).RecoveryPage })}
        />
        <Route path="servicios" element={<Navigate to="/gastos" replace />} />
        <Route
          path="gastos"
          lazy={async () => ({
            Component: (await import('../pages/FixedExpensesPage')).FixedExpensesPage,
          })}
        />

        <Route path="projects" element={<Navigate to="/folios" replace />} />
        <Route path="invoices" element={<Navigate to="/cobranzas" replace />} />
        <Route path="debts" element={<Navigate to="/gastos" replace />} />
        <Route
          path="clients"
          lazy={async () => ({
            Component: (await import('../pages/ClientsPage')).ClientsPage,
          })}
        />
        <Route path="materials" element={<Navigate to="/folios" replace />} />
        <Route path="tax" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Route>,
  ),
);

export function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
      <Updater />
    </AuthProvider>
  );
}

export default App;
