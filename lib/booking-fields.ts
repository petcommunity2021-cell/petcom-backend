export type BookingField = {
  id: string;
  label: string;
  kind: "text" | "number" | "yes";
  required: boolean;
  perTicket?: boolean;
};

export type BookingAnswer = { label: string; value: string; ticket?: number };
export type BookingFieldConfig = string[] | Record<string, BookingField[] | TicketAvailability>;
export type OrderMetadata = Record<string, string | BookingAnswer[] | null | undefined>;

export function bookingFieldsFor(
  event: { slug: string; customFields: BookingFieldConfig },
  tier: { id: number; name: string; includesPet: boolean },
): BookingField[] {
  const saved = Array.isArray(event.customFields) ? undefined : event.customFields[String(tier.id)];
  if (Array.isArray(saved)) return saved;
  if (event.slug !== "petcom-60") return [];

  const fields: BookingField[] = [
    { id: "address", label: "Address", kind: "text", required: true },
    { id: "referral", label: "How did you hear about us?", kind: "text", required: true },
  ];
  if (tier.includesPet || /\bdog\b/i.test(tier.name.replace(/\(no dog\)/gi, ""))) {
    fields.push(
      { id: "dog-name", label: "Dog Name", kind: "text", required: true, perTicket: true },
      { id: "dog-age", label: "Dog Age (years)", kind: "text", required: true, perTicket: true },
      { id: "dog-breed", label: "Dog Breed", kind: "text", required: true, perTicket: true },
      { id: "vaccinated", label: "Is your dog fully vaccinated? (Yes)", kind: "yes", required: true, perTicket: true },
    );
  }
  return fields;
}

export function bookingInputName(field: BookingField, index: number) {
  return `booking-${field.id}-${index}`;
}

export type TicketAvailability = "available" | "filling-fast" | "sold-out";

export function ticketAvailability(config: BookingFieldConfig, tierId: number): TicketAvailability {
  const value = Array.isArray(config) ? undefined : config[`availability:${tierId}`];
  return value === "sold-out" || value === "filling-fast" ? value : "available";
}

export const bookingChoices: Record<string, string[]> = {
  "dog-breed": ["Golden Retriever","Labrador","Shih Tzu","Beagle","German Shepherd","Pug","Indie","Lhasa Apso","Husky","Pomeranian","American Bully","Rottweiler","French Bulldog","Cocker Spaniel","Boxer","Maltese","Pitbull","Great Dane","Indian Spitz","Chow Chow","Himalayan Mastiff","Poodle","Pitbull Terrier","St. Bernard","American Cocker Spaniel","Dachshund","Doberman","Dalmatian","Chihuahua","Yorkshire Terrier","Bullmastiff","Tibetan Mastiff","Akita","Samoyed"],
  "dog-age": Array.from({ length: 31 }, (_, age) => String(age)),
  referral: ["Instagram", "Facebook", "WhatsApp", "Google", "Friend or family", "Petcom website", "Previous Petcom event", "Poster or flyer", "Other social media"],
};

export function readBookingAnswer(form: FormData | undefined, field: BookingField, index: number) {
  const name = bookingInputName(field, index);
  const selected = String(form?.get(name) ?? "").trim();
  const choices = bookingChoices[field.id];
  if (choices && selected === "__other") return String(form?.get(`${name}-other`) ?? "").trim();
  if (choices && selected && !choices.includes(selected)) return "";
  return selected;
}

export const desiRegistrationUrl = "https://forms.gle/9RjLZ2WcRv8p6ua8A";

export function requiresDesiRegistration(tier: { name: string; pricePaise: number }) {
  return tier.pricePaise === 0 && /\b(?:desi|indie)\b/i.test(tier.name);
}
