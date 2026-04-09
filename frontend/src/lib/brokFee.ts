/**
 * Calcolo fee brøk (stesso algoritmo del backend).
 * amount: importo lordo in euro
 */
export function calcBrokFee(amount: number): number {
  if (amount < 5000) return amount * 0.015;
  if (amount <= 50000) return amount * 0.012;
  return amount * 0.01;
}
