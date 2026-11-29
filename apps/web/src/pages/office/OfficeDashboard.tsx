import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Disclaimer, ErrorBox, IMPACT_INFO, ImpactBadge, Kpi, Loading, Section } from '../../components/ui';
import { brl, brl0, monthLong, pct, REGIME_LABEL } from '../../lib/format';
import type { Impact, OfficeDashboard as Data } from '../../lib/types';
import { useFetch } from '../../lib/useFetch';

const HEAT_BG: Record<Impact, string> = {
  ALTO: 'bg-red-500 text-white',
  ATENCAO: 'bg-amber-400 text-amber-950',
  BAIXO: 'bg-blue-400 text-white',
  FAVORAVEL: 'bg-emerald-500 text-white',
  A_CONFIRMAR: 'bg-slate-300 text-slate-700',
  SEM_DADOS: 'bg-slate-100 text-slate-500',
};

const PENDING_LABEL: Record<string, string> = {
  SEM_LANCAMENTO: 'Sem lançamento',
  CONTRATO_SEM_CLAUSULA: 'Contrato',
  PF_ACIMA_LIMITE_NANO: 'Limite PF',
  SIMPLES_B2B_ALTO: 'Simples B2B',
  SETOR_A_CONFIRMAR: 'Setor',
};

export function OfficeDashboard() {
  const [filters, setFilters] = useState({ month: '', regime: '', profession: '', assignedToId: '' });
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  const { data, error, loading, reload } = useFetch<Data>(`/dashboard/office${qs ? `?${qs}` : ''}`);
  const set = (k: keyof typeof filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setFilters((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Carteira do escritório</p>
          <h1 className="text-2xl font-extrabold tracking-tight">Impacto da reforma nos seus clientes</h1>
          {data && <p className="text-sm text-slate-500">Mês de referência: {monthLong(data.month)}</p>}
        </div>
      </div>

      <div className="card mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div>
          <label className="label" htmlFor="f-mes">Mês</label>
          <input id="f-mes" type="month" className="input" value={filters.month || data?.month || ''} onChange={set('month')} />
        </div>
        <div>
          <label className="label" htmlFor="f-regime">Regime</label>
          <select id="f-regime" className="input" value={filters.regime} onChange={set('regime')}>
            <option value="">Todos</option>
            {Object.entries(REGIME_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-prof">Profissão</label>
          <select id="f-prof" className="input" value={filters.profession} onChange={set('profession')}>
            <option value="">Todas</option>
            {data?.filters.professions.map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-resp">Contador responsável</label>
          <select id="f-resp" className="input" value={filters.assignedToId} onChange={set('assignedToId')}>
            <option value="">Todos</option>
            {data?.filters.team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
      </div>

      {loading && !data && <Loading />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && (
        <div className={loading ? 'opacity-60 transition' : 'transition'}>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Clientes" value={data.totals.clients} hint={`${data.totals.withEntry} com lançamento no mês`} />
            <Kpi label="Imposto da carteira no mês" value={brl0(data.totals.taxMonth)} hint={`sobre ${brl0(data.totals.revenueMonth)} faturados`} />
            <Kpi label={`Imposto no ano (${data.month.slice(0, 4)})`} value={brl0(data.totals.taxYear)} hint="no regime vigente" />
            <Kpi
              label="Diferença por ano em 2033"
              value={`${data.totals.fullReformAnnualDifference > 0 ? '+' : ''}${brl0(data.totals.fullReformAnnualDifference)}`}
              tone={data.totals.fullReformAnnualDifference > 0 ? 'alto' : 'bom'}
              hint="antes × depois, carteira toda"
            />
          </div>

          <Section title="Mapa de calor da carteira" subtitle="Cada quadrado é um cliente, colorido pelo impacto quando a reforma estiver completa">
            <div className="card">
              <div className="mb-3 flex flex-wrap gap-3 text-xs">
                {(Object.keys(IMPACT_INFO) as Impact[]).map((k) => (
                  <span key={k} className="inline-flex items-center gap-1.5">
                    <span className={`h-3 w-3 rounded ${HEAT_BG[k]}`} />
                    {IMPACT_INFO[k].label} <strong>{data.impactCounts[k]}</strong>
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {data.heatmap.map((c) => (
                  <Link
                    key={c.id}
                    to={`/escritorio/clientes/${c.id}`}
                    title={`${c.name}: ${IMPACT_INFO[c.impact].hint}`}
                    className={`rounded-xl p-3 transition hover:scale-[1.03] hover:shadow-md ${HEAT_BG[c.impact]}`}
                  >
                    <div className="line-clamp-2 text-sm font-semibold leading-tight">{c.name}</div>
                    <div className="mt-1 text-xs opacity-90">
                      {c.impact === 'A_CONFIRMAR' ? 'regime próprio' : `${c.differencePct > 0 ? '+' : ''}${pct(c.differencePct)} do faturamento`}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </Section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <div className="lg:col-span-3">
              <Section title="Maior impacto" subtitle="Diferença anual estimada em 2033, com o faturamento atual">
                <div className="card overflow-x-auto p-0">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-2">Cliente</th>
                        <th className="px-4 py-2">Impacto</th>
                        <th className="px-4 py-2 text-right">Por ano</th>
                        <th className="px-4 py-2 text-right">Reajuste</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.ranking.map((r) => (
                        <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50">
                          <td className="px-4 py-2">
                            <Link to={`/escritorio/clientes/${r.id}`} className="font-medium hover:text-brand">{r.name}</Link>
                            <div className="text-xs text-slate-500">{REGIME_LABEL[r.regime]}{r.profession ? ` · ${r.profession}` : ''}</div>
                          </td>
                          <td className="px-4 py-2"><ImpactBadge impact={r.impact} /></td>
                          <td className={`px-4 py-2 text-right font-semibold ${r.annualDifference > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                            {r.annualDifference > 0 ? '+' : ''}{brl(r.annualDifference)}
                          </td>
                          <td className="px-4 py-2 text-right">{pct(r.priceAdjustmentPct)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            </div>
            <div className="lg:col-span-2">
              <Section title="Pendências" subtitle={`${data.pending.length} itens para resolver`}>
                <div className="card max-h-[28rem] space-y-1 overflow-y-auto p-2">
                  {data.pending.length === 0 && <p className="p-3 text-sm text-slate-500">Nada pendente. 🎉</p>}
                  {data.pending.map((p, i) => (
                    <Link
                      key={`${p.clientId}-${p.type}-${i}`}
                      to={`/escritorio/clientes/${p.clientId}`}
                      className="flex items-start gap-3 rounded-lg p-2 hover:bg-slate-50"
                    >
                      <span className="mt-0.5 shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {PENDING_LABEL[p.type] ?? p.type}
                      </span>
                      <span className="text-sm">
                        <span className="font-medium">{p.clientName}</span>
                        <span className="block text-slate-500">{p.message}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </Section>
            </div>
          </div>
          <Disclaimer text={data.disclaimer} />
        </div>
      )}
    </div>
  );
}
