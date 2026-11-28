"use server";

import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { bookingFieldsFor, type BookingField } from "@/lib/booking-fields";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { events, ticketTypes } from "@/lib/db/schema";
import { writeAudit } from "@/lib/domain/audit";

export async function saveBookingField(form: FormData) {
  const owner = await requireRole(["owner"]);
  const eventId = Number(form.get("eventId"));
  const tierId = Number(form.get("tierId"));
  if (!Number.isSafeInteger(eventId) || eventId < 1 ||
      !Number.isSafeInteger(tierId) || tierId < 1) redirect("/admin/events");
  const page = `/admin/events/${eventId}/fields`;
  const id = String(form.get("fieldId") ?? "");
  const operation = form.get("operation");
  const label = String(form.get("label") ?? "").trim();
  const kind = form.get("kind");
  const field: BookingField | undefined =
    label && label.length <= 100 && (kind === "text" || kind === "number" || kind === "yes")
      ? { id: id || randomUUID(), label, kind, required: form.has("required"), perTicket: form.has("perTicket") }
      : undefined;

  try {
    await db.transaction(async (tx) => {
      const [event] = await tx.select().from(events).where(eq(events.id, eventId)).for("update");
      const [tier] = await tx.select().from(ticketTypes)
        .where(and(eq(ticketTypes.id, tierId), eq(ticketTypes.eventId, eventId)));
      if (!event || !tier) throw new Error("Missing event or tier");
      const saved = Array.isArray(event.customFields) ? {} : event.customFields;
      if (operation === "availability") {
        const status = form.get("availability");
        if (status !== "available" && status !== "filling-fast" && status !== "sold-out") throw new Error("Invalid availability");
        await tx.update(events).set({ customFields: { ...saved, [`availability:${tierId}`]: status },
          updatedAt: new Date() }).where(eq(events.id, eventId));
        return;
      }
      const before = bookingFieldsFor(event, tier);
      if (id && !before.some((entry) => entry.id === id)) throw new Error("Field no longer exists");
      let after: BookingField[];
      if (operation === "delete" && id) {
        after = before.filter((entry) => entry.id !== id);
      } else if (operation === "save" && field) {
        if (!id && before.length >= 20) throw new Error("Too many fields");
        after = id ? before.map((entry) => entry.id === id ? field : entry) : [...before, field];
      } else {
        throw new Error("Invalid field change");
      }
      await tx.update(events).set({
        customFields: { ...saved, [tierId]: after },
        updatedAt: new Date(),
      }).where(eq(events.id, eventId));
      await writeAudit(tx, {
        staffId: owner.staffId,
        action: "event.booking_fields_updated",
        entity: "events",
        entityId: eventId,
        before: { tierId, fields: before },
        after: { tierId, fields: after },
      });
    });
  } catch {
    redirect(`${page}?error=1`);
  }
  redirect(`${page}?saved=1`);
}
