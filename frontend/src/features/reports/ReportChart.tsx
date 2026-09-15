import { BarChart3 } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { useTheme } from "@/context/ThemeContext";
import { formatMoney } from "@/utils/currency";
import type { TimelinePoint } from "@/types/report";

function money(value: unknown, currency: string) {
  return formatMoney(value as string | number, currency, { maximumFractionDigits: 0 });
}

export function ReportChart({ title, data, dataKey, currency }: { title: string; data: TimelinePoint[]; dataKey: "net_sales" | "collected"; currency: string }) {
  const { theme } = useTheme();
  const reduceMotion = useReducedMotion();
  const isDark = theme === "dark";
  const gridStroke = isDark ? "#1f2937" : "#E5E7EB";
  const axisColor = isDark ? "#9ca3af" : "#6b7280";

  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyState icon={BarChart3} title="No data available for this period" description="Try a wider date range." />
        ) : (
          // Fires once per mount, not on every data refetch (the surrounding
          // page doesn't remount this component when its query re-fetches).
          <motion.div
            className="h-72 w-full"
            aria-label={title}
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="period" tickFormatter={(value) => new Date(value).toLocaleDateString()} fontSize={12} stroke={axisColor} tick={{ fill: axisColor }} />
                <YAxis tickFormatter={(value) => money(value, currency)} fontSize={12} width={72} stroke={axisColor} tick={{ fill: axisColor }} />
                <Tooltip
                  labelFormatter={(value) => new Date(String(value)).toLocaleDateString()}
                  formatter={(value) => money(value, currency)}
                  contentStyle={{
                    backgroundColor: isDark ? "#0f172a" : "#ffffff",
                    borderColor: isDark ? "rgba(99,102,241,0.25)" : "#e5e7eb",
                    borderRadius: 10,
                    color: isDark ? "#f3f4f6" : "#111827",
                  }}
                  labelStyle={{ color: isDark ? "#e5e7eb" : "#374151" }}
                  itemStyle={{ color: isDark ? "#93c5fd" : "#2563eb" }}
                />
                <Line type="monotone" dataKey={dataKey} name={dataKey === "net_sales" ? "Net sales" : "Collected"} stroke="#2563EB" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </motion.div>
        )}
      </CardContent>
    </Card>
  );
}
