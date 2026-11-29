import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../lib/auth';

const LINKS = [
  { to: '/escritorio', label: 'Painel', end: true, roles: ['ADMIN', 'ACCOUNTANT'] },
  { to: '/escritorio/clientes', label: 'Clientes', roles: ['ADMIN', 'ACCOUNTANT'] },
  { to: '/escritorio/parametros', label: 'Alíquotas', roles: ['ADMIN', 'ACCOUNTANT'] },
  { to: '/escritorio/configuracoes', label: 'Equipe e marca', roles: ['ADMIN'] },
];

export function OfficeLayout() {
  const { user, logout } = useAuth();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <img src="/icon.svg" alt="" className="h-8 w-8" />
            <div className="leading-tight">
              <div className="text-sm font-extrabold">Raio-X da Reforma</div>
              <div className="text-xs text-slate-500">{user?.office.name}</div>
            </div>
          </div>
          <nav className="order-3 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
            {LINKS.filter((l) => user && l.roles.includes(user.role)).map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold ${isActive ? 'bg-brand-soft text-brand' : 'text-slate-600 hover:bg-slate-100'}`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-slate-500 md:inline">
              {user?.name} · {user?.role === 'ADMIN' ? 'admin' : 'contador'}
            </span>
            <button className="font-semibold text-slate-500 hover:text-slate-800" onClick={() => void logout()} type="button">
              Sair
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
