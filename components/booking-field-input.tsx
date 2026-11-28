"use client";

import { useState } from "react";
import { bookingChoices, bookingInputName, type BookingField } from "@/lib/booking-fields";

export function BookingFieldInput({ field, index }: { field: BookingField; index: number }) {
  const [other, setOther] = useState(false);
  const name = bookingInputName(field, index);
  const choices = bookingChoices[field.id];

  return (
    <div className="mt-3">
      <label className="label" htmlFor={name}>{field.label}</label>
      {field.kind === "yes" ? (
        <label className="flex items-center gap-2 text-sm">
          <input id={name} name={name} type="checkbox" value="Yes" required={field.required} /> Yes
        </label>
      ) : choices ? (
        <>
          <select id={name} name={name} className="field" required={field.required}
            onChange={(event) => setOther(event.target.value === "__other")}>
            <option value="">Select an option</option>
            {choices.map((choice) => <option key={choice}>{choice}</option>)}
            <option value="__other">Other</option>
          </select>
          {other && <input className="field mt-2" name={`${name}-other`} aria-label={`Other: ${field.label}`} required maxLength={500} />}
        </>
      ) : (
        <input id={name} name={name} className="field" required={field.required}
          type={field.kind} maxLength={500} min={field.kind === "number" ? 0 : undefined}
          step={field.kind === "number" ? "any" : undefined} />
      )}
    </div>
  );
}
