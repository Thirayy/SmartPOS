import type { ReactNode } from "react";
import { DashboardNavbar } from "@/components/dashboard/navbar";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <DashboardNavbar />
      <div className="flex min-h-screen flex-col md:pl-64">
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 pb-28 sm:px-6 sm:py-6 sm:pb-28 md:pb-8 md:pt-8">
          {children}
        </main>
      </div>
    </div>
  );
}
