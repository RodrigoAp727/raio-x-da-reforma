import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorBox, Loading } from '../../components/ui';
import { send } from '../../lib/api';
import { formatDocument, REGIME_LABEL } from '../../lib/format';
import type { ClientListItem, OfficeDashboard } from '../../lib/types';
import { useFetch } from '../../lib/useFetch';
import { ClientForm } from './ClientForm';

interface ImportResponse {
  created: number;
  ready: number;
  errors: { line: number; message: string }[];
  preview: { name: string; document: string; regime: string; reductionPct: number }[];
}

export function ClientsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<'lista' | 'novo' | 'importar'>('lista');
  const { data, error, loading, reload } = useFetch<ClientListItem[]>(`/clients${search ? `?search=${encodeURIComponent(search)}` : ''}`);
  const team = useFetch<OfficeDashboard>('/dashboard/office').data?.filters.team ?? [];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Cadastro</p>
          <h1 className="text-2xl font-extrabold tracking-tight">Clientes</h1>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={() => setMode('importar')} type="button">Importar planilha</button>
          <button className="btn-primary" onClick={() => setMode('novo')} type="button">+ Novo cliente</button>
        </div>
      </div>

      {mode === 'novo' && (
        <div className="card mt-4">
          <h2 className="mb-3 font-bold">Novo cliente</h2>
          <ClientForm team={team} onSaved={(id) => navigate(`/escritorio/clientes/${id}`)} onCancel={() => setMode('lista')} />
        </div>
      )}
      {mode === 'importar' && <ImportBox onDone={() => { setMode('lista'); void reload(); }} onCancel={() => setMode('lista')} />}

      <div className="mt-4">
        <input className="input max-w-sm" placeholder="Buscar pelo nome" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar cliente" />
      </div>
      {loading && <Loading />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && (
        <div className="card mt-3 overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2">Cliente</th>
                <th className="px-4 py-2">Regime</th>
                <th className="px-4 py-2">Redução</th>
                <th className="px-4 py-2">Responsável</th>
                <th className="px-4 py-2">Acesso ao app</th>
                <th className="px-4 py-2 text-right">Meses lançados</th>
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2">
                    <Link to={`/escritorio/clientes/${c.id}`} className="font-medium hover:text-brand">{c.name}</Link>
                    <div className="text-xs text-slate-500">{formatDocument(c.document)}{c.profession ? ` · ${c.profession}` : ''}</div>
                  </td>
                  <td className="px-4 py-2">{REGIME_LABEL[c.regime]}</td>
                  <td className="px-4 py-2">{Number(c.reductionPct)}%</td>
                  <td className="px-4 py-2">{c.assignedTo?.name ?? '—'}</td>
                  <td className="px-4 py-2">{c.login ? <span className="text-emerald-700">{c.login.email}</span> : <span className="text-slate-400">sem acesso</span>}</td>
                  <td className="px-4 py-2 text-right">{c._count.entries}</td>
                </tr>
              ))}
              {data.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">Nenhum cliente encontrado.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ImportBox({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(dryRun: boolean) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append('file', file);
    try {
      const r = await send<ImportResponse>('POST', `/clients/import${dryRun ? '?dryRun=true' : ''}`, form);
      setResult(r);
      if (!dryRun) onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card mt-4">
      <h2 className="font-bold">Importar clientes</h2>
      <p className="mt-1 text-sm text-slate-600">
        Planilha <strong>.xlsx</strong> ou <strong>.csv</strong> com as colunas:{' '}
        <code className="rounded bg-slate-100 px-1">nome, cpf/cnpj, regime, cnae, faturamento, compras, b2b, reducao</code>.
        Faturamento e compras mensais viram o lançamento do mês atual. Sem “reducao”, usamos a sugestão pelo CNAE.
      </p>
      <a className="mt-2 inline-block text-sm font-semibold text-brand" href="/modelo-clientes.csv" download>Baixar planilha modelo</a>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input type="file" accept=".xlsx,.csv" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); }} aria-label="Arquivo da planilha" />
        <button className="btn-ghost" disabled={!file || busy} onClick={() => void run(true)} type="button">Conferir</button>
        <button className="btn-primary" disabled={!file || busy || (result !== null && result.ready === 0)} onClick={() => void run(false)} type="button">Importar</button>
        <button className="btn-ghost" onClick={onCancel} type="button">Fechar</button>
      </div>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {result && (
        <div className="mt-3 space-y-2 text-sm">
          <p><strong>{result.ready}</strong> clientes prontos para importar{result.errors.length ? `, ${result.errors.length} com erro` : ''}.</p>
          {result.errors.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-red-700">
              {result.errors.map((e, i) => <li key={i}>{e.line ? `Linha ${e.line}: ` : ''}{e.message}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
