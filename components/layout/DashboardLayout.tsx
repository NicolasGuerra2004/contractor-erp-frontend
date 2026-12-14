import {
  FileSpreadsheet,
  FolderKanban,
  HardHat,
  LayoutDashboard,
  LogOut,
  Receipt,
  ShoppingCart,
  Users,
  Wallet,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';

const navigationItems = [
  { to: '/', label: 'Resumen Mensual', icon: LayoutDashboard },
  { to: '/projects', label: 'Proyectos y Folios', icon: FolderKanban },
  { to: '/clients', label: 'Clientes', icon: Users },
  { to: '/materials', label: 'Compras y Materiales', icon: ShoppingCart },
  { to: '/invoices', label: 'Facturación y Cobranza', icon: Receipt },
  { to: '/debts', label: 'Gastos Fijos', icon: Wallet },
  { to: '/tax', label: 'Estimación IVA', icon: FileSpreadsheet },
];

export function DashboardLayout() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-slate-100 flex">
      <aside className="w-64 bg-slate-900 text-slate-200 flex flex-col shrink-0">
        <div className="p-5 border-b border-slate-800 flex items-center gap-3">
          <div className="p-2 bg-amber-500/10 rounded-lg text-amber-400">
            <HardHat className="w-6 h-6" />
          </div>
          <div>
            <p className="font-bold text-white text-sm">Contractor ERP</p>
            <p className="text-xs text-slate-400">Panel Administrativo</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navigationItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  isActive
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="mb-3">
            <p className="text-sm font-medium text-white truncate">
              {user?.full_name}
            </p>
            <p className="text-xs text-slate-400 truncate">{user?.email}</p>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-red-500/20 hover:text-red-400 text-slate-300 text-xs font-medium transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="flex-1 p-6 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}