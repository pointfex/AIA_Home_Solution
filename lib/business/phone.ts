/** @purpose Normalise a typed phone fragment so "+880 1711-000000", "01711000000" and "1711" all match the same stored number. */
export function phoneSearchDigits(input: string): string {
  const digits = input.replace(/\D/g, "").replace(/^(?:880)?0?/, "");
  return digits.length >= 3 ? digits.slice(-10) : "";
}
