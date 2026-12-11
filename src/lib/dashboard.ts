import { connection } from "next/server";
import { getDb } from "./mongodb";
import { requirePageUser } from "./auth";
import { computeDashboard } from "./dashboard-data";

export type { DashboardData } from "./dashboard-data";

export async function getDashboard() {
  await connection();
  await requirePageUser();
  return computeDashboard(await getDb());
}
