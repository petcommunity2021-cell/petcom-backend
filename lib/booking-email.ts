import { after } from "next/server";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { customers, events, messages, orders, tickets, ticketTypes } from "@/lib/db/schema";
import { formatIstDateTime } from "@/lib/format";

function escape(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

export async function deliverBookingEmails(orderId?: number) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.PETCOM_FROM_EMAIL;
  if (!apiKey || !from) return { configured: false, sent: 0 };
  const base = new URL(process.env.PETCOM_TICKET_URL || "https://petcom-backend.vercel.app");
  if (base.protocol !== "https:") throw new Error("Ticket email URL must use HTTPS");
  const pending = await db.select({
    message: messages, order: orders, email: customers.email, name: customers.name,
    event: events.title, date: events.startsAt, venue: events.venueName, tier: ticketTypes.name,
    count: sql<number>`(select count(*)::int from tickets where order_id = ${orders.id})`,
  }).from(messages).innerJoin(tickets, eq(messages.ticketId, tickets.id))
    .innerJoin(orders, eq(tickets.orderId, orders.id))
    .innerJoin(customers, eq(orders.customerId, customers.id))
    .innerJoin(events, eq(orders.eventId, events.id))
    .innerJoin(ticketTypes, eq(tickets.ticketTypeId, ticketTypes.id))
    .where(and(eq(messages.status, "queued"), eq(orders.status, "paid"),
      inArray(messages.template, ["booking_confirmation", "guest_details"]),
      orderId === undefined ? undefined : eq(orders.id, orderId)))
    .orderBy(asc(messages.id)).limit(20);
  let sent = 0;
  for (const row of pending) {
    const recipient = row.order.utmSnapshot?.bookingEmail ?? row.email;
    const name = row.order.utmSnapshot?.bookingName ?? row.name;
    if (typeof recipient !== "string" || typeof name !== "string") continue;
    const followUp = row.message.template === "guest_details";
    const token = row.order.utmSnapshot?.guestToken;
    if (followUp && typeof token !== "string") continue;
    const url = followUp ? new URL(`/guest-details/${token}`, base).href : new URL("/", base).href;
    const subject = followUp ? `Complete your ${row.event} guest details` : `Your ${row.event} booking is confirmed`;
    const intro = followUp
      ? `Please add details for the remaining ${row.count - 1} guest(s) in your booking.`
      : "Your tickets are confirmed. At the gate, give staff the name on this booking.";
    const summary = `${row.event} · ${formatIstDateTime(row.date)} · ${row.venue} · ${row.count} × ${row.tier} · Booking #${row.order.id}`;
    const html = `<div style="background:#f6f4ee;padding:24px;font-family:Arial;color:#182c2a"><main style="max-width:520px;margin:auto;background:white;padding:28px;border-radius:16px">
      <p style="font-size:25px;font-weight:bold;color:#107b73">petcom <span style="color:#b94720">•</span></p><h1 style="font-size:23px">${escape(subject)}</h1>
      <p>Hi ${escape(name)},</p><p>${escape(intro)}</p><p style="background:#edf5f3;padding:12px">${escape(summary)}</p>
      ${followUp ? `<a style="display:inline-block;background:#107b73;color:white;padding:12px 18px;border-radius:8px;text-decoration:none" href="${escape(url)}">Complete guest details</a>` : ""}
      <p style="font-size:13px;color:#52645f">Petcom Community Events</p></main></div>`;
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST", signal: AbortSignal.timeout(5000),
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `petcom-message-${row.message.id}` },
        body: JSON.stringify({ from, to: [recipient], reply_to: "petcommunity2021@gmail.com", subject, html, text: `Hi ${name},\n\n${intro}\n${summary}\n${followUp ? url : ""}` }),
      });
      if (!response.ok) continue;
      const result = await response.json() as { id: string };
      await db.update(messages).set({ status: "sent", sentAt: new Date(), providerId: result.id })
        .where(and(eq(messages.id, row.message.id), eq(messages.status, "queued")));
      sent++;
    } catch {
      // Keep the queued message available for retry.
    }
  }
  return { configured: true, sent };
}

export function scheduleBookingEmails(orderId: number) {
  after(async () => { await deliverBookingEmails(orderId); });
}
