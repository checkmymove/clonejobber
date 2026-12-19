import Link from "next/link";

const TABS = [
  { href: "/configuracoes/email", label: "Emails & Text Messages" },
  { href: "/configuracoes/custom-fields", label: "Custom fields" },
];

/** The Settings pages, as tabs above each page. */
export function SettingsTabs({ active }: { active: string }) {
  return (
    <nav aria-label="Settings" className="mb-5 flex gap-1 border-b border-line">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.href === active ? "page" : undefined}
          className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-bold ${
            t.href === active ? "border-[#388623] text-ink" : "border-transparent text-ink-soft hover:text-ink"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
