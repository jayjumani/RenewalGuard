"use client";

import { useState } from "react";
import { Area, AreaChart, CartesianGrid, Pie, PieChart, Tooltip, XAxis, YAxis } from "recharts";
import { money } from "@/lib/format";
import type { Workspace } from "@/server/subscriptions";
import { Empty, PanelHeader, Select } from "./common";

export const colors = ["#5852ee", "#4396f9", "#21b8a6", "#f7b553", "#a17af5", "#fb819c"];
type Overview = Workspace["overview"];

function SpendingChart({ overview }: { overview: Overview }) {
  const [range, setRange] = useState(12);
  const data = overview.history.slice(-range);
  const high = Math.max(4, ...data.map((item) => item.amount));
  const step = Math.pow(10, Math.floor(Math.log10(high / 4)));
  const tick = Math.ceil(high / 4 / step) * step;
  const ticks = [0, tick, tick * 2, tick * 3, tick * 4];
  const format = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  });
  return (
    <section className="panel chart-panel">
      <PanelHeader title="Monthly spending">
        <Select
          aria-label="Spending period"
          className="period"
          value={range}
          onChange={(e) => setRange(+e.target.value)}
        >
          {[12, 6, 3].map((n) => (
            <option value={n} key={n}>
              Last {n} months
            </option>
          ))}
        </Select>
      </PanelHeader>
      <div className="line-chart" aria-label="Monthly recurring spend in USD">
        <AreaChart
          responsive
          width="100%"
          height="100%"
          data={data}
          margin={{ left: 0, top: 9, right: 16, bottom: 0 }}
        >
          <defs>
            <linearGradient id="monthly-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#635bff" stopOpacity={0.23} />
              <stop offset="100%" stopColor="#716aff" stopOpacity={0.015} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#e5e8ef" />
          <XAxis
            dataKey="month"
            axisLine={false}
            tickLine={false}
            tickMargin={12}
            minTickGap={8}
            tick={{ fontSize: 12, fill: "#737e92" }}
            height={32}
          />
          <YAxis
            tickFormatter={(v) => format.format(v).replace("K", "k")}
            domain={[0, tick * 4]}
            ticks={ticks}
            axisLine={false}
            tickLine={false}
            tickMargin={12}
            width={52}
            tick={{ fontSize: 12, fill: "#737e92" }}
          />
          <Tooltip
            cursor={{ stroke: "#aca9fa", strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload;
              return active && point ? (
                <div className="chart-hint">
                  {point.month} {point.year}
                  <strong>{money(point.amount, "USD", true)}</strong>
                </div>
              ) : null;
            }}
          />
          <Area
            dataKey="amount"
            name="Monthly spend"
            type="monotone"
            stroke="#5753ed"
            strokeWidth={3}
            fill="url(#monthly-fill)"
            isAnimationActive={false}
            activeDot={{ r: 5, strokeWidth: 2 }}
            dot={({ cx, cy, index }) =>
              index === data.length - 1 ? (
                <circle
                  key={index}
                  cx={cx}
                  cy={cy}
                  r={5}
                  fill="#5753ed"
                  stroke="white"
                  strokeWidth={2}
                />
              ) : (
                <g key={index} />
              )
            }
          />
        </AreaChart>
      </div>
    </section>
  );
}

function DepartmentChart({ overview }: { overview: Overview }) {
  const data = overview.breakdown
    .filter((d) => d.amount > 0)
    .map((item, i) => ({ ...item, fill: colors[i % colors.length] }));
  const [hovered, setHovered] = useState<number | null>(null);
  const selected = hovered === null ? undefined : data[hovered];
  return (
    <section className="panel chart-panel department-chart">
      <PanelHeader title="Spend by department" />
      {data.length ? (
        <div className="distribution">
          <div className="donut">
            <PieChart responsive width="100%" height="100%">
              <Pie
                data={data}
                dataKey="amount"
                nameKey="name"
                cx="50%"
                cy="50%"
                startAngle={90}
                endAngle={-270}
                innerRadius="73%"
                outerRadius="100%"
                paddingAngle={data.length > 1 ? 1.5 : 0}
                stroke="none"
                isAnimationActive={false}
                onMouseEnter={(_, i) => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
              />
            </PieChart>

            <div className="ring-label">
              <strong>{money(selected?.amount ?? overview.monthly)}</strong>
              <span>{selected?.name ?? "Monthly total"}</span>
            </div>
          </div>
          <ul>
            {data.map((d, i) => (
              <li key={d.id} onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}>
                <i style={{ background: d.fill }} />
                <span>{d.name}</span>
                <strong>{Math.round((d.amount / overview.monthly) * 100)}%</strong>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <Empty>No active spending</Empty>
      )}
    </section>
  );
}

export function Charts({ overview }: { overview: Overview }) {
  return (
    <div className="chart-grid">
      <SpendingChart overview={overview} />
      <DepartmentChart overview={overview} />
    </div>
  );
}
