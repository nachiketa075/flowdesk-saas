import { LayoutDashboard } from "lucide-react";

import { PlaceholderPage } from "@/components/ui/PlaceholderPage";
import { useAuth } from "@/context/AuthContext";

export function DashboardPage() {
  const { user } = useAuth();

  return (
    <div>
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
        Welcome back, {user?.full_name.split(" ")[0]}
      </h1>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        Here&apos;s what&apos;s happening at {user?.business_name}.
      </p>

      <div className="mt-6">
        <PlaceholderPage
          icon={LayoutDashboard}
          title="Analytics dashboard coming up"
          description="Revenue, orders, and inventory metrics will appear here once the analytics module is built."
        />
      </div>
    </div>
  );
}
