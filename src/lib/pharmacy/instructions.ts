const MAX_INSTRUCTIONS_LENGTH = 500;
const exclusiveChoices = [
  ["Before food", "With food", "After food"],
  ["Form: tablet", "Form: capsule", "Form: liquid"],
  ["By mouth", "Apply to skin"],
];

export function appendPrescriptionInstruction(
  current: string,
  addition: string
): { success: true; value: string } | { success: false; error: string } {
  const existing = current.trim();
  const phrase = addition.trim();
  const parts = existing.split(";").map((part) => part.trim().toLowerCase());
  if (parts.includes(phrase.toLowerCase())) {
    return { success: false, error: "That instruction is already present. Review the instructions below." };
  }
  const choices = exclusiveChoices.find((group) => group.includes(phrase));
  if (choices?.some((choice) => parts.includes(choice.toLowerCase()))) {
    return {
      success: false,
      error: "A different choice is already in the instructions. Edit it before adding another.",
    };
  }
  const value = existing ? `${existing}; ${phrase}` : phrase;
  if (value.length > MAX_INSTRUCTIONS_LENGTH) {
    return { success: false, error: "Instructions would exceed 500 characters. Edit them before adding another." };
  }
  return { success: true, value };
}
