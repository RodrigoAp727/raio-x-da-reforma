import { useState, type FormEvent } from 'react';
import { ErrorBox, Loading } from '../../components/ui';
import { ApiError, send } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { YearParams } from '../../lib/types';
import { useFetch } from '../../lib/useFetch';

interface ParamsResponse {
  effective: YearParams[];
  history: (YearParams & { id: string; validFrom: string; note: string | null; createdAt: string })[];
}

const p = (v: number) => (v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

export function ParametersPage() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useFetch<ParamsResponse>('/settings/parameters');
  const [edit, setEdit] = useState<YearParams | null>(null);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return null;
  const isAdmin = user?.role === 'ADMIN';

  return (
    <div>
      <p className="eyebrow">Configurações</p>
      <h1 className="text-2xl font-extrabold tracking-tight">Alíquotas e cronograma</h1>
      <p className="mt-1 max-w-3xl text-sm text-slate-600">
        As alíquotas oficiais ainda serão fixadas. Os valores iniciais são estimativas (referência de 26,5%: CBS 8,8% + IBS 17,7%).
        Cada alteração cria uma nova versão com data de vigência; o histórico nunca é apagado.
      </p>

      <div className="card mt-4 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2">Ano</th>
              <th className="px-4 py-2 text-right">CBS</th>
              <th className="px-4 py-2 text-right">IBS</th>
              <th className="px-4 py-2 text-right">ISS cobrado</th>
              <th className="px-4 py-2">PIS/Cofins</th>
              <th className="px-4 py-2">Observação</th>
              {isAdmin && <th className="px-4 py-2" />}
            </tr>
          </thead>
          <tbody>
            {data.effective.map((y) => (
              <tr key={y.year} className="border-t border-slate-100">
                <td className="px-4 py-2 font-semibold">{y.year}</td>
                <td className="px-4 py-2 text-right">{p(y.cbsRate)}%</td>
                <td className="px-4 py-2 text-right">{p(y.ibsRate)}%</td>
                <td className="px-4 py-2 text-right">{p(y.issFactor)}%</td>
                <td className="px-4 py-2">{y.pisCofinsActive ? 'vigente' : 'extinto'}</td>
                <td className="px-4 py-2 text-xs text-slate-500">{y.testYear ? 'Ano de teste: destacado e compensado' : ''}</td>
                {isAdmin && (
                  <td className="px-4 py-2 text-right">
                    <button className="font-semibold text-brand" onClick={() => setEdit(y)} type="button">alterar</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {edit && <ParamForm initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void reload(); }} />}

      <h2 className="mt-8 text-base font-bold">Histórico de versões</h2>
      <div className="card mt-2 max-h-80 overflow-auto p-0">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2">Ano</th>
              <th className="px-4 py-2">Vigência</th>
              <th className="px-4 py-2 text-right">CBS</th>
              <th className="px-4 py-2 text-right">IBS</th>
              <th className="px-4 py-2">Nota</th>
            </tr>
          </thead>
          <tbody>
            {data.history.map((h) => (
              <tr key={h.id} className="border-t border-slate-100">
                <td className="px-4 py-2">{h.year}</td>
                <td className="px-4 py-2">{h.validFrom.split('-').reverse().join('/')}</td>
                <td className="px-4 py-2 text-right">{p(h.cbsRate)}%</td>
                <td className="px-4 py-2 text-right">{p(h.ibsRate)}%</td>
                <td className="px-4 py-2 text-xs text-slate-500">{h.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ParamForm({ initial, onClose, onSaved }: { initial: YearParams; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({
    cbs: p(initial.cbsRate), ibs: p(initial.ibsRate), iss: p(initial.issFactor),
    pisCofinsActive: initial.pisCofinsActive, testYear: initial.testYear,
    validFrom: new Date().toISOString().slice(0, 10), note: '',
  });
  const [error, setError] = useState<string | null>(null);
  const n = (s: string) => Number(s.replace(',', '.')) / 100;

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await send('POST', '/settings/parameters', {
        year: initial.year, cbsRate: n(v.cbs), ibsRate: n(v.ibs), issFactor: n(v.iss),
        pisCofinsActive: v.pisCofinsActive, testYear: v.testYear, validFrom: v.validFrom, note: v.note || undefined,
      });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError && err.details ? err.details.map((d) => d.message).join('; ') : (err as Error).message);
    }
  }

  return (
    <form onSubmit={submit} className="card mt-4 max-w-2xl space-y-3">
      <h2 className="font-bold">Nova versão para {initial.year}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([['cbs', 'CBS (%)'], ['ibs', 'IBS (%)'], ['iss', 'ISS ainda cobrado (%)']] as const).map(([k, label]) => (
          <div key={k}>
            <label className="label" htmlFor={`p-${k}`}>{label}</label>
            <input id={`p-${k}`} className="input" inputMode="decimal" value={v[k]} onChange={(e) => setV((s) => ({ ...s, [k]: e.target.value }))} />
          </div>
        ))}
        <div>
          <label className="label" htmlFor="p-vig">Vigência a partir de</label>
          <input id="p-vig" type="date" className="input" value={v.validFrom} onChange={(e) => setV((s) => ({ ...s, validFrom: e.target.value }))} />
        </div>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.pisCofinsActive} onChange={(e) => setV((s) => ({ ...s, pisCofinsActive: e.target.checked }))} /> PIS/Cofins ainda vigente</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.testYear} onChange={(e) => setV((s) => ({ ...s, testYear: e.target.checked }))} /> Ano de teste (compensado)</label>
      </div>
      <div>
        <label className="label" htmlFor="p-nota">Motivo da alteração</label>
        <input id="p-nota" className="input" placeholder="ex.: Resolução do Senado nº ..." value={v.note} onChange={(e) => setV((s) => ({ ...s, note: e.target.value }))} />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button className="btn-primary" type="submit">Salvar nova versão</button>
        <button className="btn-ghost" type="button" onClick={onClose}>Cancelar</button>
      </div>
    </form>
  );
}
