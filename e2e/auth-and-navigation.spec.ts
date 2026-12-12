import { test, expect, type Page } from '@playwright/test'

const socio = {
  id: 2,
  name: 'Socio',
  surname: 'Prueba',
  email: 'socio@example.com',
  doc: '12345678',
  birth_date: '1990-01-01',
  type_user: 'Socio',
}

const course = {
  id: 1,
  course_no: 1,
  days: ['Lunes'],
  start_time: '18:00',
  end_time: '19:30',
  professor: 'Ana Pérez',
  start_date: '2026-03-01',
  finish_date: '2026-12-01',
  quota: 10,
  inscriptionsCount: 2,
  sport: { id: 1, name: 'Fútbol' },
}

function json(body: unknown, status = 200) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }
}

async function mockSuccessfulLogin(page: Page) {
  await page.route('**/api/clients/login', (route) =>
    route.fulfill(json({ message: 'ok', data: { client: socio, token: 'fake-jwt' } })),
  )
}

async function loginAsSocio(page: Page) {
  await mockSuccessfulLogin(page)
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(socio.email)
  await page.getByLabel('Contraseña', { exact: true }).fill('secreta')
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(page).toHaveURL(/\/socio$/)
}

test.describe('Autenticación y navegación por roles', () => {
  test('redirige al login cuando se accede a una ruta privada sin sesión', async ({ page }) => {
    await page.goto('/socio/courses')

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible()
  })

  test('muestra un error amigable con credenciales inválidas', async ({ page }) => {
    await page.route('**/api/clients/login', (route) =>
      route.fulfill(json({ message: 'Credenciales inválidas' }, 401)),
    )

    await page.goto('/login')
    await page.getByLabel('Email', { exact: true }).fill(socio.email)
    await page.getByLabel('Contraseña', { exact: true }).fill('incorrecta')
    await page.getByRole('button', { name: 'Ingresar' }).click()

    await expect(page.getByText('Credenciales inválidas')).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('login exitoso como Socio y acceso a cursos', async ({ page }) => {
    await mockSuccessfulLogin(page)
    await page.route('**/api/courses', (route) =>
      route.fulfill(json({ message: 'ok', data: [course] })),
    )
    await page.route('**/api/inscriptions*', (route) =>
      route.fulfill(json({ message: 'ok', data: [] })),
    )
    await page.route('**/api/sports', (route) =>
      route.fulfill(json({ message: 'ok', data: [] })),
    )

    await page.goto('/login')
    await page.getByLabel('Email', { exact: true }).fill(socio.email)
    await page.getByLabel('Contraseña', { exact: true }).fill('secreta')
    await page.getByRole('button', { name: 'Ingresar' }).click()

    await expect(page).toHaveURL(/\/socio$/)
    await expect(page.getByRole('heading', { name: `Hola, ${socio.name}` })).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBe('fake-jwt')

    await page.getByRole('button', { name: 'Ver cursos' }).click()

    await expect(page).toHaveURL(/\/socio\/courses$/)
    await expect(page.getByText('Cursos disponibles')).toBeVisible()
    await expect(page.getByText('Curso #1')).toBeVisible()
  })

  test('un Socio no puede acceder a una ruta de Admin', async ({ page }) => {
    await loginAsSocio(page)

    await page.goto('/admin/prices')

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible()
  })
})
