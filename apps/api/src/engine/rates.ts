import type { EngineSettings, YearParams } from './types';

/**
 * Alíquotas de referência ESTIMADAS (CBS 8,8% + IBS 17,7% = 26,5%).
 * As oficiais ainda serão fixadas por resolução do Senado: por isso tudo aqui é
 * só o valor inicial dos parâmetros, que o admin do escritório edita com vigência.
 */
export const REFERENCE_CBS = 0.088;
export const REFERENCE_IBS = 0.177;

/** Cronograma da transição (LC 214/2025, EC 132/2023). */
export const DEFAULT_SCHEDULE: YearParams[] = [
  // 2026: ano de teste, CBS 0,9% e IBS 0,1% destacados e compensados com PIS/Cofins.
  { year: 2026, cbsRate: 0.009, ibsRate: 0.001, issFactor: 1, pisCofinsActive: true, testYear: true },
  // 2027-2028: PIS/Cofins extintos, CBS cheia (menos 0,1 p.p.), IBS 0,1%, ISS integral.
  { year: 2027, cbsRate: REFERENCE_CBS - 0.001, ibsRate: 0.001, issFactor: 1, pisCofinsActive: false, testYear: false },
  { year: 2028, cbsRate: REFERENCE_CBS - 0.001, ibsRate: 0.001, issFactor: 1, pisCofinsActive: false, testYear: false },
  // 2029-2032: ISS cai 10% ao ano e o IBS sobe na mesma proporção.
  { year: 2029, cbsRate: REFERENCE_CBS, ibsRate: REFERENCE_IBS * 0.1, issFactor: 0.9, pisCofinsActive: false, testYear: false },
  { year: 2030, cbsRate: REFERENCE_CBS, ibsRate: REFERENCE_IBS * 0.2, issFactor: 0.8, pisCofinsActive: false, testYear: false },
  { year: 2031, cbsRate: REFERENCE_CBS, ibsRate: REFERENCE_IBS * 0.3, issFactor: 0.7, pisCofinsActive: false, testYear: false },
  { year: 2032, cbsRate: REFERENCE_CBS, ibsRate: REFERENCE_IBS * 0.4, issFactor: 0.6, pisCofinsActive: false, testYear: false },
  // 2033: ISS extinto, IBS integral.
  { year: 2033, cbsRate: REFERENCE_CBS, ibsRate: REFERENCE_IBS, issFactor: 0, pisCofinsActive: false, testYear: false },
];

export const FIRST_YEAR = 2026;
export const FULL_REFORM_YEAR = 2033;

export const DEFAULT_SETTINGS: EngineSettings = {
  nanoLimit: 40_500,
  healthReductionPct: 60,
  pisCofinsPresumido: 0.0365,
  pisCofinsReal: 0.0925,
  impactLowMax: 1,
  impactAttentionMax: 3,
};

/** Antes de 2026 vale o sistema atual; depois de 2033, o regime pleno. */
export function defaultParamsFor(year: number): YearParams {
  const clamped = Math.min(Math.max(year, FIRST_YEAR), FULL_REFORM_YEAR);
  const base = DEFAULT_SCHEDULE.find((p) => p.year === clamped)!;
  if (year < FIRST_YEAR) {
    return { ...base, year, cbsRate: 0, ibsRate: 0, testYear: true };
  }
  return { ...base, year };
}

export interface ParameterVersion extends YearParams {
  validFrom: Date;
}

/**
 * Escolhe a versão vigente dos parâmetros de um ano: a de maior `validFrom` que
 * já começou na data de referência. Sem nenhuma, usa o cronograma padrão.
 */
export function resolveParams(versions: ParameterVersion[], year: number, at: Date = new Date()): YearParams {
  const vigente = versions
    .filter((v) => v.year === year && v.validFrom.getTime() <= at.getTime())
    .sort((a, b) => b.validFrom.getTime() - a.validFrom.getTime())[0];
  if (!vigente) return defaultParamsFor(year);
  const { validFrom: _ignored, ...params } = vigente;
  return params;
}
