import { BrowserRouter } from 'react-router-dom'
import AppRoutes from './routes/AppRoutes.tsx'
import Footer from './shared/components/Footer.tsx'

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
      <Footer />
    </BrowserRouter>
  )
}

// App.tsx temporal
/*export default function App() {
  return <h1>Hola mundo</h1>
}*/