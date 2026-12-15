import {
  Users,
  FilePlus2,
  FolderKanban,
  HandCoins,
  HardHat,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import { PasswordDialog } from './PasswordDialog';
import { Dialog } from '../ui/Dialog';

const navigationItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/folios', label: 'Folios (Proyectos)', icon: FolderKanban },
  { to: '/folios/nuevo', label: 'Nuevo folio', icon: FilePlus2, sub: true },
  { to: '/clients', label: 'Clientes', icon: Users, sub: true },
  { to: '/cobranzas', label: 'Cobranzas', icon: HandCoins },
  { to: '/gastos', label: 'Gastos fijos', icon: ReceiptText },
  { to: '/servicios', label: 'Servicios recurrentes', icon: Wallet, sub: true },
];

function Sidebar({
  dismiss,
  changePassword,
}: {
  dismiss?: () => void;
  changePassword: () => void;
}) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (!user) return null;
  const initials = user.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('');

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line/70 p-3">
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-card uppercase"
        >
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold" title={user.full_name}>
            {user.full_name}
          </p>
          <p className="truncate text-caption text-muted" title={user.email}>
            {user.email}
          </p>
          <button
            className="text-link mt-1 text-xs"
            aria-haspopup="dialog"
            onClick={changePassword}
          >
            Cambiar contraseña
          </button>
        </div>
        {dismiss && (
          <button className="p-1" aria-label="Cerrar menú" onClick={dismiss}>
            <X size={18} aria-hidden />
          </button>
        )}
      </div>
      <nav aria-label="Navegación principal" className="flex flex-1 flex-col gap-1 p-1.5">
        {navigationItems.map(({ to, label, icon: Icon, sub }) => (
          <NavLink
            key={to}
            to={to}
            end={to !== '/folios' || pathname === '/folios/nuevo'}
            onClick={dismiss}
            className={({ isActive }) =>
              `flex min-h-9 items-center gap-2 rounded px-2 py-1.5 font-medium md:min-h-8 ${sub ? 'ml-4 text-xs' : ''} ${
                isActive
                  ? 'bg-primary text-card shadow-xs'
                  : 'text-muted hover:bg-selected hover:text-ink'
              }`
            }
          >
            <Icon size={17} aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
      <p className="border-t border-line/70 p-3 text-caption text-muted">Contractor ERP</p>
    </div>
  );
}

export function DashboardLayout() {
  const { logout } = useAuth();
  const { pathname } = useLocation();
  const [password, setPassword] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 48rem)');
    const closeMenu = () => setOpen(false);
    desktop.addEventListener('change', closeMenu);
    return () => desktop.removeEventListener('change', closeMenu);
  }, []);

  return (
    <div className="min-h-dvh">
      <header className="toolbar fixed inset-x-0 top-0 z-20 h-10 flex-nowrap border-b border-line/70 bg-sidebar px-3 text-xs md:h-8 md:text-caption">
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
          <HardHat size={18} className="text-primary" aria-hidden />
          <span>
            Contractor ERP<span className="hidden sm:inline"> · Gestión financiera y folios</span>
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={logout}
            className="flex items-center gap-1.5 py-1 font-semibold text-muted hover:text-error"
          >
            <LogOut size={15} aria-hidden />
            Cerrar sesión
          </button>
        </div>
      </header>
      <aside className="fixed top-8 bottom-0 left-0 hidden w-64 overflow-auto border-r border-line/70 bg-sidebar md:block">
        <Sidebar changePassword={() => setPassword(true)} />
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
      <main className="pt-10 md:pl-64 md:pt-8">
        {password && <PasswordDialog close={() => setPassword(false)} />}
        <Outlet />
      </main>
    </div>
  );
}
