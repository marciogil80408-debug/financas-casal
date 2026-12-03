import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App.jsx'
import AuthProvider from './app/providers/AuthProvider.jsx'
import DadosProvider from './app/providers/DadosProvider.jsx'
import ConfirmProvider from './shared/components/ConfirmProvider.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ConfirmProvider>
      <AuthProvider>
        <DadosProvider>
          <App />
        </DadosProvider>
      </AuthProvider>
    </ConfirmProvider>
  </StrictMode>,
)
