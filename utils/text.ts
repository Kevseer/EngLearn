/**
 * Locale-safe metin yardımcı fonksiyonları.
 *
 * Türkçe sistem diline sahip cihazlarda (tr-TR) standart `.toUpperCase()` veya
 * React Native `textTransform: 'uppercase'` kullanımı İngilizce "i" harfini "İ"
 * olarak büyütür (örn: "Fill in the blank" -> "FİLL İN THE BLANK").
 * Tersine, Türkçe metinlerde standart `.toUpperCase()` "i" harfini "I" yapar ("izin" -> "Izin").
 */

export function toEnUpper(text: string): string {
  return text ? text.toLocaleUpperCase('en-US') : '';
}

export function toEnLower(text: string): string {
  return text ? text.toLocaleLowerCase('en-US') : '';
}

export function toTrUpper(text: string): string {
  return text ? text.toLocaleUpperCase('tr-TR') : '';
}

export function capitalizeTr(text: string): string {
  if (!text) return '';
  const trimmed = text.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toLocaleUpperCase('tr-TR') + trimmed.slice(1);
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
