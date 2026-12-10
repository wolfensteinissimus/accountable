import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DashboardData } from '../../api/types'
import { formatMoney, formatMoneyCompact, formatPercent, plural } from '../../lib/format'
import { monthLabel } from './months'

// Token references (tokens.css), so the chart follows the light/dark mode.
const CERULEAN = 'var(--info)'
const DOT_RING = 'var(--chart-dot-ring)'

interface TipProps {
  active?: boolean
  payload?: { payload: DashboardData['monthly'][number] }[]
}
function RevenueTip({ active, payload }: TipProps) {
  if (!active || !payload?.length) return null
  const m = payload[0].payload
  return (
    <div className="chart-tip">
      <strong>{monthLabel(m.month, true)}</strong>
      <span className="num">{formatMoney(m.revenue_won)}</span>
      <span className="muted">{plural(m.won_count, 'deal')} won</span>
    </div>
  )
}

function change(now: number, before: number): { text: string; up: boolean | null } {
  if (!before) return { text: now ? 'Nothing won last month' : 'Nothing won last month either', up: null }
  const pct = Math.round(((now - before) / before) * 100)
  return { text: `${pct >= 0 ? '+' : ''}${pct}% on last month`, up: pct > 0 ? true : pct < 0 ? false : null }
}

/** Four KPIs (R60) over the revenue-won line for 12 months (R61). */
export function Figures({ data }: { data: DashboardData }) {
  const k = data.kpis
  const c = change(k.won_this_month, k.won_last_month)
  const total = data.monthly.reduce((t, m) => t + m.revenue_won, 0)
  return (
    <section className="panel" aria-label="Figures and revenue">
      <div className="kpis">
        <div className="kpi">
          <div className="kpi-label">Open pipeline</div>
          <div className="kpi-value" data-testid="kpi-open-pipeline">
            {formatMoney(k.open_value)}
          </div>
          <div className="kpi-sub">{plural(k.open_count, 'open deal')}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Expected revenue</div>
          <div className="kpi-value" data-testid="kpi-expected">
            {formatMoney(k.expected_revenue)}
          </div>
          <div className="kpi-sub">Value × probability of open deals</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Won this month</div>
          <div className="kpi-value" data-testid="kpi-won-month">
            {formatMoney(k.won_this_month)}
          </div>
          <div className={`kpi-sub${c.up === true ? ' up' : c.up === false ? ' down' : ''}`}>{c.text}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Win rate</div>
          <div className="kpi-value" data-testid="kpi-win-rate">
            {k.win_rate === null ? '—' : formatPercent(k.win_rate)}
          </div>
          <div className="kpi-sub">
            {k.won_12m_count} won, {k.lost_12m_count} lost in 12 months
          </div>
        </div>
      </div>
      <div className="panel-head" style={{ marginTop: 28 }}>
        <h3 id="revenue-title">Revenue won by month (USD)</h3>
        <span className="muted small">
          Last 12 months{' '}
          <span className="num" style={{ color: 'var(--ink)', fontSize: 14 }}>
            {formatMoney(total)}
          </span>
        </span>
      </div>
      <div className="chart" style={{ height: 240 }} role="img" aria-labelledby="revenue-title">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data.monthly} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={CERULEAN} stopOpacity={0.18} />
                <stop offset="100%" stopColor={CERULEAN} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="month"
              tickFormatter={(m: string) => monthLabel(m)}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fontFamily: 'var(--font-mono)', fill: 'var(--ink-muted)' }}
            />
            <YAxis
              tickFormatter={(v: number) => formatMoneyCompact(v)}
              tickLine={false}
              axisLine={false}
              width={56}
              tick={{ fontSize: 11, fontFamily: 'var(--font-mono)', fill: 'var(--ink-muted)' }}
            />
            <Tooltip content={<RevenueTip />} cursor={{ stroke: 'var(--chart-cursor)', strokeWidth: 1 }} />
            <Area
              type="monotone"
              dataKey="revenue_won"
              stroke={CERULEAN}
              strokeWidth={2}
              fill="url(#revenueFill)"
              dot={{ r: 4, fill: CERULEAN, stroke: DOT_RING, strokeWidth: 2 }}
              activeDot={{ r: 6, stroke: DOT_RING, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Revenue won by month</caption>
        <tbody>
          {data.monthly.map((m) => (
            <tr key={m.month}>
              <th>{monthLabel(m.month, true)}</th>
              <td>{formatMoney(m.revenue_won)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
