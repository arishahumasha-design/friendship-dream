import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvestmentDetailView } from "@/components/InvestmentDetailView";
import { isAdminRole, requireActiveMember } from "@/lib/auth";
import { loadInvestmentDetail } from "@/lib/investmentDetail";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Investment" };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One investment in detail, for active members only. */
export default async function InvestmentDetailPage({ params }: PageProps<"/investments/[id]">) {
  const me = await requireActiveMember(); // before anything is read
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const detail = await loadInvestmentDetail(await createClient(), id.toLowerCase());
  if (!detail) notFound();

  return <InvestmentDetailView d={detail} isAdmin={isAdminRole(me.role)} />;
}
