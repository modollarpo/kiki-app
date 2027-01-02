import Link from "next/link";
import { K } from "@/lib/kdls";

export const dynamic = "force-dynamic";

export default async function DataDeletionStatusPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code } = await searchParams;

  return (
    <main
      className="min-h-dvh flex items-center justify-center p-6"
      style={{ background: K.void, color: K.t1 }}
    >
      <section
        className="w-full max-w-[560px] rounded-sm border p-7 sm:p-9"
        style={{ background: K.g900, borderColor: K.g800 }}
      >
        <div
          aria-hidden="true"
          className="flex h-12 w-12 items-center justify-center rounded-full text-h3 mb-5"
          style={{ background: `${K.mint}1f`, color: K.mint }}
        >
          ✓
        </div>

        <h1 className="font-semibold text-h2 tracking-[-0.02em] text-t1 m-0 mb-2">
          Data deletion request received
        </h1>
        <p className="font-sans text-small leading-[1.7] text-t3 m-0 mb-6">
          Your Threads account connection with Keekii has been revoked and the Threads profile
          data we stored (profile ID, username and access tokens) has been removed. Any remaining
          Keekii account data can be deleted from{" "}
          <Link href="/privacy" className="underline" style={{ color: K.tBlue }}>
            Privacy &amp; Data Controls
          </Link>
          .
        </p>

        {code ? (
          <div
            className="rounded-sm border p-4 mb-6"
            style={{ background: K.g950, borderColor: K.g800 }}
          >
            <p className="font-sans text-micro uppercase tracking-[0.12em] text-t4 m-0 mb-1.5">
              Confirmation code
            </p>
            <p className="font-mono text-small text-kmint m-0 break-all select-all">{code}</p>
          </div>
        ) : (
          <p
            className="rounded-sm border p-4 mb-6 font-sans text-caption text-t3 m-0"
            style={{ background: K.g950, borderColor: K.g800 }}
          >
            No confirmation code was provided in the link.
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-md px-5 font-sans text-small font-semibold no-underline"
            style={{ background: K.blue, color: "#fff" }}
          >
            Back to Keekii
          </Link>
          <Link
            href="/dashboard/settings"
            className="inline-flex min-h-[44px] items-center justify-center rounded-md border px-5 font-sans text-small font-semibold no-underline"
            style={{ borderColor: K.control, color: K.t2 }}
          >
            Manage integrations
          </Link>
        </div>
      </section>
    </main>
  );
}
