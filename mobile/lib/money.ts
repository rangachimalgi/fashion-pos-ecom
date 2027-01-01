export function formatPrice(value: number): string {
  return `₹${Math.round(Number(value) || 0).toLocaleString("en-IN")}`;
}
