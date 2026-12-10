/**
 * Convierte un texto a Capitalize (cada palabra con su primera letra en mayúscula y el resto en minúscula).
 * Ejemplo: "juan carlos" -> "Juan Carlos", "PEREZ" -> "Perez"
 */
export function capitalize(str: string): string {
  if (!str) return ''
  return str
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export function formatCurrency(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return value.toLocaleString('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 2,
  })
}

export function formatPeriod(period: string): string {
  if (!period) return '—'
  const [year, month] = period.split('-')
  if (!year || !month) return period
  return `${month}/${year}`
}

export function formatSchedule(days: string[], startTime: string, endTime: string): string {
  if (!days || days.length === 0) return '—'
  return `${days.join(' y ')} de ${startTime} a ${endTime}`
}

export function formatDate(dateString?: string | null, fallback = '—'): string {
  if (!dateString) return fallback
  const parts = dateString.split('T')[0].split('-')
  if (parts.length === 3) {
    const [year, month, day] = parts
    return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`
  }
  const date = new Date(dateString)
  return isNaN(date.getTime()) ? dateString : date.toLocaleDateString('es-AR')
}
