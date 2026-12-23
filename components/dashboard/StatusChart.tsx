"use client";

import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface StatusBar {
  status: string;
  label: string;
  count: number;
  hex: string;
}

export function StatusChart({ statusDistribution }: { statusDistribution: StatusBar[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={statusDistribution}
        layout="vertical"
        margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
      >
        <XAxis type="number" allowDecimals={false} hide />
        <YAxis
          type="category"
          dataKey="label"
          width={84}
          tick={{ fontSize: 12, fill: "currentColor" }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          formatter={(val) => [`${val} tasks`, "Count"]}
          contentStyle={{
            borderRadius: "8px",
            border: "1px solid var(--cadence-outline-variant)",
            backgroundColor:
              "var(--cadence-surface-container-lowest)",
            color: "var(--cadence-on-surface)",
            fontSize: "12px",
          }}
        />
        <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={16}>
          {statusDistribution.map((entry) => (
            <Cell key={entry.status} fill={entry.hex} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
