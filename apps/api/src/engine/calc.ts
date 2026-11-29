import { DEFAULT_SETTINGS, FULL_REFORM_YEAR } from './rates';
import type {
  ClientProfile,
  EngineSettings,
  Flag,
  ImpactLevel,
  MonthInput,
  MonthResult,
  Sector,
  TaxBreakdown,
  YearParams,
} from './types';

export const SPECIAL_SECTORS: Sector[] = [
  'FINANCEIRO',
  'IMOBILIARIO',
  'OPERADORA_SAUDE',
  'COOPERATIVA',
  'TRANSPORTE',
  'COMERCIO_INDUSTRIA',
];

export const round2 = (v: number): number => Math.round((v + Number.EPSILON) * 100) / 100;

const emptyBreakdown = (): TaxBreakdown => ({
  pisCofins: 0, iss: 0, cbs: 0, ibs: 0, das: 0, credits: 0, creditCarry: 0,
});

const total = (b: TaxBreakdown): number => b.pisCofins + b.iss + b.cbs + b.ibs + b.das;

const expenses = (m: MonthInput): number =>
  m.pjPurchases + m.therapistTransfers + m.payroll + m.otherExpenses;

export function isSpecialSector(sector: Sector): boolean {
  return SPECIAL_SECTORS.includes(sector);
}

/** Sistema atual: PIS/Cofins + ISS (Presumido, Real e PF) ou DAS (Simples e MEI). */
export function legacyTaxes(profile: ClientProfile, m: MonthInput, s: EngineSettings = DEFAULT_SETTINGS): TaxBreakdown {
  const b = emptyBreakdown();
  const iss = m.revenue * (profile.issRate / 100);
  switch (profile.regime) {
    case 'MEI':
    case 'SIMPLES':
      b.das = m.simplesDas;
      break;
    case 'PF':
      b.iss = iss;
      break;
    case 'PRESUMIDO':
      b.pisCofins = m.revenue * s.pisCofinsPresumido;
      b.iss = iss;
      break;
    case 'REAL':
      // Não cumulativo: crédito de 9,25% sobre as compras de PJ.
      b.pisCofins = Math.max(0, (m.revenue - m.pjPurchases) * s.pisCofinsReal);
      b.iss = iss;
      break;
  }
  return b;
}

/**
 * CBS/IBS no regime regular: débito = faturamento × alíquota × (1 − redução);
 * créditos = compras × alíquota cheia + repasses de saúde × alíquota reduzida.
 */
function regularIva(profile: ClientProfile, m: MonthInput, p: YearParams, s: EngineSettings, b: TaxBreakdown): void {
  const reduction = 1 - profile.reductionPct / 100;
  const healthReduction = 1 - s.healthReductionPct / 100;
  const cbsDebit = m.revenue * p.cbsRate * reduction;
  const ibsDebit = m.revenue * p.ibsRate * reduction;
  const rate = p.cbsRate + p.ibsRate;
  const credits = m.pjPurchases * rate + m.therapistTransfers * rate * healthReduction;

  if (p.testYear) return; // 2026: destacado e compensado, custo zero.

  const debit = cbsDebit + ibsDebit;
  const used = Math.min(credits, debit);
  const net = debit - used;
  // Divide o valor líquido entre CBS e IBS na proporção dos débitos.
  b.cbs = debit > 0 ? net * (cbsDebit / debit) : 0;
  b.ibs = debit > 0 ? net * (ibsDebit / debit) : 0;
  b.credits = used;
  b.creditCarry = credits - used;
}

/** Imposto no ano dos parâmetros. */
export function transitionTaxes(
  profile: ClientProfile,
  m: MonthInput,
  p: YearParams,
  annualRevenue: number,
  s: EngineSettings = DEFAULT_SETTINGS,
): TaxBreakdown {
  const legacy = legacyTaxes(profile, m, s);
  const b = emptyBreakdown();
  switch (profile.regime) {
    case 'MEI':
    case 'SIMPLES':
      // O Simples continua no DAS (CBS e IBS passam a compor a guia).
      b.das = legacy.das;
      break;
    case 'PF':
      b.iss = legacy.iss * p.issFactor;
      if (annualRevenue > s.nanoLimit) regularIva(profile, m, p, s, b);
      break;
    case 'PRESUMIDO':
    case 'REAL':
      b.pisCofins = p.pisCofinsActive ? legacy.pisCofins : 0;
      b.iss = legacy.iss * p.issFactor;
      regularIva(profile, m, p, s, b);
      break;
  }
  return b;
}

export function impactLevel(differencePctOfRevenue: number, s: EngineSettings = DEFAULT_SETTINGS): ImpactLevel {
  // Favorável só quando o imposto cai; sem mudança (ex.: Simples no DAS) é impacto baixo.
  if (differencePctOfRevenue < -0.0001) return 'FAVORAVEL';
  if (differencePctOfRevenue <= s.impactLowMax) return 'BAIXO';
  if (differencePctOfRevenue <= s.impactAttentionMax) return 'ATENCAO';
  return 'ALTO';
}

/**
 * Reajuste de preço que mantém o resultado do sistema antigo. A parte do imposto
 * que cresce com o preço (débitos, ISS, PIS/Cofins) sobe junto; os créditos não.
 * R(1+p) − [V(1+p) − C] = R − T_antigo  ⇒  1 + p = (R − T_antigo − C) / (R − V)
 */
function priceAdjustment(revenue: number, taxLegacy: number, taxNew: number, creditsUsed: number): number | null {
  if (revenue <= 0) return null;
  const variable = taxNew + creditsUsed;
  if (revenue - variable <= 0) return null;
  return ((revenue - taxLegacy - creditsUsed) / (revenue - variable) - 1) * 100;
}

export interface MonthOptions {
  /** Faturamento anual (12 meses) para o teste do nanoempreendedor. */
  annualRevenue?: number;
  settings?: EngineSettings;
}

export function computeMonth(
  profile: ClientProfile,
  m: MonthInput,
  p: YearParams,
  opts: MonthOptions = {},
): MonthResult {
  const s = opts.settings ?? DEFAULT_SETTINGS;
  const annualRevenue = opts.annualRevenue ?? m.revenue * 12;
  const flags: Flag[] = [];

  if (isSpecialSector(profile.sector)) {
    return {
      status: 'A_CONFIRMAR', year: p.year, taxPaid: 0, taxLegacy: 0, difference: 0,
      priceAdjustmentPct: null, leftover: round2(m.revenue - expenses(m)), effectiveRatePct: 0,
      impact: null, breakdown: emptyBreakdown(), legacyBreakdown: emptyBreakdown(),
      flags: ['SETOR_REGIME_PROPRIO'],
    };
  }

  if (profile.regime === 'PF') {
    flags.push(annualRevenue > s.nanoLimit ? 'PF_ACIMA_LIMITE_NANO' : 'PF_NANOEMPREENDEDOR');
  }
  if ((profile.regime === 'SIMPLES' || profile.regime === 'MEI') && profile.b2bSharePct > 50) {
    flags.push('SIMPLES_B2B_ALTO');
  }
  if (p.testYear) flags.push('ANO_TESTE');

  const legacy = legacyTaxes(profile, m, s);
  const current = transitionTaxes(profile, m, p, annualRevenue, s);
  const taxLegacy = total(legacy);
  const taxPaid = total(current);
  const difference = taxPaid - taxLegacy;
  const diffPct = m.revenue > 0 ? (difference / m.revenue) * 100 : 0;
  const adjustment = priceAdjustment(m.revenue, taxLegacy, taxPaid, current.credits);

  const roundAll = (b: TaxBreakdown): TaxBreakdown =>
    Object.fromEntries(Object.entries(b).map(([k, v]) => [k, round2(v)])) as unknown as TaxBreakdown;

  return {
    status: 'CALCULADO',
    year: p.year,
    taxPaid: round2(taxPaid),
    taxLegacy: round2(taxLegacy),
    difference: round2(difference),
    priceAdjustmentPct: adjustment === null ? null : Math.round(adjustment * 100) / 100,
    leftover: round2(m.revenue - taxPaid - expenses(m)),
    effectiveRatePct: m.revenue > 0 ? Math.round((taxPaid / m.revenue) * 10000) / 100 : 0,
    impact: impactLevel(diffPct, s),
    breakdown: roundAll(current),
    legacyBreakdown: roundAll(legacy),
    flags,
  };
}

export function sumInputs(months: MonthInput[]): MonthInput {
  return months.reduce<MonthInput>(
    (acc, m) => ({
      revenue: acc.revenue + m.revenue,
      pjPurchases: acc.pjPurchases + m.pjPurchases,
      therapistTransfers: acc.therapistTransfers + m.therapistTransfers,
      payroll: acc.payroll + m.payroll,
      otherExpenses: acc.otherExpenses + m.otherExpenses,
      simplesDas: acc.simplesDas + m.simplesDas,
    }),
    { revenue: 0, pjPurchases: 0, therapistTransfers: 0, payroll: 0, otherExpenses: 0, simplesDas: 0 },
  );
}

export interface ProjectionYear {
  year: number;
  revenue: number;
  taxLegacy: number;
  taxPaid: number;
  difference: number;
  effectiveRatePct: number;
  priceAdjustmentPct: number | null;
  impact: ImpactLevel | null;
}

/**
 * Projeta o ano-base (soma de 12 meses) para cada ano do cronograma, mantendo o
 * faturamento e as despesas constantes: mostra só o efeito das regras.
 */
export function projectYears(
  profile: ClientProfile,
  baseYear: MonthInput,
  paramsByYear: YearParams[],
  settings: EngineSettings = DEFAULT_SETTINGS,
): ProjectionYear[] {
  return paramsByYear.map((p) => {
    const r = computeMonth(profile, baseYear, p, { annualRevenue: baseYear.revenue, settings });
    return {
      year: p.year,
      revenue: round2(baseYear.revenue),
      taxLegacy: r.taxLegacy,
      taxPaid: r.taxPaid,
      difference: r.difference,
      effectiveRatePct: r.effectiveRatePct,
      priceAdjustmentPct: r.priceAdjustmentPct,
      impact: r.impact,
    };
  });
}

export { FULL_REFORM_YEAR };
