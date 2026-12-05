"use client";

export default function DeleteDocButton({ action, title }: { action: () => Promise<void>; title: string }) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`Delete "${title}"? Customers will no longer receive it.`)) e.preventDefault();
      }}
    >
      <button className="rounded-lg px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50">Delete</button>
    </form>
  );
}
