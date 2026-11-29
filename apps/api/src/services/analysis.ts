import type { Client, MonthlyEntry, PayerRevenue } from '@prisma/client';
import { num, prisma } from '../db';
import { monthKey } from '../http';
import {
  computeMonth,
  DEFAULT_SETTINGS,
  FIRST_YEAR,
  FULL_REFORM_YEAR,
  projectYears,
  resolveParams,
  round2,
  sumInputs,
  type ClientProfile,
  type ImpactLevel,
  type MonthInput,
  type MonthResult,
  type ParameterVersion,
  type ProjectionYear,
  type YearParams,
} from '../engine';

export type EntryWithPayers = MonthlyEntry & { payers: PayerRevenue[] };
export type ClientWithEntries = Client & { entries: EntryWithPayers[] };

export interface Alert {
  level: 'info' | 'atencao' | 'alto';
  code: string;
  title: string;
  message: string;
}

export interface MonthRow {
  month: string;
  revenue: number;
  expenses: number;
  taxPaid: number;
  taxLegacy: number;
  leftover: number;
  result: MonthResult;
}

export interface PayerRow {
  payerName: string;
  isPrivate: boolean;
  revenue: number;
  hasTaxRevisionClause: boolean;
  adjustment2027Pct: number | null;
  adjustment2033Pct: number | null;
  alert: boolean;
}

export interface ClientAnalysis {
  client: {
    id: string; name: string; document: string; regime: string; sector: string; profession: string | null;
    cnae: string | null; reductionPct: number; issRate: number; b2bSharePct: number; isClinic: boolean;
    assignedToId: string | null;
  };
  currentMonth: string | null;
  months: MonthRow[];
  current: MonthRow | null;
  annual: {
    year: number;
    months: number;
    revenue: number; taxPaid: number; taxLegacy: number; leftover: number;
    previous: { revenue: number; taxPaid: number; leftover: number } | null;
  } | null;
  base12: MonthInput | null;
  projection: ProjectionYear[];
  fullReform: MonthResult | null;
  /** Diferença anual estimada no regime pleno (2033), com o faturamento dos últimos 12 meses. */
  fullReformAnnualDifference: number;
  fullReformDifferencePct: number;
  impact: ImpactLevel | 'A_CONFIRMAR' | 'SEM_DADOS';
  payers: PayerRow[];
  alerts: Alert[];
}

export async function loadParamVersions(officeId: string): Promise<ParameterVersion[]> {
  const rows = await prisma.taxParameter.findMany({ where: { officeId } });
  return rows.map((r) => ({
    year: r.year,
    cbsRate: num(r.cbsRate),
    ibsRate: num(r.ibsRate),
    issFactor: num(r.issFactor),
    pisCofinsActive: r.pisCofinsActive,
    testYear: r.testYear,
    validFrom: r.validFrom,
  }));
}

export const TRANSITION_YEARS = Array.from({ length: FULL_REFORM_YEAR - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);

export function toProfile(c: Client): ClientProfile {
  return {
    regime: c.regime,
    sector: c.sector,
    reductionPct: num(c.reductionPct),
    issRate: num(c.issRate),
    b2bSharePct: num(c.b2bSharePct),
  };
}

export function toInput(e: MonthlyEntry): MonthInput {
  return {
    revenue: num(e.revenue),
    pjPurchases: num(e.pjPurchases),
    therapistTransfers: num(e.therapistTransfers),
    payroll: num(e.payroll),
    otherExpenses: num(e.otherExpenses),
    simplesDas: num(e.simplesDas),
  };
}

const brl = (v: number): string => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (v: number): string => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

export function analyzeClient(
  client: ClientWithEntries,
  versions: ParameterVersion[],
  at: Date = new Date(),
): ClientAnalysis {
  const profile = toProfile(client);
  const paramsFor = (year: number): YearParams => resolveParams(versions, year, at);
  const entries = [...client.entries].sort((a, b) => a.month.getTime() - b.month.getTime());

  // Cada mês é calculado com as regras do próprio ano e o faturamento dos 12 meses até ele.
  const allRows: MonthRow[] = entries.map((e, i) => {
    const input = toInput(e);
    const window = entries.slice(Math.max(0, i - 11), i + 1).map(toInput);
    const annualRevenue = sumInputs(window).revenue * (12 / window.length);
    const result = computeMonth(profile, input, paramsFor(e.month.getUTCFullYear()), { annualRevenue });
    return {
      month: monthKey(e.month),
      revenue: input.revenue,
      expenses: round2(input.pjPurchases + input.therapistTransfers + input.payroll + input.otherExpenses),
      taxPaid: result.taxPaid,
      taxLegacy: result.taxLegacy,
      leftover: result.leftover,
      result,
    };
  });

  const months = allRows.slice(-12);
  const current = allRows.at(-1) ?? null;
  const previous = allRows.at(-2) ?? null;
  const last12 = entries.slice(-12).map(toInput);
  const base12 = last12.length ? sumInputs(last12) : null;
  if (base12 && last12.length < 12) {
    // Menos de 12 meses lançados: anualiza pela média.
    const factor = 12 / last12.length;
    (Object.keys(base12) as (keyof MonthInput)[]).forEach((k) => (base12[k] *= factor));
  }

  let annual: ClientAnalysis['annual'] = null;
  if (current) {
    const year = Number(current.month.slice(0, 4));
    const monthNumber = Number(current.month.slice(5, 7));
    const inYear = allRows.filter((r) => r.month.startsWith(`${year}-`));
    const samePeriodLastYear = allRows.filter(
      (r) => r.month.startsWith(`${year - 1}-`) && Number(r.month.slice(5, 7)) <= monthNumber,
    );
    const sum = (rows: MonthRow[], k: 'revenue' | 'taxPaid' | 'taxLegacy' | 'leftover'): number =>
      round2(rows.reduce((s, r) => s + r[k], 0));
    annual = {
      year,
      months: inYear.length,
      revenue: sum(inYear, 'revenue'),
      taxPaid: sum(inYear, 'taxPaid'),
      taxLegacy: sum(inYear, 'taxLegacy'),
      leftover: sum(inYear, 'leftover'),
      previous: samePeriodLastYear.length
        ? { revenue: sum(samePeriodLastYear, 'revenue'), taxPaid: sum(samePeriodLastYear, 'taxPaid'), leftover: sum(samePeriodLastYear, 'leftover') }
        : null,
    };
  }

  const projection = base12 ? projectYears(profile, base12, TRANSITION_YEARS.map(paramsFor)) : [];
  const fullReform = base12 ? computeMonth(profile, base12, paramsFor(FULL_REFORM_YEAR), { annualRevenue: base12.revenue }) : null;
  const first = base12 ? computeMonth(profile, base12, paramsFor(2027), { annualRevenue: base12.revenue }) : null;

  let impact: ClientAnalysis['impact'] = 'SEM_DADOS';
  if (fullReform?.status === 'A_CONFIRMAR') impact = 'A_CONFIRMAR';
  else if (fullReform?.impact) impact = fullReform.impact;

  const currentEntry = entries.at(-1);
  const payers: PayerRow[] = (client.isClinic && currentEntry ? currentEntry.payers : []).map((p) => {
    const adjustment2033Pct = fullReform?.priceAdjustmentPct ?? null;
    return {
      payerName: p.payerName,
      isPrivate: p.isPrivate,
      revenue: num(p.revenue),
      hasTaxRevisionClause: p.hasTaxRevisionClause,
      adjustment2027Pct: first?.priceAdjustmentPct ?? null,
      adjustment2033Pct,
      // Convênio sem cláusula de revisão tributária é risco mesmo quando o imposto cai.
      alert: !p.isPrivate && !p.hasTaxRevisionClause,
    };
  });

  const analysis: ClientAnalysis = {
    client: {
      id: client.id, name: client.name, document: client.document, regime: client.regime, sector: client.sector,
      profession: client.profession, cnae: client.cnae, reductionPct: num(client.reductionPct),
      issRate: num(client.issRate), b2bSharePct: num(client.b2bSharePct), isClinic: client.isClinic,
      assignedToId: client.assignedToId,
    },
    currentMonth: current?.month ?? null,
    months,
    current,
    annual,
    base12,
    projection,
    fullReform,
    fullReformAnnualDifference: fullReform?.difference ?? 0,
    fullReformDifferencePct: base12 && base12.revenue > 0 && fullReform ? round2((fullReform.difference / base12.revenue) * 100) : 0,
    impact,
    payers,
    alerts: [],
  };
  analysis.alerts = buildAlerts(analysis, previous);
  return analysis;
}

function buildAlerts(a: ClientAnalysis, previous: MonthRow | null): Alert[] {
  const alerts: Alert[] = [];
  const flags = new Set([...(a.current?.result.flags ?? []), ...(a.fullReform?.flags ?? [])]);

  if (flags.has('SETOR_REGIME_PROPRIO')) {
    alerts.push({
      level: 'info', code: 'SETOR_REGIME_PROPRIO', title: 'Seu setor tem regras próprias',
      message: 'A reforma prevê um regime específico para a sua atividade. O cálculo será feito com o seu contador.',
    });
    return alerts;
  }
  if (a.impact === 'ALTO' || a.impact === 'ATENCAO') {
    const adj = a.fullReform?.priceAdjustmentPct;
    alerts.push({
      level: a.impact === 'ALTO' ? 'alto' : 'atencao', code: 'IMPACTO_REFORMA',
      title: a.impact === 'ALTO' ? 'A reforma pesa no seu caso' : 'Vale se planejar para a reforma',
      message: `Com o faturamento atual, quando a reforma estiver completa você pagaria ${brl(a.fullReformAnnualDifference)} a mais por ano`
        + (adj ? `. Para manter o mesmo resultado, o reajuste de preço seria de cerca de ${pct(adj)}.` : '.'),
    });
  }
  if (a.impact === 'FAVORAVEL' && a.fullReformAnnualDifference < 0) {
    alerts.push({
      level: 'info', code: 'IMPACTO_FAVORAVEL', title: 'Boa notícia',
      message: `Pelas regras previstas, você pagaria ${brl(-a.fullReformAnnualDifference)} a menos por ano quando a reforma estiver completa.`,
    });
  }
  if (flags.has('PF_ACIMA_LIMITE_NANO')) {
    alerts.push({
      level: 'atencao', code: 'PF_ACIMA_LIMITE_NANO', title: 'Você passou de R$ 40,5 mil no ano',
      message: 'Acima desse valor, a partir de 2027 você passa a ser contribuinte da CBS e do IBS e precisa emitir nota com esses impostos. Converse com seu contador sobre abrir empresa.',
    });
  } else if (flags.has('PF_NANOEMPREENDEDOR')) {
    alerts.push({
      level: 'info', code: 'PF_NANOEMPREENDEDOR', title: 'Você está no limite do nanoempreendedor',
      message: 'Faturando até R$ 40,5 mil por ano, você não paga CBS nem IBS. Fique de olho para não passar do limite.',
    });
  }
  if (flags.has('SIMPLES_B2B_ALTO')) {
    alerts.push({
      level: 'atencao', code: 'SIMPLES_B2B_ALTO', title: 'Muitos clientes empresa',
      message: 'Mais da metade das suas vendas é para empresas. No Simples, elas aproveitam menos crédito dos seus serviços. Pode valer a pena recolher a CBS e o IBS por fora do DAS.',
    });
  }
  const semClausula = a.payers.filter((p) => p.alert);
  if (semClausula.length) {
    const sobe = (a.fullReform?.priceAdjustmentPct ?? 0) > 0;
    alerts.push({
      level: sobe ? 'alto' : 'atencao', code: 'CONTRATO_SEM_CLAUSULA', title: 'Contratos sem cláusula de revisão',
      message: `${semClausula.map((p) => p.payerName).join(', ')}: sem cláusula de revisão tributária, `
        + (sobe
          ? 'o aumento de imposto não pode ser repassado automaticamente. Renegocie antes de 2027.'
          : 'qualquer mudança de alíquota fica por sua conta. Vale incluir a cláusula na próxima renovação.'),
    });
  }
  if (a.current && previous && previous.revenue > 0 && a.current.revenue > 0) {
    const atual = a.current.taxPaid / a.current.revenue;
    const anterior = previous.taxPaid / previous.revenue;
    if (atual - anterior > 0.005) {
      alerts.push({
        level: 'atencao', code: 'CARGA_SUBIU', title: 'Seus impostos subiram este mês',
        message: `O imposto passou de ${pct(anterior * 100)} para ${pct(atual * 100)} do faturamento em relação ao mês anterior.`,
      });
    }
  }
  return alerts;
}

export async function loadClientWithEntries(where: { id: string; officeId: string }, months = 24): Promise<ClientWithEntries | null> {
  const client = await prisma.client.findFirst({
    where,
    include: { entries: { include: { payers: true }, orderBy: { month: 'desc' }, take: months } },
  });
  return client;
}

export { DEFAULT_SETTINGS };
