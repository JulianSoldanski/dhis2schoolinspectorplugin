export function validateTextInput(input) {
  return typeof input === "string" && input.trim().length > 0;
}
 
export function validateNumberInput(input) {
  if (input === "" || input === null || input === undefined) return false;
  const num = Number(input);
  return Number.isFinite(num) && num >= 0;
}
export function validateDateInput(dateString) {
  if (!dateString || typeof dateString !== "string") return false
 
  // ✅ match YYYY-MM-DD pattern
  const regex = /^\d{4}-\d{2}-\d{2}$/
  if (!regex.test(dateString)) return false
 
  // ✅ ensure valid date
  const date = new Date(dateString)
  if (isNaN(date.getTime())) return false
 
  // ✅ ensure not in the past
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const selected = new Date(dateString)
 
  return selected >= today
}