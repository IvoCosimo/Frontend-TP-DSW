import { Routes, Route, Navigate } from 'react-router-dom'
import LoginPage from '../modules/auth/LoginPage'
import RegisterPage from '../modules/auth/RegisterPage'
import ProtectedRoute from './ProtectedRoute'
import MenuAdmin from '../modules/menu/MenuAdmin.tsx'
import MenuSocio from '../modules/menu/MenuSocio.tsx'
import ProfileSocio from '../modules/socio/ProfileSocio.tsx'
import SportsSocio from '../modules/socio/SportsSocio.tsx'
import CoursesSocio from '../modules/socio/CoursesSocio.tsx'
import InscriptionsSocio from '../modules/socio/InscriptionsSocio.tsx'
import FeesSocio from '../modules/socio/FeesSocio.tsx'
import ListaClientes from '../modules/admin/ListaClientes.tsx'
import SportsAdmin from '../modules/admin/SportsAdmin.tsx'
import PricesAdmin from '../modules/admin/PricesAdmin.tsx'
import CoursesAdmin from '../modules/admin/CoursesAdmin.tsx'
import FeesAdmin from '../modules/admin/FeesAdmin.tsx'
import InscriptionsAdmin from '../modules/admin/InscriptionsAdmin.tsx'

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<ProtectedRoute allowedRoles={['Socio']} />}>
        <Route path="/socio" element={<MenuSocio />} />
        <Route path="/socio/profile" element={<ProfileSocio />} />
        <Route path="/socio/sports" element={<SportsSocio />} />
        <Route path="/socio/courses" element={<CoursesSocio />} />
        <Route path="/socio/inscriptions" element={<InscriptionsSocio />} />
        <Route path="/socio/fees" element={<FeesSocio />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['Admin']} />}>
        <Route path="/admin" element={<MenuAdmin />} />
        <Route path="/admin/clients" element={<ListaClientes />} />
        <Route path="/admin/sports" element={<SportsAdmin />} />
        <Route path="/admin/prices" element={<PricesAdmin />} />
        <Route path="/admin/courses" element={<CoursesAdmin />} />
        <Route path="/admin/fees" element={<FeesAdmin />} />
        <Route path="/admin/inscriptions" element={<InscriptionsAdmin />} />
      </Route>

      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}