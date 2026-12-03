import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import FaqManager, { type Faq } from "./faq-manager";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function FaqsPage({ params }: Props) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError && authError.name !== "AuthSessionMissingError") {
    throw new Error(`Could not verify your session: ${authError.message}`);
  }
  if (!user) redirect("/login");

  const { data: business, error } = await supabase
    .from("businesses")
    .select("id, name")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Could not load business: ${error.message}`);
  if (!business) notFound();

  const { data: faqs, error: faqsError } = await supabase
    .from("faqs")
    .select("id, business_id, question, answer, sort_order, is_active")
    .eq("business_id", id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (faqsError) throw new Error(`Could not load FAQs: ${faqsError.message}`);

  return <FaqManager businessId={business.id} businessName={business.name} initialFaqs={(faqs ?? []) as Faq[]} />;
}
