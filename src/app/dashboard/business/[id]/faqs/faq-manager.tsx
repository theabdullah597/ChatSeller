"use client";

import Link from "next/link";
import { FormEvent, useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type Faq = {
  id: string;
  business_id: string;
  question: string;
  answer: string;
  sort_order: number;
  is_active: boolean;
};

const inputClass = "mt-1 w-full rounded-xl border border-emerald-900/15 px-3 py-2.5 text-sm outline-none focus:border-[#167c63]";
const buttonClass = "rounded-xl border border-emerald-900/15 px-3 py-2 text-sm font-semibold hover:bg-[#f7f8f6] disabled:opacity-60";

export default function FaqManager({
  businessId,
  businessName,
  initialFaqs,
}: {
  businessId: string;
  businessName: string;
  initialFaqs: Faq[];
}) {
  const [faqs, setFaqs] = useState(initialFaqs);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<Faq | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadFaqs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const supabase = createClient();
      const { data, error: loadError } = await supabase
        .from("faqs")
        .select("id, business_id, question, answer, sort_order, is_active")
        .eq("business_id", businessId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (loadError) throw loadError;
      setFaqs((data ?? []) as Faq[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load FAQs.");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  async function saveFaq(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const formData = new FormData(event.currentTarget);
    const question = String(formData.get("question") ?? "").trim();
    const answer = String(formData.get("answer") ?? "").trim();
    if (!question || question.length > 1000 || !answer || answer.length > 4000) {
      setError("Enter a question (up to 1,000 characters) and answer (up to 4,000 characters).");
      setBusy(false);
      return;
    }

    try {
      const supabase = createClient();
      const result = editing
        ? await supabase.from("faqs").update({
          question,
          answer,
          is_active: formData.has("is_active"),
        }).eq("business_id", businessId).eq("id", editing.id).select("id").single()
        : await supabase.from("faqs").insert({
          business_id: businessId,
          question,
          answer,
          is_active: formData.has("is_active"),
          sort_order: faqs.length ? Math.max(...faqs.map((faq) => faq.sort_order)) + 1 : 0,
        });
      if (result.error) throw result.error;
      setEditing(undefined);
      setNotice(editing ? "FAQ updated." : "FAQ added.");
      await loadFaqs();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save FAQ.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleFaq(faq: Faq) {
    setError("");
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.from("faqs")
        .update({ is_active: !faq.is_active })
        .eq("business_id", businessId)
        .eq("id", faq.id)
        .select("id")
        .single();
      if (updateError) throw updateError;
      await loadFaqs();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Could not update FAQ status.");
    }
  }

  async function deleteFaq(faq: Faq) {
    if (!window.confirm("Delete this FAQ?")) return;
    setError("");
    try {
      const supabase = createClient();
      const { error: deleteError } = await supabase.from("faqs")
        .delete()
        .eq("business_id", businessId)
        .eq("id", faq.id)
        .select("id")
        .single();
      if (deleteError) throw deleteError;
      setNotice("FAQ deleted.");
      await loadFaqs();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete FAQ.");
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-4xl px-5 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Link className="font-bold text-[#167c63]" href={`/dashboard/business/${businessId}`}>← {businessName}</Link>
        <Link className="text-sm font-semibold text-[#64736d]" href="/dashboard">Dashboard</Link>
      </header>
      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-[#167c63]">SHOP KNOWLEDGE</p>
            <h1 className="mt-1 text-3xl font-bold">Frequently asked questions</h1>
            <p className="mt-2 text-[#64736d]">Add accurate answers your assistant can use for customer questions.</p>
          </div>
          <Link className={buttonClass} href={`/dashboard/business/${businessId}/products`}>Manage products</Link>
        </div>

        {error && <p className="mt-5 whitespace-pre-wrap rounded-xl bg-red-50 p-4 text-sm text-red-800" role="alert">{error}</p>}
        {notice && <p className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800" role="status">{notice}</p>}

        {editing === undefined ? (
          <button className="mt-6 rounded-xl bg-[#167c63] px-4 py-2.5 text-sm font-semibold text-white" onClick={() => setEditing(null)} type="button">+ Add FAQ</button>
        ) : (
          <form className="mt-6 grid gap-4 rounded-2xl bg-white p-5 shadow-sm" key={editing?.id ?? "new"} onSubmit={saveFaq}>
            <h2 className="text-lg font-bold">{editing ? "Edit FAQ" : "Add a question and answer"}</h2>
            <label className="text-sm font-semibold">Question
              <input autoFocus className={inputClass} defaultValue={editing?.question ?? ""} maxLength={1000} name="question" required />
            </label>
            <label className="text-sm font-semibold">Answer
              <textarea className={`${inputClass} min-h-32`} defaultValue={editing?.answer ?? ""} maxLength={4000} name="answer" required />
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input defaultChecked={editing?.is_active ?? true} name="is_active" type="checkbox" />
              Active — available to the assistant
            </label>
            <div className="flex gap-2">
              <button className="rounded-xl bg-[#167c63] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">{busy ? "Saving…" : "Save FAQ"}</button>
              <button className={buttonClass} onClick={() => setEditing(undefined)} type="button">Cancel</button>
            </div>
          </form>
        )}

        {loading ? <p className="mt-8 text-[#64736d]">Loading FAQs…</p> : faqs.length === 0 ? (
          <div className="mt-6 rounded-2xl bg-white p-8 text-center shadow-sm">
            <h2 className="font-bold">No FAQs yet</h2>
            <p className="mt-2 text-sm text-[#64736d]">Add answers about delivery, returns, sizing, payments, and other common questions.</p>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {faqs.map((faq) => (
              <article className="rounded-2xl bg-white p-5 shadow-sm" key={faq.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-bold">{faq.question}</h2>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${faq.is_active ? "bg-emerald-50 text-emerald-800" : "bg-gray-100 text-gray-600"}`}>{faq.is_active ? "Active" : "Inactive"}</span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#64736d]">{faq.answer}</p>
                  </div>
                  <div className="flex gap-2">
                    <button className={buttonClass} onClick={() => void toggleFaq(faq)} type="button">{faq.is_active ? "Deactivate" : "Activate"}</button>
                    <button className={buttonClass} onClick={() => setEditing(faq)} type="button">Edit</button>
                    <button className={`${buttonClass} text-red-700`} onClick={() => void deleteFaq(faq)} type="button">Delete</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
