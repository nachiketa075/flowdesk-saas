import { BarChart3 } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatMoney } from "@/utils/currency";
import type { TimelinePoint } from "@/types/report";

function money(value: unknown, currency: string) {
  return formatMoney(value as string | number, currency, { maximumFractionDigits: 0 });
}

export function ReportChart({ title, data, dataKey, currency }: { title: string; data: TimelinePoint[]; dataKey: "net_sales" | "collected"; currency: string }) {
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyState icon={BarChart3} title="No data available for this period" description="Try a wider date range." />
        ) : (
          <div className="h-72 w-full" aria-label={title}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="period" tickFormatter={(value) => new Date(value).toLocaleDateString()} fontSize={12} />
                <YAxis tickFormatter={(value) => money(value, currency)} fontSize={12} width={72} />
                <Tooltip labelFormatter={(value) => new Date(String(value)).toLocaleDateString()} formatter={(value) => money(value, currency)} />
                <Line type="monotone" dataKey={dataKey} name={dataKey === "net_sales" ? "Net sales" : "Collected"} stroke="#2563EB" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
