import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { brl, brlCompact, monthShort, pct } from '../lib/format';
import type { MonthRow, ProjectionYear } from '../lib/types';

const GRID = '#e2e8f0';
const AXIS = { fontSize: 11, fill: '#64748b' };
const tooltipMoney = (v: number) => brl(v);

/** Faturamento, impostos e o que sobrou nos últimos 12 meses. */
export function MonthlyChart({ months }: { months: MonthRow[] }) {
  const data = months.map((m) => ({ mes: monthShort(m.month), Faturamento: m.revenue, Impostos: m.taxPaid, Sobrou: m.leftover }));
  return (
    <div className="h-72" aria-label="Gráfico mensal de faturamento, impostos e o que sobrou">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="mes" tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis tick={AXIS} tickFormatter={brlCompact} width={80} tickLine={false} axisLine={false} />
          <Tooltip formatter={tooltipMoney} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Faturamento" fill="rgb(var(--brand) / 0.25)" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Impostos" fill="#f97316" radius={[4, 4, 0, 0]} />
          <Line dataKey="Sobrou" stroke="rgb(var(--brand))" strokeWidth={2.5} dot={{ r: 2 }} type="monotone" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Imposto por ano, sistema antigo × novo, de 2026 a 2033. */
export function ProjectionChart({ projection }: { projection: ProjectionYear[] }) {
  const data = projection.map((p) => ({ ano: String(p.year), 'Sistema atual': p.taxLegacy, 'Com a reforma': p.taxPaid, carga: p.effectiveRatePct }));
  return (
    <div className="h-72" aria-label="Projeção do imposto anual até 2033">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="ano" tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis tick={AXIS} tickFormatter={brlCompact} width={80} tickLine={false} axisLine={false} />
          <Tooltip
            formatter={(v: number, name) => [brl(v), name]}
            labelFormatter={(ano, payload) => `${ano} · carga ${pct(payload?.[0]?.payload?.carga)}`}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Sistema atual" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Com a reforma" fill="rgb(var(--brand))" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
