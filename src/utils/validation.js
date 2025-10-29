export function validateTextInput(input) {
  return typeof input === "string" && input.trim().length > 0;
}
 
export function validateNumberInput(input) {
  if (input === "" || input === null || input === undefined) return false;
  const num = Number(input);
  return Number.isFinite(num) && num >= 0;
}