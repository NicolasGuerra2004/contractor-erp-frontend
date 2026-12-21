import { useLiveChanges } from '../../api/useLiveChanges';
import { ClosureProvider } from '../projects/ClosureProvider';
import { version } from '../../package.json';
import { Notifications } from './Notifications';
import {
  Bell,
  Users,
  FolderKanban,
  HandCoins,
  HardHat,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeft,
  ChevronDown,
  ReceiptText,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, ScrollRestoration } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import { PasswordDialog } from './PasswordDialog';
import { Dialog } from '../ui/Dialog';

const navigationItems = [
  { to: '/', label: 'Inicio', icon: LayoutDashboard },
  { to: '/alertas', label: 'Alertas', icon: Bell },
  { to: '/folios', label: 'Folios', icon: FolderKanban },
  { to: '/clients', label: 'Clientes', icon: Users },
  { to: '/cobranzas', label: 'Facturación y cobranzas', icon: HandCoins },
  { to: '/gastos', label: 'Gastos y cuentas por pagar', icon: ReceiptText },
];

function Sidebar({
  collapsed = false,
  dismiss,
  changePassword,
}: {
  collapsed?: boolean;
  dismiss?: () => void;
  changePassword: () => void;
}) {
  const { user, logout } = useAuth();
  if (!user) return null;
  const initials = user.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('');

  return (
    <div className={'flex min-h-full flex-col ' + (collapsed ? '' : 'min-w-56')}>
      {dismiss && (
        <button className="self-end p-3" aria-label="Cerrar menú" onClick={dismiss}>
          <X size={18} />
        </button>
      )}
      <nav aria-label="Navegación principal" className="flex flex-1 flex-col gap-1.5 p-2">
        {navigationItems.map(({ to, label, icon: Icon }) => (
          <div key={to}>
            {['/', '/folios', '/cobranzas'].includes(to) && !collapsed && (
              <p className="eyebrow mb-2 mt-4 px-3 font-bold">
                {to === '/' ? 'Análisis' : to === '/folios' ? 'Operaciones' : 'Finanzas'}
              </p>
            )}
            <NavLink
              aria-label={label}
              title={label}
              to={to}
              end={to !== '/folios'}
              onClick={dismiss}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-semibold leading-5 motion-safe:transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${collapsed ? 'justify-center' : ''} ${
                  isActive
                    ? 'bg-primary text-card shadow-xs hover:bg-primary-hover'
                    : 'text-ink hover:bg-selected hover:text-primary'
                }`
              }
            >
              <Icon size={19} strokeWidth={1.9} className="shrink-0" aria-hidden />
              {!collapsed && label}
            </NavLink>
          </div>
        ))}
      </nav>
      <details className="border-t border-line p-2">
        <summary
          className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-2 hover:bg-selected focus-visible:outline-2 focus-visible:outline-primary"
          aria-label="Perfil"
          title="Perfil"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold uppercase text-card">
            {initials}
          </span>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <strong className="block truncate">{user.full_name}</strong>
                <span className="block truncate text-caption text-muted">{user.email}</span>
              </span>
              <ChevronDown size={16} />
            </>
          )}
        </summary>
        <div className="space-y-2 px-1 pb-2">
          {user.roles.includes('admin') && (
            <NavLink className="text-link block" to="/papelera" onClick={dismiss}>
              {collapsed ? 'Archivos' : 'Papelera de adjuntos'}
            </NavLink>
          )}
          <button className="text-link" title="Cambiar contraseña" onClick={changePassword}>
            {collapsed ? 'Clave' : 'Cambiar contraseña'}
          </button>
          <button
            onClick={logout}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="flex items-center gap-2 text-sm text-error"
          >
            <LogOut size={16} />
            {!collapsed && 'Cerrar sesión'}
          </button>
        </div>
      </details>
      <p className="pb-3 text-center text-caption text-muted">
        {!collapsed && 'Contractor ERP · '}v{version}
      </p>
    </div>
  );
}

export function DashboardLayout() {
  useLiveChanges();
  const [collapsed, collapse] = useState(false);
  const { user } = useAuth();
  const [password, setPassword] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 48rem)');
    const closeMenu = () => setOpen(false);
    desktop.addEventListener('change', closeMenu);
    return () => desktop.removeEventListener('change', closeMenu);
  }, []);

  return (
    <ClosureProvider>
      <div className="flex min-h-dvh">
        <header className="toolbar fixed inset-x-0 top-0 z-20 h-12 flex-nowrap border-b border-line bg-card px-4 text-sm">
          <div className="flex items-center gap-2 font-semibold">
            <button
              className="-ml-1 p-1 md:hidden"
              aria-label="Abrir menú"
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={() => setOpen(true)}
            >
              <Menu size={19} aria-hidden />
            </button>
            <button
              title={collapsed ? 'Expandir menú' : 'Plegar menú'}
              aria-label={collapsed ? 'Expandir menú' : 'Plegar menú'}
              className="icon-btn hidden md:grid"
              aria-expanded={!collapsed}
              aria-controls="sidebar"
              onClick={() => collapse(!collapsed)}
            >
              <PanelLeft size={18} />
            </button>
            <HardHat size={18} className="text-primary" aria-hidden />
            <span>
              Contractor ERP<span className="hidden sm:inline"> · Gestión financiera y folios</span>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Notifications />
          </div>
        </header>
        <aside
          id="sidebar"
          className={
            'sticky top-12 mt-12 hidden h-[calc(100dvh-3rem)] shrink-0 overflow-y-auto overflow-x-hidden motion-safe:transition-[width] duration-200 ease-out border-r border-line/70 bg-sidebar md:block ' +
            (collapsed ? 'w-16' : 'w-60')
          }
        >
          <Sidebar collapsed={collapsed} changePassword={() => setPassword(true)} />
        </aside>
        {open && (
          <Dialog
            label="Menú principal"
            className="m-0 h-dvh max-h-none w-64 bg-sidebar"
            onDismiss={() => setOpen(false)}
          >
            <Sidebar
              dismiss={() => setOpen(false)}
              changePassword={() => {
                setOpen(false);
                setPassword(true);
              }}
            />
          </Dialog>
        )}
        <main className="min-w-0 flex-1 pt-12">
          {password && <PasswordDialog close={() => setPassword(false)} />}
          <ScrollRestoration storageKey={'erp-scroll-' + user?.id} />
          <Outlet />
        </main>
      </div>
    </ClosureProvider>
  );
}
