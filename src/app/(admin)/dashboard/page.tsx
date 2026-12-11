import { Suspense } from "react";
import { BalanceCard } from "@/components/dashboard/balance-card";
import { BranchRanking } from "@/components/dashboard/branch-ranking";
import { CashflowChart } from "@/components/dashboard/cashflow-chart";
import { OverviewCard } from "@/components/dashboard/overview-card";
import { RecentContracts } from "@/components/dashboard/recent-contracts";
import { ScoreCard } from "@/components/dashboard/score-card";
import { StatusDonut } from "@/components/dashboard/status-donut";
import { getDashboard } from "@/lib/dashboard";
import "./dashboard.css";

export const metadata = { title: "แดชบอร์ด | Kuntran Admin" };

async function Content() {
  const d = await getDashboard();
  return (
    <div className="dashboard-grid grid grid-cols-1 gap-4 xl:grid-cols-12">
      <BalanceCard className="xl:col-span-4" total={d.totalCollected} month={d.monthCollected} monthLabel={d.monthLabel} />
      <OverviewCard className="xl:col-span-5" d={d} />
      <ScoreCard className="xl:col-span-3" score={d.score} />
      <CashflowChart className="xl:col-span-7" cashflow={d.cashflow} />
      <BranchRanking className="xl:col-span-5" branches={d.branches} />
      <RecentContracts className="xl:col-span-7" recent={d.recent} />
      <StatusDonut className="xl:col-span-5" breakdown={d.statusBreakdown} total={d.totalContracts} />
    </div>
  );
}

function Skeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {["xl:col-span-4", "xl:col-span-5", "xl:col-span-3", "xl:col-span-7", "xl:col-span-5"].map((c, i) => (
        <div key={i} className={`h-44 animate-pulse rounded-2xl bg-white ${c}`} />
      ))}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <Content />
    </Suspense>
  );
}
