import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, get, send } from '../../lib/api';
import { REGIME_LABEL, SECTOR_LABEL } from '../../lib/format';

export interface ClientFormValues {
  name: string;
  document: string;
  regime: string;
  cnae: string;
  profession: string;
  sector: string;
  reductionPct: string;
  issRate: string;
  b2bSharePct: string;
  isClinic: boolean;
  assignedToId: string;
}

export const EMPTY_CLIENT: ClientFormValues = {
  name: '', document: '', regime: 'PRESUMIDO', cnae: '', profession: '', sector: 'SERVICOS',
  reductionPct: '0', issRate: '5', b2bSharePct: '0', isClinic: false, assignedToId: '',
};

/** Formulário de cadastro e edição de cliente, com sugestão de redução pelo CNAE. */
export function ClientForm({
  initial = EMPTY_CLIENT,
  clientId,
  team,
  onSaved,
  onCancel,
}: {
  initial?: ClientFormValues;
  clientId?: string;
  team: { id: string; name: string }[];
  onSaved: (id: string) => void;
  onCancel?: () => void;
}) {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [suggested, setSuggested] = useState<{ reductionPct: number; sector: string } | null>(null);

  const set = (k: keyof ClientFormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));

  // Sugere redução e setor sempre que o CNAE muda (2 primeiros dígitos bastam).
  useEffect(() => {
    if (v.cnae.replace(/\D/g, '').length < 2) return setSuggested(null);
    const t = setTimeout(() => {
      get<{ reductionPct: number; sector: string }>(`/clients/suggest?cnae=${encodeURIComponent(v.cnae)}`).then(setSuggested).catch(() => undefined);
    }, 300);
    return () => clearTimeout(t);
  }, [v.cnae]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setMessage(null);
    const body = {
      ...v,
      cnae: v.cnae || null,
      profession: v.profession || null,
      assignedToId: v.assignedToId || null,
      reductionPct: Number(v.reductionPct.replace(',', '.')),
      issRate: Number(v.issRate.replace(',', '.')),
      b2bSharePct: Number(v.b2bSharePct.replace(',', '.')),
    };
    try {
      const saved = await send<{ id: string }>(clientId ? 'PATCH' : 'POST', clientId ? `/clients/${clientId}` : '/clients', body);
      onSaved(saved.id);
    } catch (err) {
      if (err instanceof ApiError && err.details) {
        setErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
      }
      setMessage((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const field = (k: keyof ClientFormValues, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className="label" htmlFor={`c-${k}`}>{label}</label>
      <input id={`c-${k}`} className="input" value={v[k] as string} onChange={set(k)} {...props} />
      {errors[k] && <p className="mt-1 text-xs text-red-600">{errors[k]}</p>}
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {field('name', 'Nome ou razão social', { required: true })}
        {field('document', 'CPF ou CNPJ', { required: true, placeholder: 'Somente números ou com pontuação' })}
        <div>
          <label className="label" htmlFor="c-regime">Regime</label>
          <select id="c-regime" className="input" value={v.regime} onChange={set('regime')}>
            {Object.entries(REGIME_LABEL).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </div>
        {field('cnae', 'CNAE', { placeholder: 'ex.: 8650-0/03' })}
        {field('profession', 'Profissão / atividade', { placeholder: 'ex.: Psicologia' })}
        <div>
          <label className="label" htmlFor="c-sector">Setor</label>
          <select id="c-sector" className="input" value={v.sector} onChange={set('sector')}>
            {Object.entries(SECTOR_LABEL).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          {v.sector !== 'SERVICOS' && <p className="mt-1 text-xs text-amber-700">Regime próprio: fica “a confirmar com o contador”, sem cálculo.</p>}
        </div>
        <div>
          {field('reductionPct', 'Redução da CBS/IBS (%)', { inputMode: 'decimal' })}
          {suggested && Number(v.reductionPct) !== suggested.reductionPct && (
            <button
              type="button"
              className="mt-1 text-xs font-semibold text-brand"
              onClick={() => setV((s) => ({ ...s, reductionPct: String(suggested.reductionPct), sector: suggested.sector }))}
            >
              Usar a sugestão pelo CNAE: {suggested.reductionPct}%
            </button>
          )}
        </div>
        {field('issRate', 'ISS do município (%)', { inputMode: 'decimal' })}
        {field('b2bSharePct', 'Vendas para empresas (%)', { inputMode: 'decimal' })}
        <div>
          <label className="label" htmlFor="c-resp">Contador responsável</label>
          <select id="c-resp" className="input" value={v.assignedToId} onChange={set('assignedToId')}>
            <option value="">—</option>
            {team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={v.isClinic} onChange={set('isClinic')} className="h-4 w-4 accent-[rgb(var(--brand))]" />
        É clínica (separa o faturamento por convênio e particular)
      </label>
      {message && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{message}</p>}
      <div className="flex gap-2">
        <button className="btn-primary" disabled={saving} type="submit">{saving ? 'Salvando…' : 'Salvar'}</button>
        {onCancel && <button className="btn-ghost" onClick={onCancel} type="button">Cancelar</button>}
      </div>
    </form>
  );
}
