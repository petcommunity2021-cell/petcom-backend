import { PageHead } from "@/components/chrome";
import { StaffShell } from "@/components/staff-shell";
import { GateList } from "./gate";
import { ScanConsole } from "./scan-console";
import { requireStaff } from "@/lib/auth/guard";
import { formatIstTime } from "@/lib/format";
import { latestScans } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scanner" };

export default async function ScanPage({ searchParams }: { searchParams: Promise<{ name?: string; admitted?: string }> }) {
  const session = await requireStaff(["owner", "sales", "scanner"]);
  const recent = await latestScans(6);

  return (
    <StaffShell session={session} active="/scan">
      <PageHead
        eyebrow="Door"
        title="Scanner"
        sub="Search by booking name and check in the whole group."
      />

      <div className="mt-5"><GateList {...await searchParams} /></div>
      <details className="mt-4"><summary className="cursor-pointer font-semibold">QR scanner backup</summary>
        <ScanConsole staffName={session.name} />
      </details>

      <section className="mt-6">
        <h2 className="text-sm font-extrabold uppercase tracking-[0.1em] text-muted">
          Last through the gate
        </h2>
        {recent.length === 0 ? (
          <p className="mt-2 rounded-xl border border-line bg-paper px-4 py-3 text-sm text-muted">
            Nobody has been scanned yet.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper">
            {recent.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="font-semibold">{row.holderName || "Guest"}</span>
                <span className="text-xs text-muted">
                  {row.eventTitle} · {row.checkedInAt ? formatIstTime(row.checkedInAt) : "—"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </StaffShell>
  );
}
