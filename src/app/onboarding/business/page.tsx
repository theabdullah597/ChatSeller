"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

const businessTypes = [
  ["clothing", "Clothing & fashion"], ["food", "Food & bakery"], ["beauty", "Beauty & cosmetics"],
  ["electronics", "Electronics"], ["home", "Home & lifestyle"], ["other", "Other"],
];

export default function BusinessOnboardingPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const formData = new FormData(event.currentTarget);
    const payments = formData.getAll("payment_methods").map(String);
    const payload = {
      business: {
        name: String(formData.get("name")),
        business_type: String(formData.get("business_type")),
        city: String(formData.get("city")),
      },
      settings: {
        languages: String(formData.get("languages")).split(",").map((language) => language.trim()).filter(Boolean),
        delivery_charge: Number(formData.get("delivery_charge") || 0),
        delivery_time: String(formData.get("delivery_time") || ""),
        return_policy: String(formData.get("return_policy") || ""),
        refund_policy: String(formData.get("refund_policy") || ""),
        payment_methods: payments,
        payment_details: String(formData.get("payment_details") || ""),
        working_hours: String(formData.get("working_hours") || ""),
        default_currency: "PKR",
      },
    };

    try {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc("create_business_with_owner", {
        p_business: payload.business,
        p_settings: payload.settings,
      });
      if (rpcError) throw rpcError;
      if (typeof data !== "string") throw new Error("Business profile was not created. Please try again.");
      router.push("/dashboard");
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not save your business profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-8">
      <Link className="font-bold text-[#167c63]" href="/">ChatSeller</Link>
      <section className="mt-8 rounded-3xl bg-white p-6 shadow-sm sm:p-9">
        <p className="text-sm font-bold text-[#167c63]">STEP 1 OF SETUP</p>
        <h1 className="mt-2 text-3xl font-bold">Tell us about your business</h1>
        <p className="mt-2 text-[#64736d]">This helps your assistant answer customer questions accurately.</p>
        <form className="mt-8 space-y-7" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold sm:col-span-2">Business name
              <input className="form-input" autoComplete="organization" maxLength={120} name="name" required />
            </label>
            <label className="text-sm font-semibold">Business type
              <select className="form-input" name="business_type" required>{businessTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            </label>
            <label className="text-sm font-semibold">City
              <input className="form-input" autoComplete="address-level2" maxLength={100} name="city" placeholder="e.g. Lahore" required />
            </label>
            <label className="text-sm font-semibold sm:col-span-2">Languages you serve
              <input className="form-input" defaultValue="English, Urdu, Roman Urdu" name="languages" />
              <span className="mt-1 block font-normal text-[#64736d]">Separate languages with commas.</span>
            </label>
          </div>
          <div className="border-t border-emerald-900/10 pt-6">
            <h2 className="font-bold">Delivery and policies</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold">Delivery charge (PKR)
                <input className="form-input" min="0" name="delivery_charge" type="number" defaultValue="0" />
              </label>
              <label className="text-sm font-semibold">Typical delivery time
                <input className="form-input" maxLength={100} name="delivery_time" placeholder="e.g. 2–4 working days" />
              </label>
              <label className="text-sm font-semibold">Return policy
                <textarea className="form-input min-h-24" maxLength={2000} name="return_policy" />
              </label>
              <label className="text-sm font-semibold">Refund policy
                <textarea className="form-input min-h-24" maxLength={2000} name="refund_policy" />
              </label>
              <label className="text-sm font-semibold sm:col-span-2">Working hours
                <input className="form-input" maxLength={120} name="working_hours" placeholder="e.g. Mon–Sat, 10am–7pm" />
              </label>
            </div>
          </div>
          <fieldset className="border-t border-emerald-900/10 pt-6">
            <legend className="font-bold">Payment methods accepted</legend>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-3 text-sm">
              {["Cash on Delivery", "JazzCash", "Easypaisa", "Bank transfer"].map((method) => (
                <label className="flex items-center gap-2" key={method}><input className="accent-[#167c63]" name="payment_methods" type="checkbox" value={method} />{method}</label>
              ))}
            </div>
            <label className="mt-4 block text-sm font-semibold">Payment details (optional)
              <textarea className="form-input min-h-20" maxLength={2000} name="payment_details" placeholder="Account name/number or instructions to show customers" />
            </label>
          </fieldset>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          <button className="w-full rounded-xl bg-[#167c63] px-5 py-3 font-semibold text-white disabled:opacity-60 sm:w-auto" disabled={busy} type="submit">
            {busy ? "Saving profile…" : "Save and continue"}
          </button>
        </form>
      </section>
    </main>
  );
}
