export type TypeUser = 'Admin' | 'Socio'

export const WEEKDAYS = [
  'Lunes',
  'Martes',
  'Miercoles',
  'Jueves',
  'Viernes',
  'Sabado',
  'Domingo',
] as const

export type Weekday = (typeof WEEKDAYS)[number]

export interface Client {
  id: number
  name: string
  surname: string
  email: string
  doc: string
  birth_date: string
  type_user: TypeUser
  phone?: string
  address?: string
}

/*export interface currentPrice{
  id: number
  value: number
  modification_date: string
}*/

export interface Sport {
  id: number
  name: string
  currentPrice?: Price | null
}

export interface Price {
  id: number
  value: number
  modification_date: string
  sport: Sport //number tambien??
}

export interface BaseQuota {
  id: number
  value: number
  creation_date: string
}

export interface Course {
  id: number
  course_no: number
  days: Weekday[]
  start_time: string // "HH:MM"
  end_time: string // "HH:MM"
  professor: string
  start_date: string
  finish_date: string
  quota: number
  sport?: Sport
  inscriptionsCount: number
}

export interface CoursePayload {
  course_no: number
  days: Weekday[]
  start_time: string
  end_time: string
  professor: string
  start_date: string
  finish_date: string
  quota: number
  sport: number
}

export interface Inscription {
  course: Course
  client: Client
  insc_date?: string
}

export interface FeeDetail {
  concept: string
  amount: number
}

export interface FeeGenerationResult {
  clientId: number
  status: 'created' | 'skipped'
  reason?: string
}

export interface Fee {
  id: number
  client: Client | number
  period: string
  base_amount: number
  courses_amount: number
  total: number
  paid: boolean
  generated_at?: string
  paid_at?: string | null
  payment_id?: string | null
  payment_status?: string | null
  payment_preference_id?: string | null
  details?: FeeDetail[] | null
}

export interface CheckoutPreference {
  preferenceId: string | null
  initPoint: string
}

export interface ApiResponse<T> {
  message: string
  data: T
}