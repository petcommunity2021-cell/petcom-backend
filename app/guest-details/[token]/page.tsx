import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { BookingFieldInput } from "@/components/booking-field-input";
import { readBookingAnswer, type BookingAnswer } from "@/lib/booking-fields";
import { guestBooking } from "@/lib/guest-details";
import { db } from "@/lib/db/client";
import { orders } from "@/lib/db/schema";
import { normalisePhone } from "@/lib/format";
import { Wordmark } from "@/components/chrome";

export const dynamic = "force-dynamic";
export const metadata = { title: "Complete guest details · Petcom", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

async function save(token: string, form: FormData) {
  "use server";
  const path = `/guest-details/${token}`;
  const saved = await db.transaction(async (tx) => {
    const booking = await guestBooking(token, tx);
    if (!booking?.remaining.length) return false;
    const [order] = await tx.select().from(orders).where(eq(orders.id, booking.order.id)).for("update");
    if (!order || !["paid", "partially_refunded"].includes(order.status)) return false;
    if (order.utmSnapshot?.guestDetailsComplete === "yes") return true;
    const answers: BookingAnswer[] = [];
    for (const index of booking.remaining) {
      for (const field of booking.fields) {
        let value = readBookingAnswer(form, field, index);
        if (!value && !field.required) continue;
        if (!value || value.length > 500 || (field.kind === "yes" && value !== "Yes") ||
            (field.kind === "number" && (!Number.isFinite(Number(value)) || Number(value) < 0))) return false;
        if (field.id === "guest-email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return false;
        if (field.id === "guest-mobile") {
          try { value = normalisePhone(value); } catch { return false; }
        }
        answers.push({ label: field.label, value, ticket: index + 1 });
      }
    }
    const previous = order.utmSnapshot?.bookingAnswers;
    await tx.update(orders).set({ utmSnapshot: { ...order.utmSnapshot,
      guestDetailsComplete: "yes", bookingAnswers: [...(Array.isArray(previous) ? previous : []), ...answers],
    }, updatedAt: new Date() }).where(eq(orders.id, order.id));
    return true;
  });
  redirect(saved ? path : `${path}?error=1`);
}

export default async function GuestDetails({ params, searchParams }: {
  params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const { token } = await params;
  const booking = await guestBooking(token);
  if (!booking?.remaining.length) notFound();
  const { error } = await searchParams;
  return <main className="mx-auto max-w-xl px-4 py-10">
    <Wordmark />
    <h1 className="mt-4 text-2xl font-bold">Complete your guest details</h1>
    <p className="mt-2 text-ink-soft">{booking.event} · {booking.tier}</p>
    {booking.order.utmSnapshot?.guestDetailsComplete === "yes" ? (
      <p role="status" className="card mt-4 p-4">Thanks. Your guest details have been saved.</p>
    ) : <form action={save.bind(null, token)}>
      <p className="mt-2 text-sm">Add details for the {booking.remaining.length} remaining guest(s) in your booking.</p>
      {booking.remaining.map((index) => <fieldset key={index} className="card mt-4 p-4">
        <legend className="font-bold">Guest {index + 1}{booking.fields.some((field) => field.id === "dog-name") ? ` + Dog ${index + 1}` : ""}</legend>
        {booking.fields.map((field) => <BookingFieldInput key={field.id} field={field} index={index} />)}
      </fieldset>)}
      {error && <p role="alert" className="mt-3 text-red-700">Check all required answers and try again.</p>}
      <button className="btn btn-primary mt-4">Save guest details</button>
    </form>}
  </main>;
}
