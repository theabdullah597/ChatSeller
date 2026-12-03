import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ProductsManager, { type Product, type Variant } from "./products-manager";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function ProductsPage({ params }: Props) {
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

  const [productResult, variantResult] = await Promise.all([
    supabase.from("products")
      .select("id, business_id, name, description, price, currency, category, image_urls, is_active")
      .eq("business_id", id)
      .order("created_at", { ascending: false }),
    supabase.from("product_variants")
      .select("id, business_id, product_id, sku, size, color, stock_quantity, is_active")
      .eq("business_id", id)
      .order("created_at", { ascending: true }),
  ]);
  if (productResult.error) throw new Error(`Could not load products: ${productResult.error.message}`);
  if (variantResult.error) throw new Error(`Could not load product variants: ${variantResult.error.message}`);

  const productRows = (productResult.data ?? []) as Omit<Product, "imageLinks">[];
  const products = await Promise.all(productRows.map(async (product) => {
    const imageLinks = await Promise.all((product.image_urls ?? []).map(async (path) => {
      const { data, error: signedUrlError } = await supabase.storage.from("product-images").createSignedUrl(path, 3600);
      if (signedUrlError) throw new Error(`Could not create a product image link: ${signedUrlError.message}`);
      return data.signedUrl;
    }));
    return { ...product, imageLinks };
  }));

  return (
    <ProductsManager
      businessId={business.id}
      businessName={business.name}
      initialProducts={products}
      initialVariants={(variantResult.data ?? []) as Variant[]}
    />
  );
}
