export { DEFAULT_SCHEDULE, round2 } from './engine';

/** Completa 9 dígitos com os 2 verificadores do CPF. */
export function dv11Cpf(base9: string): string {
  const dv = (s: string): number => {
    let sum = 0;
    for (let i = 0; i < s.length; i++) sum += Number(s[i]) * (s.length + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  const d1 = dv(base9);
  return `${base9}${d1}${dv(base9 + d1)}`;
}
