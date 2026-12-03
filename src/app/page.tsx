import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col px-5">
      <header className="flex items-center justify-between py-6">
        <Link className="text-xl font-bold tracking-tight text-[#167c63]" href="/">
          ChatSeller
        </Link>
        <Link className="rounded-full border border-emerald-900/15 px-4 py-2 text-sm font-semibold" href="/login">
          Sign in
        </Link>
      </header>
      <section className="grid flex-1 items-center gap-10 py-14 md:grid-cols-[1.05fr_.95fr] md:py-24">
        <div>
          <p className="mb-4 text-sm font-bold uppercase tracking-[0.18em] text-[#167c63]">Your shop, always open</p>
          <h1 className="max-w-2xl text-4xl font-bold leading-tight tracking-tight md:text-6xl">
            Turn WhatsApp chats into happy customers.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#64736d]">
            A helpful shop assistant that answers product questions and helps you keep up with every customer.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link className="rounded-full bg-[#167c63] px-6 py-3 font-semibold text-white hover:bg-[#11674f]" href="/login?mode=signup">
              Start your free trial
            </Link>
            <a className="rounded-full border border-emerald-900/15 px-6 py-3 font-semibold" href="#how-it-works">
              How it works
            </a>
          </div>
        </div>
        <div className="rounded-3xl border border-emerald-900/10 bg-white p-5 shadow-sm">
          <div className="rounded-2xl bg-[#eff8f4] p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#167c63]">Your shop assistant</p>
            <div className="mt-5 space-y-3 text-sm">
              <p className="mr-8 rounded-2xl rounded-tl-sm bg-white p-3">Hi! Is the linen kurta available in medium?</p>
              <p className="ml-8 rounded-2xl rounded-tr-sm bg-[#d8f3e7] p-3">Yes, medium is available in sage and ivory. Which color would you like?</p>
              <p className="mr-8 rounded-2xl rounded-tl-sm bg-white p-3">Sage please. Can you deliver to Lahore?</p>
            </div>
            <div className="mt-5 rounded-xl border border-emerald-900/10 bg-white px-4 py-3 text-sm text-[#64736d]">Ask your shop anything…</div>
          </div>
          <p className="px-2 pt-4 text-center text-sm text-[#64736d]">A warm, on-brand experience — even when you’re busy.</p>
        </div>
      </section>
      <section className="grid gap-5 border-t border-emerald-900/10 py-10 md:grid-cols-3" id="how-it-works">
        {[
          ["01", "Set up your shop", "Add your business details, products, and delivery policies."],
          ["02", "Connect WhatsApp", "Link your WhatsApp Business account with guided setup."],
          ["03", "Make every chat count", "Stay on top of customer questions and incoming orders."],
        ].map(([number, title, description]) => (
          <article className="rounded-2xl bg-white p-6" key={number}>
            <p className="text-sm font-bold text-[#167c63]">{number}</p>
            <h2 className="mt-3 text-lg font-bold">{title}</h2>
            <p className="mt-2 leading-6 text-[#64736d]">{description}</p>
          </article>
        ))}
      </section>
      <footer className="flex flex-wrap justify-between gap-3 border-t border-emerald-900/10 py-6 text-sm text-[#64736d]">
        <span>© {new Date().getFullYear()} ChatSeller</span>
        <span>Built for the way small businesses sell.</span>
      </footer>
    </main>
  );
}
