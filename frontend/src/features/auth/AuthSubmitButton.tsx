import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { ReactNode } from "react";

export function AuthSubmitButton({ isLoading, children }: { isLoading: boolean; children: ReactNode }) {
  return (
    <Button type="submit" isLoading={isLoading} className="public-primary h-12 w-full rounded-xl bg-blue-600 text-base shadow-lg shadow-blue-600/20 hover:bg-blue-700">
      {children}<ArrowRight aria-hidden="true" className="h-4 w-4" />
    </Button>
  );
}
