import { and, eq, ilike, inArray, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { customers, events, orders, tickets } from "@/lib/db/schema";
import { maskPhone } from "@/lib/format";

async function admit(form: FormData) {
  "use server";
  const staff = await requireRole(["owner", "sales", "scanner"]);
  const id = Number(form.get("id"));
  const name = String(form.get("name") ?? "").slice(0, 100);
  if (!Number.isSafeInteger(id) || id < 1) redirect("/scan");
  const result = await db.update(tickets).set({
    status: "checked_in", checkedInAt: sql`now()`, checkedInBy: staff.staffId, checkInDevice: "guest-list",
  }).where(and(eq(tickets.orderId, id), eq(tickets.status, "valid"), sql`exists (
    select 1 from ${orders} where ${orders.id} = ${tickets.orderId}
    and ${orders.status} in ('paid', 'partially_refunded')
  )`)).returning({ id: tickets.id });
  redirect(`/scan?${new URLSearchParams({ name, admitted: String(result.length) })}`);
}

export async function GateList({ name, admitted }: { name?: string; admitted?: string }) {
  const query = (name ?? "").trim().slice(0, 100);
  const bookingName = sql<string>`coalesce(${orders.utmSnapshot}->>'bookingName', ${customers.name})`;
  const rows = query.length >= 2 ? await db.select({
    id: orders.id, name: bookingName, phone: customers.phone, event: events.title,
    remaining: sql<number>`count(*) filter (where ${tickets.status} = 'valid')::int`,
    total: sql<number>`count(*)::int`,
  }).from(orders).innerJoin(customers, eq(orders.customerId, customers.id))
    .innerJoin(events, eq(orders.eventId, events.id)).innerJoin(tickets, eq(tickets.orderId, orders.id))
    .where(and(ilike(bookingName, `%${query.replace(/[\\%_]/g, "\\$&")}%`),
      inArray(orders.status, ["paid", "partially_refunded"]),
      inArray(tickets.status, ["valid", "checked_in"])))
    .groupBy(orders.id, customers.id, events.id).orderBy(sql`${orders.id} desc`).limit(30) : [];

  return <section className="card p-5">
    <h2 className="text-lg font-bold">Find a booking</h2>
    <form action="/scan" className="mt-3 flex gap-2">
      <input className="field" name="name" aria-label="Booking name" placeholder="Booking name"
        defaultValue={query} minLength={2} maxLength={100} required />
      <button className="btn btn-primary">Search</button>
    </form>
    {admitted !== undefined && <p className="mt-3 font-bold" role="status">
      {Number(admitted) > 0 ? `Checked in ${Number(admitted)} from this booking.` : "No remaining tickets to check in."}
    </p>}
    {query.length >= 2 && rows.length === 0 && <p className="mt-3">No confirmed bookings found.</p>}
    {rows.map((row) => <article key={row.id} className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
      <div><p className="font-bold">{row.name}</p><p className="text-xs text-muted">
        {row.event} · #{row.id} · {maskPhone(row.phone)} · {row.total} ticket(s)
      </p></div>
      {row.remaining > 0 ? <form action={admit}>
        <input type="hidden" name="id" value={row.id} /><input type="hidden" name="name" value={query} />
        <button className="btn btn-primary">Check in booking</button>
      </form> : <span className="pill pill-good">Already checked in</span>}
    </article>)}
  </section>;
}
