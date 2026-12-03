import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type BusinessMembership = {
  business_id: string;
  role: string;
  businesses: { id: string; name: string; business_type: string; city: string }[];
};

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(`Could not verify your session: ${authError.message}`);
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("business_memberships")
    .select("business_id, role, businesses(id, name, business_type, city)")
    .eq("user_id", user.id);

  if (error) throw new Error(`Could not load your businesses: ${error.message}`);
  const memberships = (data ?? []) as BusinessMembership[];

  if (memberships.length === 0) redirect("/onboarding/business");

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-5 py-8">
      <header className="flex items-center justify-between">
        <Link className="text-xl font-bold text-[#167c63]" href="/">ChatSeller</Link>
        <form action="/auth/signout" method="post"><button className="text-sm font-semibold text-[#64736d]" type="submit">Sign out</button></form>
      </header>
      <section className="mt-12">
        <p className="text-sm font-semibold text-[#167c63]">YOUR WORKSPACE</p>
        <h1 className="mt-2 text-3xl font-bold">Welcome to ChatSeller</h1>
        <p className="mt-3 text-[#64736d]">Your business profile is ready. More shop tools will appear here as you complete setup.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {memberships.map(({ business_id: id, businesses }) => {
            const business = businesses[0];
            return business ? (
              <article className="rounded-2xl bg-white p-6 shadow-sm" key={id}>
                <h2 className="text-xl font-bold">{business.name}</h2>
                <p className="mt-1 text-sm capitalize text-[#64736d]">{business.business_type.replaceAll("_", " ")} · {business.city}</p>
                <Link className="mt-5 inline-block text-sm font-semibold text-[#167c63]" href={`/dashboard/business/${id}`}>View business profile →</Link>
              </article>
            ) : null;
          })}
          <Link className="flex min-h-40 items-center justify-center rounded-2xl border-2 border-dashed border-emerald-900/20 bg-white/50 p-6 text-center font-semibold text-[#167c63]" href="/onboarding/business">
            + Add another business
          </Link>
        </div>
      </section>
    </main>
  );
}
