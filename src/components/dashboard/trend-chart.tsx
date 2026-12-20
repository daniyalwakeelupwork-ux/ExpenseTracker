"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatMonthKeyLong, formatMonthKeyShort } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { ChartColumnBig } from "lucide-react";
import { ViewToggle } from "./view-toggle";

type Point = { month: string; totalMinor: number };

export function TrendChart({
  data,
  currency,
  currentMonth,
  title = "Monthly spending",
  description,
  className = "lg:col-span-2",
}: {
  data: Point[];
  currency: string;
  /** The month that is still in progress ("to date"), or "" if none. */
  currentMonth: string;
  title?: string;
  description?: string;
  className?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const hasData = data.some((d) => d.totalMinor > 0);
  const rows = data.map((d) => ({ ...d, value: d.totalMinor / 100 }));
  const last = rows[rows.length - 1];

  return (
    <Card className={`flex flex-col ${className}`}>
      <CardHeader
        title={title}
        description={description ?? `The last ${data.length} months, ${formatMonthKeyShort(currentMonth)} to date`}
        action={
          hasData ? (
            <ViewToggle
              label="Display as"
              value={view}
              onChange={setView}
              options={[
                { value: "chart", label: "Chart" },
                { value: "table", label: "Table" },
              ]}
            />
          ) : undefined
        }
      />
      {!hasData ? (
        <EmptyState
          compact
          icon={<ChartColumnBig />}
          title="No spending to plot"
          description="Monthly totals appear here once there are expenses to show."
          className="pb-10"
        />
      ) : view === "chart" ? (
        <div className="min-h-[240px] flex-1 px-2 pb-4 pt-5 sm:min-h-[260px] sm:px-4" role="img" aria-label={describe(rows, currency)}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 24, right: 12, left: 4, bottom: 0 }} barCategoryGap="28%">
              <CartesianGrid vertical={false} stroke="var(--color-chart-grid)" strokeWidth={1} />
              <XAxis
                dataKey="month"
                tickFormatter={formatMonthKeyShort}
                tickLine={false}
                axisLine={{ stroke: "var(--color-line)" }}
                tick={{ fill: "var(--color-muted)", fontSize: 12 }}
                dy={6}
              />
              <YAxis
                width={64}
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--color-muted)", fontSize: 12 }}
                tickFormatter={(v: number) => formatMoney(v * 100, currency, { compact: true })}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: "var(--color-chart-series-soft)", opacity: 0.45 }}
                content={({ active, payload }) => {
                  const p = payload?.[0]?.payload as (Point & { value: number }) | undefined;
                  if (!active || !p) return null;
                  return (
                    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-[13px] shadow-[var(--shadow-raised)]">
                      <p className="text-muted">
                        {formatMonthKeyLong(p.month)}
                        {p.month === currentMonth ? " (to date)" : ""}
                      </p>
                      <p className="tabular mt-0.5 font-semibold text-ink">{formatMoney(p.totalMinor, currency)}</p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="value" fill="var(--color-chart-series)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
                <LabelList
                  dataKey="value"
                  position="top"
                  offset={8}
                  content={(props) => {
                    // Label only the current month, the series' newest point.
                    const { x, y, width, index } = props as { x: number; y: number; width: number; index: number };
                    if (index !== rows.length - 1 || !last || last.totalMinor === 0) return null;
                    return (
                      <text x={x + width / 2} y={y - 8} textAnchor="middle" fill="var(--color-ink)" fontSize={12} fontWeight={600}>
                        {formatMoney(last.totalMinor, currency, { compact: true })}
                      </text>
                    );
                  }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="px-5 pb-5 pt-4 sm:px-6">
          <table className="w-full text-sm">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.08em] text-muted">
                <th scope="col" className="py-2 font-semibold">Month</th>
                <th scope="col" className="py-2 text-right font-semibold">Spent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/80">
              {data.map((d) => (
                <tr key={d.month}>
                  <td className="py-2 text-ink-2">
                    {formatMonthKeyLong(d.month)}
                    {d.month === currentMonth && <span className="ml-1.5 text-muted">(to date)</span>}
                  </td>
                  <td className="tabular py-2 text-right font-medium text-ink">{formatMoney(d.totalMinor, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function describe(rows: (Point & { value: number })[], currency: string) {
  return `Column chart of monthly spending: ${rows
    .map((r) => `${formatMonthKeyLong(r.month)} ${formatMoney(r.totalMinor, currency)}`)
    .join(", ")}.`;
}
