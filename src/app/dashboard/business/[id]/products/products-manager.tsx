"use client";

import Link from "next/link";
import Image from "next/image";
import { FormEvent, useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { parseCsvProducts, type CsvProduct } from "@/lib/catalog/csv";

const IMAGE_BUCKET = "product-images";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_CSV_BYTES = 2 * 1024 * 1024;
const MAX_CSV_ROWS = 500;
const MAX_PRICE = 9999999999.99;
const MAX_STOCK = 2147483647;
const LOW_STOCK_THRESHOLD = 5;

export type Product = {
  id: string;
  business_id: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  image_urls: string[];
  is_active: boolean;
  imageLinks: string[];
};

export type Variant = {
  id: string;
  business_id: string;
  product_id: string;
  sku: string | null;
  size: string;
  color: string;
  stock_quantity: number;
  is_active: boolean;
};

type VariantDraft = {
  productId: string;
  variantId?: string;
  sku: string;
  size: string;
  color: string;
  stock: string;
  active: boolean;
};

const inputClass = "mt-1 w-full rounded-xl border border-emerald-900/15 px-3 py-2.5 text-sm outline-none focus:border-[#167c63]";
const buttonClass = "rounded-xl border border-emerald-900/15 px-3 py-2 text-sm font-semibold hover:bg-[#f7f8f6] disabled:opacity-60";

function ProductForm({
  product,
  busy,
  onCancel,
  onSubmit,
}: {
  product: Product | null;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form className="mt-4 grid gap-4 rounded-2xl bg-[#f7f8f6] p-4 sm:grid-cols-2" onSubmit={onSubmit}>
      <label className="text-sm font-semibold sm:col-span-2">Product name
        <input className={inputClass} defaultValue={product?.name ?? ""} maxLength={200} name="name" required />
      </label>
      <label className="text-sm font-semibold sm:col-span-2">Description
        <textarea className={`${inputClass} min-h-20`} defaultValue={product?.description ?? ""} maxLength={4000} name="description" />
      </label>
      <label className="text-sm font-semibold">Price
        <input className={inputClass} defaultValue={product?.price ?? ""} max={MAX_PRICE} min="0" name="price" required step="0.01" type="number" />
      </label>
      <label className="text-sm font-semibold">Currency
        <input className={inputClass} defaultValue={product?.currency ?? "PKR"} maxLength={3} minLength={3} name="currency" required />
      </label>
      <label className="text-sm font-semibold">Category
        <input className={inputClass} defaultValue={product?.category ?? ""} maxLength={120} name="category" />
      </label>
      <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold">
        <input defaultChecked={product?.is_active ?? true} name="is_active" type="checkbox" />
        Active and available to customers
      </label>
      <label className="text-sm font-semibold sm:col-span-2">Product photos (optional)
        <input accept="image/jpeg,image/png,image/webp" className={inputClass} multiple name="images" type="file" />
        <span className="mt-1 block font-normal text-[#64736d]">JPEG, PNG, or WebP; up to 5 MB each. Selecting photos replaces current photos.</span>
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <button className="rounded-xl bg-[#167c63] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">
          {busy ? "Saving…" : product ? "Save product" : "Create product"}
        </button>
        <button className={buttonClass} onClick={onCancel} type="button">Cancel</button>
      </div>
    </form>
  );
}

export default function ProductsManager({
  businessId,
  businessName,
  initialProducts,
  initialVariants,
}: {
  businessId: string;
  businessName: string;
  initialProducts: Product[];
  initialVariants: Variant[];
}) {
  const [products, setProducts] = useState(initialProducts);
  const [variants, setVariants] = useState(initialVariants);
  const [loading, setLoading] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [savingVariant, setSavingVariant] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingProduct, setEditingProduct] = useState<Product | null | undefined>(undefined);
  const [variantDraft, setVariantDraft] = useState<VariantDraft | null>(null);
  const [importing, setImporting] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const supabase = createClient();
      const [productResult, variantResult] = await Promise.all([
        supabase.from("products").select("id, business_id, name, description, price, currency, category, image_urls, is_active").eq("business_id", businessId).order("created_at", { ascending: false }),
        supabase.from("product_variants").select("id, business_id, product_id, sku, size, color, stock_quantity, is_active").eq("business_id", businessId).order("created_at", { ascending: true }),
      ]);
      if (productResult.error) throw productResult.error;
      if (variantResult.error) throw variantResult.error;

      const productRows = (productResult.data ?? []) as Omit<Product, "imageLinks">[];
      const withLinks = await Promise.all(productRows.map(async (product) => {
        const paths: string[] = product.image_urls ?? [];
        const links = await Promise.all(paths.map(async (path) => {
          const { data, error: signedUrlError } = await supabase.storage.from(IMAGE_BUCKET).createSignedUrl(path, 3600);
          if (signedUrlError) throw signedUrlError;
          return data.signedUrl;
        }));
        return { ...product, imageLinks: links } as Product;
      }));
      setProducts(withLinks);
      setVariants((variantResult.data ?? []) as Variant[]);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load the product catalog.");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProduct(true);
    setError("");
    setNotice("");
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const category = String(formData.get("category") ?? "").trim();
    const currency = String(formData.get("currency") ?? "").trim().toUpperCase();
    const priceText = String(formData.get("price") ?? "").trim();
    const price = priceText ? Number(priceText) : Number.NaN;
    const files = formData.getAll("images").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    const editing = editingProduct ?? null;

    if (!name || name.length > 200 || description.length > 4000 || category.length > 120) {
      setError("Check the product name, description, and category lengths.");
      setSavingProduct(false);
      return;
    }
    if (!Number.isFinite(price) || price < 0 || price > MAX_PRICE || !/^[A-Z]{3}$/.test(currency)) {
      setError("Enter a non-negative price and a valid three-letter currency code.");
      setSavingProduct(false);
      return;
    }
    if (files.length > 5 || files.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > MAX_IMAGE_BYTES)) {
      setError("Choose up to 5 JPEG, PNG, or WebP images, each no larger than 5 MB.");
      setSavingProduct(false);
      return;
    }

    const productId = editing?.id ?? crypto.randomUUID();
    const oldPaths = editing?.image_urls ?? [];
    const uploadedPaths: string[] = [];
    try {
      const supabase = createClient();
      for (const file of files) {
        const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
        const path = `${businessId}/${productId}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from(IMAGE_BUCKET).upload(path, file, {
          contentType: file.type,
          cacheControl: "3600",
          upsert: false,
        });
        if (uploadError) throw uploadError;
        uploadedPaths.push(path);
      }

      const payload = {
        name,
        description,
        category,
        price,
        currency,
        image_urls: files.length ? uploadedPaths : oldPaths,
        is_active: formData.has("is_active"),
      };
      const result = editing
        ? await supabase.from("products").update(payload).eq("business_id", businessId).eq("id", productId).select("id").single()
        : await supabase.from("products").insert({ ...payload, id: productId, business_id: businessId }).select("id").single();
      if (result.error) throw result.error;

      setEditingProduct(undefined);
      if (files.length && oldPaths.length) {
        try {
          const { error: cleanupError } = await supabase.storage.from(IMAGE_BUCKET).remove(oldPaths);
          if (cleanupError) setNotice(`Product saved, but old photos could not be removed: ${cleanupError.message}`);
        } catch (cleanupError) {
          setNotice(`Product saved, but old photos could not be removed: ${cleanupError instanceof Error ? cleanupError.message : "unknown storage error"}`);
        }
      }
      await loadCatalog();
    } catch (saveError) {
      if (uploadedPaths.length) {
        try {
          const cleanupClient = createClient();
          const { error: cleanupError } = await cleanupClient.storage.from(IMAGE_BUCKET).remove(uploadedPaths);
          if (cleanupError) setNotice(`New photos could not be cleaned up after the save failed: ${cleanupError.message}`);
        } catch (cleanupError) {
          setNotice(`New photos could not be cleaned up after the save failed: ${cleanupError instanceof Error ? cleanupError.message : "unknown storage error"}`);
        }
      }
      setError(saveError instanceof Error ? saveError.message : "Could not save product.");
    } finally {
      setSavingProduct(false);
    }
  }

  async function deleteProduct(product: Product) {
    if (!window.confirm(`Delete "${product.name}" and all its variants?`)) return;
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const { error: deleteError } = await supabase.from("products").delete()
        .eq("business_id", businessId)
        .eq("id", product.id)
        .select("id")
        .single();
      if (deleteError) throw deleteError;
      if (product.image_urls.length) {
        try {
          const { error: cleanupError } = await supabase.storage.from(IMAGE_BUCKET).remove(product.image_urls);
          if (cleanupError) setNotice(`Product deleted, but its stored photos could not be removed: ${cleanupError.message}`);
        } catch (cleanupError) {
          setNotice(`Product deleted, but its stored photos could not be removed: ${cleanupError instanceof Error ? cleanupError.message : "unknown storage error"}`);
        }
      }
      await loadCatalog();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete product.");
    }
  }

  async function saveVariant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!variantDraft) return;
    setSavingVariant(true);
    setError("");
    const formData = new FormData(event.currentTarget);
    const sku = String(formData.get("sku") ?? "").trim();
    const size = String(formData.get("size") ?? "").trim();
    const color = String(formData.get("color") ?? "").trim();
    const stockText = String(formData.get("stock_quantity") ?? "").trim();
    const stock = stockText ? Number(stockText) : Number.NaN;
    if (sku.length > 100 || size.length > 100 || color.length > 100 || !Number.isSafeInteger(stock) || stock < 0 || stock > MAX_STOCK) {
      setError("Variant fields must be 100 characters or fewer and stock must be a non-negative whole number.");
      setSavingVariant(false);
      return;
    }
    const payload = { sku: sku || null, size, color, stock_quantity: stock, is_active: formData.has("is_active") };
    try {
      const supabase = createClient();
      const result = variantDraft.variantId
        ? await supabase.from("product_variants").update(payload)
          .eq("business_id", businessId)
          .eq("product_id", variantDraft.productId)
          .eq("id", variantDraft.variantId)
          .select("id")
          .single()
        : await supabase.from("product_variants").insert({ ...payload, business_id: businessId, product_id: variantDraft.productId });
      if (result.error) throw result.error;
      setVariantDraft(null);
      await loadCatalog();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save variant.");
    } finally {
      setSavingVariant(false);
    }
  }

  async function deleteVariant(variant: Variant) {
    if (!window.confirm("Delete this product variant?")) return;
    setError("");
    try {
      const supabase = createClient();
      const { error: deleteError } = await supabase.from("product_variants").delete()
        .eq("business_id", businessId)
        .eq("id", variant.id)
        .select("id")
        .single();
      if (deleteError) throw deleteError;
      await loadCatalog();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete variant.");
    }
  }

  async function importCsv(file: File) {
    setError("");
    setNotice("");
    if (!file.name.toLowerCase().endsWith(".csv") || file.size > MAX_CSV_BYTES) {
      setError("Choose a CSV file no larger than 2 MB.");
      return;
    }
    let rows: CsvProduct[];
    try {
      rows = parseCsvProducts(await file.text(), MAX_CSV_ROWS);
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "Could not read the CSV file.");
      return;
    }

    setImporting(true);
    let imported = 0;
    try {
      const supabase = createClient();
      const failures: string[] = [];
      for (const row of rows) {
        const { variants: rowVariants, ...productData } = row;
        const { data: product, error: productError } = await supabase.from("products").insert({
          ...productData,
          business_id: businessId,
          image_urls: [],
        }).select("id, name").single();
        if (productError || !product) {
          failures.push(`${row.name}: ${productError?.message ?? "Product insert returned no row."}`);
          continue;
        }
        imported += 1;
        if (rowVariants.length) {
          const { error: variantsError } = await supabase.from("product_variants").insert(
            rowVariants.map((variant) => ({ ...variant, business_id: businessId, product_id: product.id })),
          );
          if (variantsError) {
            failures.push(`${product.name}: product was added, but variants failed: ${variantsError.message}`);
            continue;
          }
        }
      }
      await loadCatalog();
      if (failures.length) {
        setError(`${imported} product(s) imported. ${failures.length} row/group(s) failed:\n${failures.slice(0, 10).join("\n")}`);
      } else {
        setNotice(`${imported} product(s) imported successfully.`);
      }
    } catch (importError) {
      const reason = importError instanceof Error ? importError.message : "Could not import catalog.";
      setError(imported ? `Import stopped after adding ${imported} product(s). ${reason}` : reason);
    } finally {
      setImporting(false);
    }
  }

  function downloadCsvTemplate() {
    const content = "name,description,price,currency,category,size,color,stock_quantity,sku,is_active\r\n";
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "chatseller-products-template.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const activeProductIds = new Set(products.filter((product) => product.is_active).map((product) => product.id));
  const lowStockVariants = variants.filter((variant) => (
    activeProductIds.has(variant.product_id)
    && variant.is_active
    && variant.stock_quantity <= LOW_STOCK_THRESHOLD
  ));

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-5 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Link className="font-bold text-[#167c63]" href={`/dashboard/business/${businessId}`}>← {businessName}</Link>
        <Link className="text-sm font-semibold text-[#64736d]" href="/dashboard">Dashboard</Link>
      </header>
      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-[#167c63]">CATALOG</p>
            <h1 className="mt-1 text-3xl font-bold">Products</h1>
            <p className="mt-2 text-[#64736d]">Manage prices, variants, stock, and product photos.</p>
          </div>
          <Link className={buttonClass} href={`/dashboard/business/${businessId}/faqs`}>Manage FAQs</Link>
        </div>

        {lowStockVariants.length > 0 && (
          <aside className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-4" role="status">
            <p className="font-bold text-amber-900">{lowStockVariants.length} low-stock variant{lowStockVariants.length === 1 ? "" : "s"}</p>
            <p className="mt-1 text-sm text-amber-900">Active variants with {LOW_STOCK_THRESHOLD} or fewer items are shown below.</p>
          </aside>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          <button className="rounded-xl bg-[#167c63] px-4 py-2.5 text-sm font-semibold text-white" onClick={() => setEditingProduct(null)} type="button">+ Add product</button>
          <button className={buttonClass} onClick={downloadCsvTemplate} type="button">Download CSV template</button>
          <label className={`${buttonClass} cursor-pointer ${importing ? "pointer-events-none opacity-60" : ""}`}>
            {importing ? "Importing…" : "Import CSV"}
            <input accept=".csv,text/csv" className="sr-only" disabled={importing} onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) void importCsv(file);
              event.currentTarget.value = "";
            }} type="file" />
          </label>
        </div>

        {error && <pre className="mt-5 whitespace-pre-wrap rounded-xl bg-red-50 p-4 text-sm text-red-800" role="alert">{error}</pre>}
        {notice && <p className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800" role="status">{notice}</p>}

        {editingProduct !== undefined && (
          <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="text-lg font-bold">{editingProduct ? "Edit product" : "New product"}</h2>
            <ProductForm key={editingProduct?.id ?? "new"} product={editingProduct} busy={savingProduct} onCancel={() => setEditingProduct(undefined)} onSubmit={saveProduct} />
          </section>
        )}

        {loading ? <p className="mt-8 text-[#64736d]">Loading products…</p> : products.length === 0 ? (
          <div className="mt-8 rounded-2xl bg-white p-8 text-center shadow-sm">
            <h2 className="text-lg font-bold">Your catalog is ready for its first product</h2>
            <p className="mt-2 text-sm text-[#64736d]">Add a product or import your catalog from a CSV file.</p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4">
            {products.map((product) => {
              const productVariants = variants.filter((variant) => variant.product_id === product.id);
              return (
                <article className="rounded-2xl bg-white p-5 shadow-sm" key={product.id}>
                  <div className="flex flex-col gap-5 sm:flex-row">
                    {product.imageLinks.length > 0 && (
                      <div className="flex gap-2 overflow-x-auto sm:w-40 sm:shrink-0 sm:flex-col">
                        {product.imageLinks.map((url, index) => (
                          <Image
                            alt={`${product.name} photo ${index + 1}`}
                            className="h-24 w-24 rounded-xl object-cover sm:h-32 sm:w-40"
                            height={128}
                            key={url}
                            src={url}
                            unoptimized
                            width={160}
                          />
                        ))}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold">{product.name}</h2>
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${product.is_active ? "bg-emerald-50 text-emerald-800" : "bg-gray-100 text-gray-600"}`}>{product.is_active ? "Active" : "Inactive"}</span>
                          </div>
                          <p className="mt-1 font-semibold">{product.currency} {Number(product.price).toLocaleString()}</p>
                          {product.category && <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-[#167c63]">{product.category}</p>}
                          {product.description && <p className="mt-2 whitespace-pre-wrap text-sm text-[#64736d]">{product.description}</p>}
                        </div>
                        <div className="flex gap-2">
                          <button className={buttonClass} onClick={() => setEditingProduct(product)} type="button">Edit</button>
                          <button className={`${buttonClass} text-red-700`} onClick={() => void deleteProduct(product)} type="button">Delete</button>
                        </div>
                      </div>

                      <div className="mt-5 border-t border-emerald-900/10 pt-4">
                        <div className="flex items-center justify-between gap-3">
                          <h3 className="text-sm font-bold">Variants and stock</h3>
                          <button className="text-sm font-semibold text-[#167c63]" onClick={() => setVariantDraft({ productId: product.id, sku: "", size: "", color: "", stock: "0", active: true })} type="button">+ Add variant</button>
                        </div>
                        {productVariants.length > 0 ? (
                          <div className="mt-3 divide-y divide-emerald-900/10">
                            {productVariants.map((variant) => {
                              const lowStock = variant.is_active && variant.stock_quantity <= LOW_STOCK_THRESHOLD;
                              return (
                                <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm" key={variant.id}>
                                  <div>
                                    <p className="font-semibold">{[variant.size, variant.color].filter(Boolean).join(" / ") || "Standard"}{variant.sku ? ` · ${variant.sku}` : ""}</p>
                                    <p className={lowStock ? "mt-1 font-semibold text-amber-700" : "mt-1 text-[#64736d]"}>{variant.stock_quantity} in stock{lowStock ? " · Low stock" : ""}{!variant.is_active ? " · Inactive" : ""}</p>
                                  </div>
                                  <div className="flex gap-2">
                                    <button className={buttonClass} onClick={() => setVariantDraft({ productId: product.id, variantId: variant.id, sku: variant.sku ?? "", size: variant.size, color: variant.color, stock: String(variant.stock_quantity), active: variant.is_active })} type="button">Edit</button>
                                    <button className={`${buttonClass} text-red-700`} onClick={() => void deleteVariant(variant)} type="button">Delete</button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : <p className="mt-2 text-sm text-[#64736d]">No variants added yet.</p>}

                        {variantDraft?.productId === product.id && (
                          <form className="mt-4 grid gap-3 rounded-xl bg-[#f7f8f6] p-4 sm:grid-cols-2 lg:grid-cols-5" key={`${variantDraft.productId}-${variantDraft.variantId ?? "new"}`} onSubmit={saveVariant}>
                            <label className="text-xs font-semibold">Size<input className={inputClass} defaultValue={variantDraft.size} maxLength={100} name="size" /></label>
                            <label className="text-xs font-semibold">Color<input className={inputClass} defaultValue={variantDraft.color} maxLength={100} name="color" /></label>
                            <label className="text-xs font-semibold">SKU<input className={inputClass} defaultValue={variantDraft.sku} maxLength={100} name="sku" /></label>
                            <label className="text-xs font-semibold">Stock<input className={inputClass} defaultValue={variantDraft.stock} max={MAX_STOCK} min="0" name="stock_quantity" required step="1" type="number" /></label>
                            <label className="flex items-center gap-2 self-end pb-3 text-xs font-semibold"><input defaultChecked={variantDraft.active} name="is_active" type="checkbox" />Active</label>
                            <div className="flex gap-2 sm:col-span-2 lg:col-span-5">
                              <button className="rounded-xl bg-[#167c63] px-3 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={savingVariant} type="submit">{savingVariant ? "Saving…" : "Save variant"}</button>
                              <button className={buttonClass} onClick={() => setVariantDraft(null)} type="button">Cancel</button>
                            </div>
                          </form>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
