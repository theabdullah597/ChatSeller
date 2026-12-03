import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function BusinessProfilePage({ params }: Props) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError && authError.name !== "AuthSessionMissingError") {
    throw new Error(`Could not verify your session: ${authError.message}`);
  }
  if (!user) redirect("/login");

  const { data: business, error: businessError } = await supabase
    .from("businesses")
    .select("id, name, business_type, city")
    .eq("id", id)
    .maybeSingle();

  if (businessError) throw new Error(`Could not load business profile: ${businessError.message}`);
  if (!business) notFound();

  const { data: settings, error: settingsError } = await supabase
    .from("business_settings")
    .select("languages, delivery_charge, delivery_time, return_policy, refund_policy, payment_methods, payment_details, working_hours")
    .eq("business_id", id)
    .single();

  if (settingsError) throw new Error(`Could not load business settings: ${settingsError.message}`);

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-8">
      <Link className="font-bold text-[#167c63]" href="/dashboard">← Back to dashboard</Link>
      <section className="mt-8 rounded-3xl bg-white p-6 shadow-sm sm:p-9">
        <p className="text-sm font-bold text-[#167c63]">BUSINESS PROFILE</p>
        <h1 className="mt-2 text-3xl font-bold">{business.name}</h1>
        <p className="mt-2 capitalize text-[#64736d]">{business.business_type.replaceAll("_", " ")} · {business.city}</p>
        <dl className="mt-8 grid gap-5 sm:grid-cols-2">
          <div><dt className="text-sm text-[#64736d]">Languages</dt><dd className="mt-1 font-semibold">{settings.languages.join(", ")}</dd></div>
          <div><dt className="text-sm text-[#64736d]">Delivery charge</dt><dd className="mt-1 font-semibold">PKR {Number(settings.delivery_charge).toLocaleString()}</dd></div>
          <div><dt className="text-sm text-[#64736d]">Delivery time</dt><dd className="mt-1 font-semibold">{settings.delivery_time || "Not set"}</dd></div>
          <div><dt className="text-sm text-[#64736d]">Working hours</dt><dd className="mt-1 font-semibold">{String(settings.working_hours?.text ?? "Not set")}</dd></div>
          <div><dt className="text-sm text-[#64736d]">Payment methods</dt><dd className="mt-1 font-semibold">{settings.payment_methods.length ? settings.payment_methods.join(", ") : "Not set"}</dd></div>
          <div><dt className="text-sm text-[#64736d]">Payment details</dt><dd className="mt-1 whitespace-pre-wrap font-semibold">{settings.payment_details || "Not set"}</dd></div>
          <div><dt className="text-sm text-[#64736d]">Return policy</dt><dd className="mt-1 whitespace-pre-wrap font-semibold">{settings.return_policy || "Not set"}</dd></div>
          <div><dt className="text-sm text-[#64736d]">Refund policy</dt><dd className="mt-1 whitespace-pre-wrap font-semibold">{settings.refund_policy || "Not set"}</dd></div>
        </dl>
        <div className="mt-8 flex flex-wrap gap-3 border-t border-emerald-900/10 pt-6">
          <Link className="rounded-xl bg-[#167c63] px-4 py-2.5 text-sm font-semibold text-white" href={`/dashboard/business/${id}/products`}>Manage products</Link>
          <Link className="rounded-xl border border-emerald-900/15 px-4 py-2.5 text-sm font-semibold" href={`/dashboard/business/${id}/faqs`}>Manage FAQs</Link>
        </div>
      </section>
    </main>
  );
}
