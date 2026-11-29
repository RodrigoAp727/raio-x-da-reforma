import type { ReactNode } from 'react';
import type { Alert, Impact } from '../lib/types';

export const IMPACT_INFO: Record<Impact, { label: string; className: string; dot: string; hint: string }> = {
  FAVORAVEL: { label: 'Favorável', className: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-impacto-favoravel', hint: 'paga menos com a reforma' },
  BAIXO: { label: 'Baixo', className: 'bg-blue-50 text-blue-700 ring-blue-200', dot: 'bg-impacto-baixo', hint: 'até 1 ponto percentual a mais' },
  ATENCAO: { label: 'Atenção', className: 'bg-amber-50 text-amber-700 ring-amber-200', dot: 'bg-impacto-atencao', hint: 'de 1 a 3 pontos a mais' },
  ALTO: { label: 'Alto', className: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-impacto-alto', hint: 'mais de 3 pontos a mais' },
  A_CONFIRMAR: { label: 'A confirmar', className: 'bg-slate-100 text-slate-600 ring-slate-200', dot: 'bg-slate-400', hint: 'setor com regime próprio' },
  SEM_DADOS: { label: 'Sem dados', className: 'bg-slate-50 text-slate-500 ring-slate-200', dot: 'bg-slate-300', hint: 'sem lançamentos' },
};

export function ImpactBadge({ impact }: { impact: Impact }) {
  const info = IMPACT_INFO[impact];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${info.className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${info.dot}`} />
      {info.label}
    </span>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'alto' | 'bom' }) {
  const color = tone === 'alto' ? 'text-red-600' : tone === 'bom' ? 'text-emerald-600' : 'text-slate-900';
  return (
    <div className="card">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-extrabold tracking-tight ${color}`}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

const ALERT_STYLE: Record<Alert['level'], string> = {
  info: 'border-sky-200 bg-sky-50',
  atencao: 'border-amber-200 bg-amber-50',
  alto: 'border-red-200 bg-red-50',
};
const ALERT_ICON: Record<Alert['level'], string> = { info: 'ℹ️', atencao: '⚠️', alto: '🚩' };

export function AlertList({ alerts }: { alerts: Alert[] }) {
  if (!alerts.length) return null;
  return (
    <div className="space-y-2">
      {alerts.map((a) => (
        <div key={a.code} className={`rounded-xl border p-3 ${ALERT_STYLE[a.level]}`}>
          <div className="text-sm font-semibold">
            <span aria-hidden="true">{ALERT_ICON[a.level]}</span> {a.title}
          </div>
          <p className="mt-0.5 text-sm text-slate-700">{a.message}</p>
        </div>
      ))}
    </div>
  );
}

export function Loading({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 p-10 text-sm text-slate-500" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" />
      {label}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card border-red-200 bg-red-50 text-sm text-red-700">
      {message}
      {onRetry && (
        <button className="ml-3 font-semibold underline" onClick={onRetry} type="button">
          Tentar de novo
        </button>
      )}
    </div>
  );
}

export function Disclaimer({ text }: { text?: string }) {
  return (
    <p className="mt-6 rounded-xl bg-slate-100 px-4 py-3 text-xs text-slate-500">
      {text ?? 'Estimativas com base nas regras e alíquotas previstas. Não substituem a análise do seu contador.'}
    </p>
  );
}

export function Section({ title, subtitle, children, action }: { title: string; subtitle?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="mt-6">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">{title}</h2>
          {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function WhatsAppButton({ phone, name }: { phone: string | null; name?: string }) {
  if (!phone) return null;
  const text = encodeURIComponent(`Olá! Sou ${name ?? 'cliente'} e tenho uma dúvida sobre meus impostos.`);
  return (
    <a
      href={`https://wa.me/55${phone}?text=${text}`}
      target="_blank"
      rel="noopener noreferrer"
      className="btn w-full bg-[#25d366] text-white hover:opacity-90 sm:w-auto"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .6l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.2.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 .9c.3.2.5.2.5.4.1.1.1.7-.1 1.3Z" />
      </svg>
      Falar com meu contador
    </a>
  );
}
