import { ClientDashboardView } from '../../components/ClientDashboardView';
import { ErrorBox, Loading } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import type { ClientDashboard } from '../../lib/types';
import { useFetch } from '../../lib/useFetch';

/** App do cliente final: uma tela, pensada primeiro para o celular. */
export function ClientApp() {
  const { user, logout } = useAuth();
  const { data, error, loading, reload } = useFetch<ClientDashboard>('/dashboard/me');

  return (
    <div className="min-h-screen pb-10">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="min-w-0">
            <div className="truncate text-xs text-slate-500">{user?.office.name}</div>
            <div className="truncate font-bold">Olá, {user?.name.split(' ')[0]}</div>
          </div>
          <button className="text-sm font-semibold text-slate-500 hover:text-slate-800" onClick={() => void logout()} type="button">
            Sair
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pt-4">
        {loading && <Loading />}
        {error && <ErrorBox message={error} onRetry={reload} />}
        {data && <ClientDashboardView data={data} />}
      </main>
    </div>
  );
}
