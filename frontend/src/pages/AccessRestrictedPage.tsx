import { ShieldAlert } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";

export function AccessRestrictedPage() {
  const { logout } = useAuth();
  const { success } = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    success("Signed out", "You have been logged out.");
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <EmptyState
        icon={ShieldAlert}
        title="No accessible pages"
        description="Your role doesn't have access to any section of FlowDesk yet. Contact a business owner or admin to request access."
        action={<Button variant="outline" onClick={handleLogout}>Log out</Button>}
      />
    </div>
  );
}
