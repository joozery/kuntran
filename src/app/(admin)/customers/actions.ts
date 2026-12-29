"use server";

import { requireUser } from "@/lib/auth";
import { findCustomerOptions, type CustomerOption } from "@/lib/customers";

/** ค้นหาลูกค้า/ผู้ค้ำให้ฟอร์มสัญญา */
export async function searchCustomers(q: string): Promise<CustomerOption[]> {
  await requireUser();
  return findCustomerOptions(String(q).slice(0, 80));
}
