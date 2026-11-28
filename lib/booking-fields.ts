export type BookingField = {
  id: string;
  label: string;
  kind: "text" | "number" | "yes";
  required: boolean;
  perTicket?: boolean;
};

export type BookingAnswer = { label: string; value: string; ticket?: number };
export type BookingFieldConfig = string[] | Record<string, BookingField[]>;
export type OrderMetadata = Record<string, string | BookingAnswer[] | null | undefined>;

export function bookingFieldsFor(
  event: { slug: string; customFields: BookingFieldConfig },
  tier: { id: number; name: string; includesPet: boolean },
): BookingField[] {
  const saved = Array.isArray(event.customFields) ? undefined : event.customFields[String(tier.id)];
  if (saved) return saved;
  if (event.slug !== "petcom-60") return [];

  const fields: BookingField[] = [
    { id: "address", label: "Address", kind: "text", required: true },
    { id: "referral", label: "How did you hear about us?", kind: "text", required: true },
  ];
  if (tier.includesPet || /\bdog\b/i.test(tier.name.replace(/\(no dog\)/gi, ""))) {
    fields.push(
      { id: "dog-name", label: "Dog Name", kind: "text", required: true, perTicket: true },
      { id: "dog-age", label: "Dog Age (years)", kind: "number", required: true, perTicket: true },
      { id: "dog-breed", label: "Dog Breed", kind: "text", required: true, perTicket: true },
      { id: "vaccinated", label: "Is your dog fully vaccinated? (Yes)", kind: "yes", required: true, perTicket: true },
    );
  }
  return fields;
}

export function bookingInputName(field: BookingField, index: number) {
  return `booking-${field.id}-${index}`;
}
