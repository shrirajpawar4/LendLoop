// Display pre-checks for the tool form so errors can appear next to the field. Convex re-validates
// everything; server messages that name a field are routed back to it by `fieldForServerMessage`.

import { LIMITS } from "../convex/lib/validation";

export type ToolFieldErrors = { name?: string; description?: string };

export function checkToolFields(f: { name: string; description: string }): ToolFieldErrors {
  const errors: ToolFieldErrors = {};
  const name = f.name.trim();
  if (name.length < LIMITS.toolNameMin || name.length > LIMITS.toolNameMax) {
    errors.name =
      name.length === 0
        ? "Give your tool a name."
        : `Name must be ${LIMITS.toolNameMin}-${LIMITS.toolNameMax} characters.`;
  }
  if (f.description.trim().length > LIMITS.descriptionMax) {
    errors.description = `Description must be at most ${LIMITS.descriptionMax} characters.`;
  }
  return errors;
}

/** Which field a server validation message belongs to, or null for a form-level error. */
export function fieldForServerMessage(message: string): "name" | "description" | "photo" | null {
  if (/^name\b/i.test(message)) return "name";
  if (/^description\b/i.test(message)) return "description";
  if (/photo/i.test(message)) return "photo";
  return null;
}
