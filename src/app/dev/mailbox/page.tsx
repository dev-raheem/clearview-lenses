import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";
import { cn, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Dev mailbox", robots: { index: false, follow: false } };

type Mail = { file: string; to: string; subject: string; html: string; text: string; at: string };

const FILE_RE = /^\d+-[\w-]+\.json$/;
const URL_RE = /(https?:\/\/[^\s<>"'()[\]]+)/g;

function mailDir() {
  return path.resolve(/* turbopackIgnore: true */ env().STORAGE_LOCAL_ROOT, /* turbopackIgnore: true */ "dev-mail");
}

async function readMail(file: string): Promise<Mail | null> {
  if (!FILE_RE.test(file)) return null;
  try {
    const raw = JSON.parse(await readFile(path.join(mailDir(), file), "utf8")) as Partial<Mail>;
    return { file, to: String(raw.to ?? ""), subject: String(raw.subject ?? "(no subject)"), html: String(raw.html ?? ""), text: String(raw.text ?? ""), at: String(raw.at ?? "") };
  } catch {
    return null;
  }
}

async function listMail(limit = 100): Promise<Mail[]> {
  let files: string[] = [];
  try {
    files = (await readdir(mailDir())).filter((f) => FILE_RE.test(f));
  } catch {
    return [];
  }
  // File names start with Date.now(), so a numeric sort gives newest first.
  files.sort((a, b) => Number(b.split("-")[0]) - Number(a.split("-")[0]) || b.localeCompare(a));
  const mails = await Promise.all(files.slice(0, limit).map(readMail));
  return mails.filter((m): m is Mail => m !== null);
}

function Linkified({ text }: { text: string }) {
  const parts = text.split(URL_RE);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return <span key={i}>{part}</span>;
        // Keep sentence punctuation that directly follows a URL out of the link.
        const [, url, trailing] = /^(.*?)([.,;:!?]*)$/.exec(part) ?? [part, part, ""];
        return (
          <span key={i}>
            <a href={url} className="break-all text-info underline">
              {url}
            </a>
            {trailing}
          </span>
        );
      })}
    </>
  );
}

async function Mailbox({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const sp = await searchParams;
  const mails = await listMail();
  const requested = typeof sp.mail === "string" ? sp.mail : null;
  const selected = (requested && mails.find((m) => m.file === requested)) || (requested ? await readMail(requested) : null) || mails[0] || null;

  if (mails.length === 0) {
    return (
      <p className="rounded-[var(--radius-lg)] border border-dashed border-line-strong bg-white p-8 text-center text-sm text-muted">
        No emails yet. Emails sent in development are written to <code>{path.join(env().STORAGE_LOCAL_ROOT, "dev-mail")}</code>.
      </p>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      <ul className="max-h-[80dvh] divide-y divide-line overflow-y-auto rounded-[var(--radius-lg)] border border-line bg-white" data-testid="mail-list">
        {mails.map((m) => (
          <li key={m.file}>
            <Link
              href={`/dev/mailbox?mail=${encodeURIComponent(m.file)}`}
              className={cn("block px-4 py-3 hover:bg-cream", selected?.file === m.file && "bg-gold-soft/60")}
              aria-current={selected?.file === m.file ? "true" : undefined}
              data-testid="mail-item"
            >
              <span className="block truncate text-sm font-semibold text-ink">{m.subject}</span>
              <span className="block truncate text-[12.5px] text-ink-3">To: {m.to}</span>
              <span className="block text-[12px] text-muted">{m.at ? formatDateTime(m.at) : m.file}</span>
            </Link>
          </li>
        ))}
      </ul>

      {selected && (
        <article className="min-w-0 space-y-4" data-testid="mail-view">
          <header className="rounded-[var(--radius-lg)] border border-line bg-white p-4 text-sm">
            <h2 className="text-base font-semibold text-ink" data-testid="mail-subject">
              {selected.subject}
            </h2>
            <p className="mt-1 text-ink-3">
              To: <span data-testid="mail-to">{selected.to}</span>
            </p>
            <p className="text-[12.5px] text-muted">{selected.at ? formatDateTime(selected.at) : selected.file}</p>
          </header>
          <iframe title={`Email: ${selected.subject}`} srcDoc={selected.html} sandbox="" className="h-[560px] w-full rounded-[var(--radius-lg)] border border-line bg-white" />
          <section className="rounded-[var(--radius-lg)] border border-line bg-white p-4">
            <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-muted">Plain text</h3>
            <pre className="whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed text-ink" data-testid="mail-text">
              <Linkified text={selected.text} />
            </pre>
          </section>
        </article>
      )}
    </div>
  );
}

export default function DevMailboxPage({ searchParams }: PageProps<"/dev/mailbox">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="min-h-dvh bg-cream">
      <div className="container-page py-8">
        <div className="mb-6">
          <p className="eyebrow text-gold-deep">Development only</p>
          <h1 className="font-display text-2xl font-bold text-ink">Dev mailbox</h1>
          <p className="mt-1 text-sm text-muted">Emails the app would have sent. This page returns 404 in production.</p>
        </div>
        <Suspense fallback={<div className="h-64 animate-pulse rounded-[var(--radius-lg)] bg-line/70" />}>
          <Mailbox searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
