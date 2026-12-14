import { Loader2 } from 'lucide-react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { AuthProvider } from '../context/AuthContext';
import { useAuth } from '../context/auth-context';
import { LoginPage } from '../pages/LoginPage';

function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
      <h1 className="text-xl font-bold text-slate-900">{title}</h1>
      <p className="text-sm text-slate-500 mt-1">
        Módulo conectado y listo para implementar vista.
      </p>
    </div>
  );
}

function AppRoutes() {
  const { status } = useAuth();

  if (status === 'checking') {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-amber-400">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          status === 'authenticated' ? <Navigate to="/" replace /> : <LoginPage />
        }
      />

      <Route
        element={
          status === 'authenticated' ? (
            <DashboardLayout />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      >
        <Route path="/" element={<PlaceholderPage title="Resumen Mensual" />} />
        <Route
          path="/projects"
          element={<PlaceholderPage title="Proyectos y Folios" />}
        />
        <Route path="/clients" element={<PlaceholderPage title="Clientes" />} />
        <Route
          path="/materials"
          element={<PlaceholderPage title="Compras y Materiales" />}
        />
        <Route
          path="/invoices"
          element={<PlaceholderPage title="Facturación y Cobranza" />}
        />
        <Route
          path="/debts"
          element={<PlaceholderPage title="Gastos Fijos" />}
        />
        <Route
          path="/tax"
          element={<PlaceholderPage title="Estimación IVA" />}
        />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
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