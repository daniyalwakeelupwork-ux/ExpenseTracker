export const PAYMENT_METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "CREDIT_CARD", label: "Credit card" },
  { value: "DEBIT_CARD", label: "Debit card" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "DIGITAL_WALLET", label: "Digital wallet" },
  { value: "OTHER", label: "Other" },
] as const;

export type PaymentMethodValue = (typeof PAYMENT_METHODS)[number]["value"];

export function paymentMethodLabel(value: string) {
  return PAYMENT_METHODS.find((m) => m.value === value)?.label ?? value;
}

/** Shared categories every user starts with. Colours are identity swatches, not chart series. */
export const DEFAULT_CATEGORIES = [
  { name: "Food", color: "#c2410c" },
  { name: "Transportation", color: "#1d4ed8" },
  { name: "Shopping", color: "#be185d" },
  { name: "Housing", color: "#7c2d12" },
  { name: "Utilities", color: "#0e7490" },
  { name: "Healthcare", color: "#b91c1c" },
  { name: "Education", color: "#4338ca" },
  { name: "Entertainment", color: "#7e22ce" },
  { name: "Travel", color: "#0f766e" },
  { name: "Personal Care", color: "#a16207" },
  { name: "Other", color: "#57534e" },
] as const;
