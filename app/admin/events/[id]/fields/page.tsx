import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/staff-shell";
import { requireStaff } from "@/lib/auth/guard";
import { bookingFieldsFor, ticketAvailability, type BookingField } from "@/lib/booking-fields";
import { db } from "@/lib/db/client";
import { events, ticketTypes } from "@/lib/db/schema";
import { saveBookingField } from "./save";

export const dynamic = "force-dynamic";

function FieldEditor({ eventId, tierId, field }: {
  eventId: number;
  tierId: number;
  field?: BookingField;
}) {
  return (
    <form action={saveBookingField} className="grid gap-2 border-t border-line py-3 sm:grid-cols-2">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="tierId" value={tierId} />
      <input type="hidden" name="fieldId" value={field?.id ?? ""} />
      <label className="label sm:col-span-2">
        Field label
        <input className="field" name="label" defaultValue={field?.label} maxLength={100} required />
      </label>
      <label className="label">
        Answer type
        <select className="field" name="kind" defaultValue={field?.kind ?? "text"}>
          <option value="text">Text</option>
          <option value="number">Number</option>
          <option value="yes">Yes confirmation</option>
        </select>
      </label>
      <div className="flex flex-col gap-1 text-sm">
        <label><input name="required" type="checkbox" defaultChecked={field?.required ?? true} /> Required</label>
        <label><input name="perTicket" type="checkbox" defaultChecked={field?.perTicket ?? false} /> Ask for each ticket</label>
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn btn-primary" name="operation" value="save">
          {field ? "Save changes" : "Add field"}
        </button>
        {field && <button className="btn btn-ghost" name="operation" value="delete" formNoValidate>Delete field</button>}
      </div>
    </form>
  );
}

export default async function BookingFieldsPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const owner = await requireStaff(["owner"]);
  const eventId = Number((await params).id);
  if (!Number.isSafeInteger(eventId) || eventId < 1) notFound();
  const [event] = await db.select().from(events).where(eq(events.id, eventId));
  if (!event) notFound();
  const tiers = await db.select().from(ticketTypes).where(eq(ticketTypes.eventId, eventId));
  const { saved, error } = await searchParams;

  return (
    <StaffShell session={owner} active="/admin/events">
      <Link href="/admin/events" className="text-sm underline">Back to events</Link>
      <h1 className="mt-2 text-2xl font-bold">{event.title} booking fields</h1>
      <p className="mt-1 text-sm text-ink-soft">Name, mobile number and email are required for every online booking. Changes to other fields apply to new orders.</p>
      {saved && <p role="status" className="mt-2 text-sm text-good">Booking fields saved.</p>}
      {error && <p role="alert" className="mt-2 text-sm text-bad">The change could not be saved. Refresh and check the field details.</p>}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {tiers.map((tier) => (
          <section key={tier.id} className="card p-4">
            <h2 className="mb-3 font-bold">{tier.name}</h2>
            <form action={saveBookingField} className="mb-3 flex items-end gap-2">
              <input type="hidden" name="eventId" value={event.id} />
              <input type="hidden" name="tierId" value={tier.id} />
              <label className="label flex-1">Ticket availability
                <select name="availability" className="field" defaultValue={ticketAvailability(event.customFields, tier.id)}>
                  <option value="available">Available</option>
                  <option value="filling-fast">Filling fast</option>
                  <option value="sold-out">Sold out</option>
                </select>
              </label>
              <button className="btn btn-primary" name="operation" value="availability">Save status</button>
            </form>
            {bookingFieldsFor(event, tier).map((field) => (
              <FieldEditor key={field.id} eventId={event.id} tierId={tier.id} field={field} />
            ))}
            <FieldEditor eventId={event.id} tierId={tier.id} />
          </section>
        ))}
      </div>
    </StaffShell>
  );
}
