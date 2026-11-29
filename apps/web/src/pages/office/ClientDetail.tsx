import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ClientDashboardView } from '../../components/ClientDashboardView';
import { ErrorBox, ImpactBadge, Loading } from '../../components/ui';
import { ApiError, send } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { brl, formatDocument, monthShort, parseMoney, REGIME_LABEL } from '../../lib/format';
import type { ClientDashboard, Entry, OfficeDashboard } from '../../lib/types';
import { useFetch } from '../../lib/useFetch';
import { ClientForm, type ClientFormValues } from './ClientForm';

type Tab = 'painel' | 'lancamentos' | 'cadastro' | 'acesso';

export function ClientDetail() {
  const { id = '' } = useParams();
  const [tab, setTab] = useState<Tab>('painel');
  const dash = useFetch<ClientDashboard>(`/dashboard/clients/${id}`);

  if (dash.loading && !dash.data) return <Loading />;
  if (dash.error) return <ErrorBox message={dash.error} onRetry={dash.reload} />;
  if (!dash.data) return null;
  const c = dash.data.client;

  return (
    <div>
      <Link to="/escritorio/clientes" className="text-sm text-brand">← Clientes</Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">{c.name}</h1>
        <ImpactBadge impact={dash.data.impact} />
      </div>
      <p className="text-sm text-slate-500">
        {formatDocument(c.document)} · {REGIME_LABEL[c.regime]} · redução {c.reductionPct}%{c.profession ? ` · ${c.profession}` : ''}
      </p>

      <div className="mt-4 flex gap-1 overflow-x-auto border-b border-slate-200" role="tablist">
        {([
          ['painel', 'Painel'],
          ['lancamentos', 'Lançamentos'],
          ['cadastro', 'Cadastro'],
          ['acesso', 'Acesso ao app'],
        ] as [Tab, string][]).map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold ${tab === k ? 'border-brand text-brand' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {tab === 'painel' && <ClientDashboardView data={dash.data} showWhatsapp={false} />}
        {tab === 'lancamentos' && <Entries clientId={id} isClinic={c.isClinic} regime={c.regime} onChange={dash.reload} />}
        {tab === 'cadastro' && <EditClient clientId={id} onSaved={dash.reload} />}
        {tab === 'acesso' && <ClientLogin clientId={id} />}
      </div>
    </div>
  );
}

function EditClient({ clientId, onSaved }: { clientId: string; onSaved: () => void }) {
  const { data } = useFetch<Record<string, unknown>>(`/clients/${clientId}`);
  const team = useFetch<OfficeDashboard>('/dashboard/office').data?.filters.team ?? [];
  const [ok, setOk] = useState(false);
  if (!data) return <Loading />;
  const initial: ClientFormValues = {
    name: String(data.name), document: String(data.document), regime: String(data.regime), cnae: String(data.cnae ?? ''),
    profession: String(data.profession ?? ''), sector: String(data.sector), reductionPct: String(Number(data.reductionPct)),
    issRate: String(Number(data.issRate)), b2bSharePct: String(Number(data.b2bSharePct)), isClinic: Boolean(data.isClinic),
    assignedToId: String(data.assignedToId ?? ''),
  };
  return (
    <div className="card max-w-3xl">
      {ok && <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">Cadastro salvo.</p>}
      <ClientForm initial={initial} clientId={clientId} team={team} onSaved={() => { setOk(true); onSaved(); }} />
    </div>
  );
}

interface PayerDraft { payerName: string; isPrivate: boolean; revenue: string; hasTaxRevisionClause: boolean }

const MONEY_FIELDS: [keyof Omit<Entry, 'id' | 'month' | 'payers'>, string, string][] = [
  ['revenue', 'Faturamento', 'Total das notas emitidas no mês'],
  ['pjPurchases', 'Compras de empresas (PJ)', 'Geram crédito de CBS/IBS'],
  ['therapistTransfers', 'Repasses a terapeutas PJ', 'Crédito pela alíquota reduzida da saúde'],
  ['payroll', 'Folha de pagamento', 'Não gera crédito'],
  ['otherExpenses', 'Outras despesas', 'Aluguel, contas, etc.'],
  ['simplesDas', 'DAS pago', 'Só para Simples e MEI'],
];

function Entries({ clientId, isClinic, regime, onChange }: { clientId: string; isClinic: boolean; regime: string; onChange: () => void }) {
  const { user } = useAuth();
  const list = useFetch<Entry[]>(`/clients/${clientId}/entries`);
  const thisMonth = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [values, setValues] = useState<Record<string, string>>({});
  const [payers, setPayers] = useState<PayerDraft[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  function load(e: Entry) {
    setMonth(e.month);
    setValues(Object.fromEntries(MONEY_FIELDS.map(([k]) => [k, Number(e[k]).toLocaleString('pt-BR', { minimumFractionDigits: 2 })])));
    setPayers(e.payers.map((p) => ({ ...p, revenue: Number(p.revenue).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) })));
    setMsg(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await send('PUT', `/clients/${clientId}/entries/${month}`, {
        ...Object.fromEntries(MONEY_FIELDS.map(([k]) => [k, parseMoney(values[k] ?? '')])),
        payers: payers.filter((p) => p.payerName.trim()).map((p) => ({ ...p, revenue: parseMoney(p.revenue) })),
      });
      setMsg({ ok: true, text: `Lançamento de ${monthShort(month)} salvo.` });
      void list.reload();
      onChange();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError && e.details ? e.details.map((d) => d.message).join('; ') : (e as Error).message });
    } finally {
      setSaving(false);
    }
  }

  async function remove(m: string) {
    if (!window.confirm(`Excluir o lançamento de ${monthShort(m)}?`)) return;
    await send('DELETE', `/clients/${clientId}/entries/${m}`);
    void list.reload();
    onChange();
  }

  const payersTotal = payers.reduce((s, p) => s + parseMoney(p.revenue), 0);
  const visibleFields = MONEY_FIELDS.filter(([k]) => k !== 'simplesDas' || regime === 'SIMPLES' || regime === 'MEI');

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      <form onSubmit={submit} className="card lg:col-span-2">
        <h2 className="font-bold">Lançar ou corrigir um mês</h2>
        <div className="mt-3">
          <label className="label" htmlFor="e-mes">Mês de competência</label>
          <input id="e-mes" type="month" className="input" value={month} onChange={(e) => setMonth(e.target.value)} required />
        </div>
        <div className="mt-3 space-y-3">
          {visibleFields.map(([k, label, hint]) => (
            <div key={k}>
              <label className="label" htmlFor={`e-${k}`}>{label}</label>
              <input id={`e-${k}`} className="input" inputMode="decimal" placeholder="0,00" value={values[k] ?? ''} onChange={(e) => setValues((s) => ({ ...s, [k]: e.target.value }))} />
              <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
            </div>
          ))}
        </div>

        {isClinic && (
          <div className="mt-4 rounded-xl bg-slate-50 p-3">
            <div className="text-sm font-semibold">Faturamento por convênio</div>
            <div className="mt-2 space-y-3">
              {payers.map((p, i) => (
                <div key={i} className="space-y-1.5 rounded-lg bg-white p-2 ring-1 ring-slate-200">
                  <div className="flex gap-2">
                    <input className="input" placeholder="Convênio ou Particular" value={p.payerName} aria-label="Nome do convênio"
                      onChange={(e) => setPayers((s) => s.map((x, j) => (j === i ? { ...x, payerName: e.target.value } : x)))} />
                    <input className="input w-36" placeholder="0,00" inputMode="decimal" value={p.revenue} aria-label="Faturamento do convênio"
                      onChange={(e) => setPayers((s) => s.map((x, j) => (j === i ? { ...x, revenue: e.target.value } : x)))} />
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={p.isPrivate} onChange={(e) => setPayers((s) => s.map((x, j) => (j === i ? { ...x, isPrivate: e.target.checked } : x)))} />
                      Particular
                    </label>
                    {!p.isPrivate && (
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={p.hasTaxRevisionClause} onChange={(e) => setPayers((s) => s.map((x, j) => (j === i ? { ...x, hasTaxRevisionClause: e.target.checked } : x)))} />
                        Contrato tem cláusula de revisão tributária
                      </label>
                    )}
                    <button type="button" className="ml-auto text-red-600" onClick={() => setPayers((s) => s.filter((_, j) => j !== i))}>remover</button>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" className="mt-2 text-sm font-semibold text-brand"
              onClick={() => setPayers((s) => [...s, { payerName: '', isPrivate: false, revenue: '', hasTaxRevisionClause: false }])}>
              + adicionar convênio
            </button>
            {payers.length > 0 && Math.abs(payersTotal - parseMoney(values.revenue ?? '')) > 1 && (
              <p className="mt-2 text-xs text-amber-700">A soma dos convênios ({brl(payersTotal)}) é diferente do faturamento informado.</p>
            )}
          </div>
        )}

        {msg && <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}
        <button className="btn-primary mt-4 w-full" disabled={saving} type="submit">{saving ? 'Salvando…' : 'Salvar lançamento'}</button>
      </form>

      <div className="lg:col-span-3">
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2">Mês</th>
                <th className="px-4 py-2 text-right">Faturamento</th>
                <th className="px-4 py-2 text-right">Compras PJ</th>
                <th className="px-4 py-2 text-right">Folha</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {list.data?.map((e) => (
                <tr key={e.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2 font-medium">{monthShort(e.month)}</td>
                  <td className="px-4 py-2 text-right">{brl(Number(e.revenue))}</td>
                  <td className="px-4 py-2 text-right">{brl(Number(e.pjPurchases))}</td>
                  <td className="px-4 py-2 text-right">{brl(Number(e.payroll))}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <button type="button" className="font-semibold text-brand" onClick={() => load(e)}>editar</button>
                    {user?.role === 'ADMIN' || user?.role === 'ACCOUNTANT' ? (
                      <button type="button" className="ml-3 text-red-600" onClick={() => void remove(e.month)}>excluir</button>
                    ) : null}
                  </td>
                </tr>
              ))}
              {list.data?.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">Nenhum lançamento ainda.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ClientLogin({ clientId }: { clientId: string }) {
  const { data, reload } = useFetch<{ loginEmail: string | null; name: string }>(`/clients/${clientId}`);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await send('PUT', `/clients/${clientId}/login`, { email, password });
      setMsg({ ok: true, text: 'Acesso salvo. Envie o e-mail e a senha ao cliente.' });
      setPassword('');
      void reload();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError && err.details ? err.details.map((d) => d.message).join('; ') : (err as Error).message });
    }
  }

  return (
    <form onSubmit={submit} className="card max-w-md space-y-3">
      <p className="text-sm text-slate-600">
        {data?.loginEmail ? <>Acesso atual: <strong>{data.loginEmail}</strong>. Preencha para trocar.</> : 'Este cliente ainda não tem acesso ao app.'}
      </p>
      <div>
        <label className="label" htmlFor="l-email">E-mail do cliente</label>
        <input id="l-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      <div>
        <label className="label" htmlFor="l-senha">Senha (mínimo 8 caracteres)</label>
        <input id="l-senha" className="input" type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      {msg && <p className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}
      <button className="btn-primary" type="submit">Salvar acesso</button>
    </form>
  );
}
