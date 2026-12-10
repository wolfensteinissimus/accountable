import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DashboardData } from '../../api/types'
import { plural } from '../../lib/format'
import { monthLabel } from './months'

// Token references (tokens.css), so the chart follows the light/dark mode.
const WON = 'var(--stage-won)'
const LOST = 'var(--stage-lost)'

interface Row {
  month: string
  won: number
  lost: number
}
function Tip({ active, payload }: { active?: boolean; payload?: { payload: Row }[] }) {
  if (!active || !payload?.length) return null
  const r = payload[0].payload
  return (
    <div className="chart-tip">
      <strong>{monthLabel(r.month, true)}</strong>
      <span>{plural(r.won, 'deal')} won</span>
      <span>{plural(-r.lost, 'deal')} lost</span>
    </div>
  )
}

/** R62: deals won (above the line) and lost (below) per month, same 12 months. */
export function WonLost({ monthly }: { monthly: DashboardData['monthly'] }) {
  const rows: Row[] = monthly.map((m) => ({ month: m.month, won: m.won_count, lost: -m.lost_count }))
  const top = Math.max(1, ...monthly.map((m) => Math.max(m.won_count, m.lost_count)))
  return (
    <section className="panel" aria-labelledby="wonlost-title">
      <div className="panel-head">
        <h2 id="wonlost-title">Deals won and lost</h2>
        <div className="legend small">
          <span>
            <span className="dot" style={{ background: WON }} aria-hidden /> Won, above the line
          </span>
          <span>
            <span className="dot" style={{ background: LOST }} aria-hidden /> Lost, below
          </span>
        </div>
      </div>
      <div className="chart" style={{ height: 200 }} role="img" aria-labelledby="wonlost-title">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            stackOffset="sign"
            margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
            barCategoryGap="22%"
          >
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="month"
              tickFormatter={(m: string) => monthLabel(m).slice(0, 1)}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fontFamily: 'var(--font-mono)', fill: 'var(--ink-muted)' }}
              interval={0}
            />
            <YAxis
              domain={[-top, top]}
              allowDecimals={false}
              tickFormatter={(v: number) => String(Math.abs(v))}
              tickLine={false}
              axisLine={false}
              width={28}
              tick={{ fontSize: 11, fontFamily: 'var(--font-mono)', fill: 'var(--ink-muted)' }}
            />
            <Tooltip content={<Tip />} cursor={{ fill: 'var(--chart-cursor-fill)' }} />
            <ReferenceLine y={0} stroke="var(--chart-baseline)" strokeWidth={2} />
            <Bar dataKey="won" stackId="a" fill={WON} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="lost" stackId="a" fill={LOST} radius={[0, 0, 4, 4]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Deals won and lost by month</caption>
        <thead>
          <tr>
            <th>Month</th>
            <th>Won</th>
            <th>Lost</th>
          </tr>
        </thead>
        <tbody>
          {monthly.map((m) => (
            <tr key={m.month}>
              <th>{monthLabel(m.month, true)}</th>
              <td>{m.won_count}</td>
              <td>{m.lost_count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
