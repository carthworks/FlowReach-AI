"use client";

import { useActionState, useRef } from "react";
import { showToast } from "@/components/Toast";

const CATEGORIES = [
  { value: "price_list", label: "Price list" },
  { value: "product_catalogue", label: "Product catalogue" },
  { value: "marketing_deck", label: "Marketing deck" },
  { value: "brochure", label: "Brochure" },
  { value: "other", label: "Other" },
];

export default function UploadForm({ action }: { action: (prev: string | null, form: FormData) => Promise<string | null> }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [error, submit, pending] = useActionState(async (prev: string | null, form: FormData) => {
    const result = await action(prev, form);
    if (!result) {
      formRef.current?.reset();
      showToast("PDF uploaded to Documents library.", "success");
    } else {
      showToast(result, "error");
    }
    return result;
  }, null);

  return (
    <form ref={formRef} action={submit} className="grid gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 md:grid-cols-[1.4fr_1fr_1fr_auto] md:items-end">
      <div>
        <label className="label" htmlFor="file">PDF file (max 10 MB)</label>
        <input className="input bg-white file:mr-3 file:rounded-md file:border-0 file:bg-navy file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white" id="file" name="file" type="file" accept="application/pdf,.pdf" required />
      </div>
      <div>
        <label className="label" htmlFor="title">Title customers see</label>
        <input className="input" id="title" name="title" placeholder="e.g. Price List 2027" maxLength={120} />
      </div>
      <div>
        <label className="label" htmlFor="category">Type</label>
        <select className="input" id="category" name="category" defaultValue="price_list">
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
      </div>
      <button className="btn-accent" disabled={pending}>{pending ? "Uploading…" : "Upload PDF"}</button>
      {error && <p className="text-sm font-medium text-red-600 md:col-span-4">{error}</p>}
    </form>
  );
}
