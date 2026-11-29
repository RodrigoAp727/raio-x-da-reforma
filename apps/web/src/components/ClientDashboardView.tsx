import { useState } from 'react';
import { brl, monthLong, pct } from '../lib/format';
import type { ClientDashboard } from '../lib/types';
import { MonthlyChart, ProjectionChart } from './charts';
import { AlertList, Disclaimer, ImpactBadge, Kpi, Section, WhatsAppButton } from './ui';

/** Painel do cliente: usado no app do cliente e na ficha do cliente no escritório. */
export function ClientDashboardView({ data, showWhatsapp = true }: { data: ClientDashboard; showWhatsapp?: boolean }) {
  const [tab, setTab] = useState<'mes' | 'ano'>('mes');
  const cur = data.current;
  const confirmar = data.impact === 'A_CONFIRMAR';

  if (!cur) {
    return (
      <div className="card text-sm text-slate-600">
        Ainda não há lançamentos. Assim que o escritório registrar o primeiro mês, seus números aparecem aqui.
      </div>
    );
  }

  return (
    <div>
      {/* Frase principal, sem contabilês */}
      <div className="card bg-gradient-to-br from-brand-soft to-white">
        <p className="eyebrow">{monthLong(cur.month)}</p>
        <p className="mt-2 text-lg leading-snug sm:text-xl">
          Este mês você faturou <strong>{brl(cur.revenue)}</strong>, pagou <strong className="text-orange-600">{brl(cur.taxPaid)}</strong> de
          impostos e sobrou <strong className="text-brand">{brl(cur.leftover)}</strong>.
        </p>
        {!confirmar && (
          <p className="mt-2 text-sm text-slate-600">
            O imposto foi {pct(cur.result.effectiveRatePct)} do que você faturou. Despesas do mês: {brl(cur.expenses)}.
          </p>
        )}
        {showWhatsapp && (
          <div className="mt-4">
            <WhatsAppButton phone={data.office.whatsapp} name={data.client.name} />
          </div>
        )}
      </div>

      <div className="mt-4">
        <AlertList alerts={data.alerts} />
      </div>

      <div className="mt-6 inline-flex rounded-xl border border-slate-200 bg-white p-1 text-sm font-semibold" role="tablist">
        {(['mes', 'ano'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-lg px-4 py-1.5 ${tab === t ? 'bg-brand text-white' : 'text-slate-600'}`}
            type="button"
          >
            {t === 'mes' ? 'Mês a mês' : 'Ano e reforma'}
          </button>
        ))}
      </div>

      {tab === 'mes' ? (
        <Section title="Últimos 12 meses" subtitle="Quanto entrou, quanto foi de imposto e quanto sobrou">
          <div className="card">
            <MonthlyChart months={data.months} />
          </div>
        </Section>
      ) : (
        <YearView data={data} />
      )}

      {data.client.isClinic && data.payers.length > 0 && (
        <Section title="Seus convênios" subtitle="Reajuste necessário para manter o mesmo resultado">
          <div className="card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2">Convênio</th>
                  <th className="px-4 py-2 text-right">Faturamento no mês</th>
                  <th className="px-4 py-2 text-right">Reajuste em 2027</th>
                  <th className="px-4 py-2 text-right">Reajuste em 2033</th>
                  <th className="px-4 py-2">Cláusula de revisão</th>
                </tr>
              </thead>
              <tbody>
                {data.payers.map((p) => (
                  <tr key={p.payerName} className="border-t border-slate-100">
                    <td className="px-4 py-2 font-medium">{p.payerName}</td>
                    <td className="px-4 py-2 text-right">{brl(p.revenue)}</td>
                    <td className="px-4 py-2 text-right">{pct(p.adjustment2027Pct)}</td>
                    <td className="px-4 py-2 text-right">{pct(p.adjustment2033Pct)}</td>
                    <td className="px-4 py-2">
                      {p.isPrivate ? (
                        <span className="text-slate-400">particular</span>
                      ) : p.hasTaxRevisionClause ? (
                        <span className="text-emerald-700">✓ tem</span>
                      ) : (
                        <span className="font-semibold text-red-600">✗ não tem</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <Disclaimer text={data.disclaimer} />
    </div>
  );
}

function YearView({ data }: { data: ClientDashboard }) {
  const a = data.annual;
  const var_ = (now: number, before?: number) => (before ? ((now - before) / before) * 100 : null);
  const full = data.fullReform;
  return (
    <>
      {a && (
        <Section title={`${a.year} até agora`} subtitle={`${a.months} ${a.months === 1 ? 'mês' : 'meses'} lançados${a.previous ? ', comparado ao mesmo período do ano anterior' : ''}`}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Kpi label="Faturamento" value={brl(a.revenue)} hint={a.previous ? `${pct(var_(a.revenue, a.previous.revenue))} vs ano anterior` : undefined} />
            <Kpi label="Impostos" value={brl(a.taxPaid)} hint={a.previous ? `${pct(var_(a.taxPaid, a.previous.taxPaid))} vs ano anterior` : undefined} />
            <Kpi label="O que sobrou" value={brl(a.leftover)} hint={a.previous ? `${pct(var_(a.leftover, a.previous.leftover))} vs ano anterior` : undefined} />
          </div>
        </Section>
      )}

      {data.impact !== 'A_CONFIRMAR' && full && (
        <Section title="Sistema antigo × novo" subtitle="Com o faturamento dos últimos 12 meses, quando a reforma estiver completa (2033)">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Kpi label="Imposto por ano hoje" value={brl(full.taxLegacy)} hint="PIS/Cofins + ISS ou DAS" />
            <Kpi label="Imposto por ano em 2033" value={brl(full.taxPaid)} hint="CBS + IBS" />
            <Kpi
              label="Diferença por ano"
              value={`${full.difference > 0 ? '+' : ''}${brl(full.difference)}`}
              tone={full.difference > 0 ? 'alto' : 'bom'}
              hint={<span className="inline-flex items-center gap-2">Impacto <ImpactBadge impact={data.impact} /></span>}
            />
          </div>
          {full.priceAdjustmentPct != null && full.priceAdjustmentPct > 0 && (
            <p className="mt-3 text-sm text-slate-600">
              Para manter o mesmo resultado, seus preços precisariam subir cerca de <strong>{pct(full.priceAdjustmentPct)}</strong> até 2033.
            </p>
          )}
        </Section>
      )}

      {data.projection.length > 0 && data.impact !== 'A_CONFIRMAR' && (
        <Section title="Projeção ano a ano até 2033" subtitle="Mesmo faturamento e despesas; muda só a regra de cada ano">
          <div className="card">
            <ProjectionChart projection={data.projection} />
          </div>
        </Section>
      )}
    </>
  );
}
