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
  if (authError && authError.name !== "AuthSessionMissingError") {
    throw new Error(`Could not verify your session: ${authError.message}`);
  }
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("business_memberships")
    .select("business_id, role, businesses(id, name, business_type, city)")
    .eq("user_id", user.id);

  if (error) throw new Error(`Could not load your businesses: ${error.message}`);
  const memberships = (data ?? []) as BusinessMembership[];

  if (memberships.length === 0) redirect("/onboarding/business");
  const businessIds = memberships.map((membership) => membership.business_id);
  const { data: stockRows, error: stockError } = await supabase
    .from("product_variants")
    .select("id, business_id, product_id, size, color, stock_quantity")
    .in("business_id", businessIds)
    .eq("is_active", true)
    .lte("stock_quantity", 5)
    .order("stock_quantity", { ascending: true })
    .limit(50);

  if (stockError) throw new Error(`Could not load low-stock products: ${stockError.message}`);
  const lowStockRows = stockRows ?? [];
  const productIds = [...new Set(lowStockRows.map((row) => row.product_id))];
  const { data: lowStockProducts, error: productsError } = productIds.length
    ? await supabase.from("products").select("id, name, is_active").in("id", productIds).eq("is_active", true)
    : { data: [], error: null };
  if (productsError) throw new Error(`Could not load low-stock product names: ${productsError.message}`);
  const productNames = new Map((lowStockProducts ?? []).map((product) => [product.id, product.name]));
  const businessNames = new Map(memberships.flatMap(({ business_id, businesses }) => {
    const business = businesses[0];
    return business ? [[business_id, business.name] as const] : [];
  }));
  const lowStockItems = lowStockRows.filter((row) => productNames.has(row.product_id));

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-5 py-8">
      <header className="flex items-center justify-between">
        <Link className="text-xl font-bold text-[#167c63]" href="/">ChatSeller</Link>
        <form action="/auth/signout" method="post"><button className="text-sm font-semibold text-[#64736d]" type="submit">Sign out</button></form>
      </header>
      <section className="mt-12">
        <p className="text-sm font-semibold text-[#167c63]">YOUR WORKSPACE</p>
        <h1 className="mt-2 text-3xl font-bold">Welcome to ChatSeller</h1>
        <p className="mt-3 text-[#64736d]">Manage your shop profile, catalog, and frequently asked questions.</p>
        {lowStockItems.length > 0 && (
          <section aria-labelledby="low-stock-heading" className="mt-7 rounded-2xl border border-amber-300 bg-amber-50 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-bold text-amber-950" id="low-stock-heading">Low-stock alert</h2>
              <span className="text-sm text-amber-900">Active variants with 5 or fewer in stock</span>
            </div>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {lowStockItems.map((variant) => {
                const label = [variant.size, variant.color].filter(Boolean).join(" / ");
                return (
                  <li className="flex items-center justify-between gap-3 rounded-xl bg-white/80 px-3 py-2 text-sm" key={variant.id}>
                    <Link className="min-w-0 truncate font-semibold text-amber-950 hover:underline" href={`/dashboard/business/${variant.business_id}/products`}>
                      {productNames.get(variant.product_id)}{label ? ` · ${label}` : ""}
                      <span className="block truncate text-xs font-normal text-amber-900">{businessNames.get(variant.business_id)}</span>
                    </Link>
                    <span className="shrink-0 font-bold text-amber-900">{variant.stock_quantity} left</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {memberships.map(({ business_id: id, businesses }) => {
            const business = businesses[0];
            return business ? (
              <article className="rounded-2xl bg-white p-6 shadow-sm" key={id}>
                <h2 className="text-xl font-bold">{business.name}</h2>
                <p className="mt-1 text-sm capitalize text-[#64736d]">{business.business_type.replaceAll("_", " ")} · {business.city}</p>
                <div className="mt-5 flex flex-wrap gap-4 text-sm font-semibold text-[#167c63]">
                  <Link href={`/dashboard/business/${id}`}>Business profile</Link>
                  <Link href={`/dashboard/business/${id}/products`}>Products</Link>
                  <Link href={`/dashboard/business/${id}/faqs`}>FAQs</Link>
                </div>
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
