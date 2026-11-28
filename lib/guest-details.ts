import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, type Tx } from "@/lib/db/client";
import { events, orders, tickets, ticketTypes } from "@/lib/db/schema";
import type { BookingField } from "@/lib/booking-fields";

export const guestNameField: BookingField = { id: "guest-name", label: "Human Name", kind: "text", required: true };

export async function guestBooking(token: string, connection: typeof db | Tx = db) {
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) return null;
  const [row] = await connection.select({
    order: orders, event: events.title, startsAt: events.startsAt, venue: events.venueName,
    tier: ticketTypes.name,
  }).from(orders).innerJoin(events, eq(events.id, orders.eventId))
    .innerJoin(tickets, eq(tickets.orderId, orders.id))
    .innerJoin(ticketTypes, eq(ticketTypes.id, tickets.ticketTypeId))
    .where(and(sql`${orders.utmSnapshot}->>'guestToken' = ${token}`, inArray(orders.status, ["paid", "partially_refunded"]))).limit(1);
  if (!row) return null;
  const entries = await connection.select({ id: tickets.id, token: tickets.qrToken, status: tickets.status })
    .from(tickets).where(eq(tickets.orderId, row.order.id)).orderBy(asc(tickets.id));
  const snapshot = row.order.utmSnapshot;
  const fields: BookingField[] = [guestNameField,
    { id: "guest-mobile", label: "Mobile Number", kind: "text", required: true },
    { id: "guest-email", label: "Email", kind: "text", required: true },
    { id: "guest-address", label: "Address", kind: "text", required: true },
  ];
  if (typeof snapshot?.guestFields === "string") fields.push(...JSON.parse(snapshot.guestFields) as BookingField[]);
  return { ...row, fields, entries, remaining: entries.slice(1).flatMap((entry, i) =>
    entry.status === "valid" || entry.status === "checked_in" ? [i + 1] : []) };
}
