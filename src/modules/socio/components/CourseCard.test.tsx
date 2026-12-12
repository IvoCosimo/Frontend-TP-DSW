import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import CourseCard from './CourseCard'
import type { Course } from '../../../shared/types'
import '@testing-library/jest-dom/vitest'

const course: Course = {
  id: 10,
  course_no: 12,
  days: ['Lunes', 'Miercoles'],
  start_time: '18:00',
  end_time: '19:30',
  professor: 'Ana Pérez',
  start_date: '2026-03-01',
  finish_date: '2026-12-01',
  quota: 10,
  inscriptionsCount: 3,
  sport: { id: 1, name: 'fútbol' },
}

function renderCard(overrides: Partial<ComponentProps<typeof CourseCard>> = {}) {
  return render(
    <CourseCard
      course={course}
      isInscribed={false}
      isActing={false}
      onSubscribe={vi.fn()}
      onUnsubscribe={vi.fn()}
      {...overrides}
    />,
  )
}

describe('CourseCard', () => {
  it('muestra los datos relevantes del curso', () => {
    renderCard()

    expect(screen.getByText('Curso #12')).toBeInTheDocument()
    expect(screen.getByText(/Lunes y Miercoles de 18:00 a 19:30/)).toBeInTheDocument()
    expect(screen.getByText(/Ana Pérez/)).toBeInTheDocument()
    expect(screen.getByText('3 / 10')).toBeInTheDocument()
  })

  it('llama a onSubscribe con el curso al hacer clic en Inscribirse', async () => {
    const onSubscribe = vi.fn()
    const user = userEvent.setup()
    renderCard({ onSubscribe })

    await user.click(screen.getByRole('button', { name: 'Inscribirse' }))

    expect(onSubscribe).toHaveBeenCalledWith(course)
  })

  it('deshabilita la inscripción cuando el curso no tiene cupo', () => {
    renderCard({ course: { ...course, inscriptionsCount: 10 } })

    expect(screen.getByText('Sin cupo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Inscribirse' })).toBeDisabled()
  })

  it('muestra Salir y llama a onUnsubscribe cuando el socio ya está inscripto', async () => {
    const onUnsubscribe = vi.fn()
    const user = userEvent.setup()
    renderCard({ isInscribed: true, onUnsubscribe })

    expect(screen.getByText('Inscripto')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Salir' }))

    expect(onUnsubscribe).toHaveBeenCalledWith(course)
  })
})
