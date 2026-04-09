/** Regex pratica per formato email (allineata a controlli lato client comuni). */
export const EMAIL_FORMAT_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

export function isValidEmailFormat(value: string): boolean {
  const s = value.trim();
  if (!s) return false;
  return EMAIL_FORMAT_REGEX.test(s);
}

/** Email opzionale: stringa vuota = valida; altrimenti formato. */
export function isValidOptionalEmail(value: string): boolean {
  const s = value.trim();
  if (!s) return true;
  return isValidEmailFormat(s);
}

export const EMAIL_HINT = 'Inserisci un indirizzo email valido (es. nome@dominio.it)';

/** Parse importo € da input (virgola o punto decimale). */
export function parseEuroInput(s: string): number {
  const t = String(s).trim();
  if (!t) return 0;
  return parseFloat(t.replace(',', '.')) || 0;
}

/**
 * True se l'importo lordo supera il budget della posizione (% sul totale progetto).
 * Allineato al controllo in creazione progetto (tolleranza 1 centesimo).
 */
export function isGrossOverPositionBudget(
  grossEuroStr: string,
  projectTotal: number,
  positionPercentage: number
): boolean {
  const gross = parseEuroInput(grossEuroStr);
  if (gross <= 0) return false;
  if (projectTotal <= 0) return true;
  const maxGross = (projectTotal * positionPercentage) / 100;
  return gross - maxGross > 0.01;
}
