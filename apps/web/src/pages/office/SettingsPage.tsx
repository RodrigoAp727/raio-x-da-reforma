import { useEffect, useState, type FormEvent } from 'react';
import { Loading } from '../../components/ui';
import { ApiError, send } from '../../lib/api';
import type { Office } from '../../lib/types';
import { useFetch } from '../../lib/useFetch';

interface Member { id: string; name: string; email: string; role: 'ADMIN' | 'ACCOUNTANT'; _count: { assigned: number } }

const errorText = (e: unknown) => (e instanceof ApiError && e.details ? e.details.map((d) => d.message).join('; ') : (e as Error).message);

export function SettingsPage() {
  return (
    <div>
      <p className="eyebrow">Configurações</p>
      <h1 className="text-2xl font-extrabold tracking-tight">Equipe e marca do escritório</h1>
      <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Brand />
        <Team />
      </div>
      <div className="card mt-6 text-sm text-slate-600">
        <strong>Cobrança:</strong> planos por número de clientes chegam numa próxima fase (integração Asaas ou Mercado Pago).
      </div>
    </div>
  );
}

function Brand() {
  const { data, reload } = useFetch<Office>('/settings/office');
  const [v, setV] = useState({ name: '', whatsapp: '', primaryColor: '#0f766e' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (data) setV({ name: data.name, whatsapp: data.whatsapp ?? '', primaryColor: data.primaryColor });
  }, [data]);
  if (!data) return <Loading />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await send('PATCH', '/settings/office', { ...v, whatsapp: v.whatsapp.replace(/\D/g, '') || null });
      setMsg({ ok: true, text: 'Marca salva. A nova cor vale a partir do próximo login.' });
      void reload();
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) });
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-3">
      <h2 className="font-bold">Marca (white label)</h2>
      <div>
        <label className="label" htmlFor="o-nome">Nome do escritório</label>
        <input id="o-nome" className="input" value={v.name} onChange={(e) => setV((s) => ({ ...s, name: e.target.value }))} />
      </div>
      <div>
        <label className="label" htmlFor="o-zap">WhatsApp (botão “Falar com meu contador”)</label>
        <input id="o-zap" className="input" placeholder="11999998888" value={v.whatsapp} onChange={(e) => setV((s) => ({ ...s, whatsapp: e.target.value }))} />
      </div>
      <div>
        <label className="label" htmlFor="o-cor">Cor principal</label>
        <div className="flex items-center gap-3">
          <input id="o-cor" type="color" className="h-10 w-16 rounded" value={v.primaryColor} onChange={(e) => setV((s) => ({ ...s, primaryColor: e.target.value }))} />
          <code className="text-sm">{v.primaryColor}</code>
        </div>
      </div>
      {msg && <p className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}
      <button className="btn-primary" type="submit">Salvar</button>
    </form>
  );
}

function Team() {
  const { data, reload } = useFetch<Member[]>('/settings/team');
  const [v, setV] = useState({ name: '', email: '', role: 'ACCOUNTANT', password: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await send('POST', '/settings/team', v);
      setMsg({ ok: true, text: `${v.name} foi convidado. Envie o e-mail e a senha provisória.` });
      setV({ name: '', email: '', role: 'ACCOUNTANT', password: '' });
      void reload();
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) });
    }
  }

  return (
    <div className="card">
      <h2 className="font-bold">Equipe</h2>
      <ul className="mt-2 divide-y divide-slate-100 text-sm">
        {data?.map((m) => (
          <li key={m.id} className="flex justify-between py-2">
            <span><strong>{m.name}</strong> <span className="text-slate-500">{m.email}</span></span>
            <span className="text-slate-500">{m.role === 'ADMIN' ? 'admin' : 'contador'} · {m._count.assigned} clientes</span>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
        <div className="text-sm font-semibold">Convidar alguém</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input className="input" placeholder="Nome" aria-label="Nome" value={v.name} onChange={(e) => setV((s) => ({ ...s, name: e.target.value }))} required />
          <input className="input" type="email" placeholder="E-mail" aria-label="E-mail" value={v.email} onChange={(e) => setV((s) => ({ ...s, email: e.target.value }))} required />
          <select className="input" aria-label="Papel" value={v.role} onChange={(e) => setV((s) => ({ ...s, role: e.target.value }))}>
            <option value="ACCOUNTANT">Contador</option>
            <option value="ADMIN">Admin</option>
          </select>
          <input className="input" type="password" minLength={8} placeholder="Senha provisória" aria-label="Senha provisória" value={v.password} onChange={(e) => setV((s) => ({ ...s, password: e.target.value }))} required />
        </div>
        {msg && <p className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}
        <button className="btn-primary" type="submit">Convidar</button>
      </form>
    </div>
  );
}
