import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App.jsx'
import AuthProvider from './app/providers/AuthProvider.jsx'
import DadosProvider from './app/providers/DadosProvider.jsx'
import ConfirmProvider from './shared/components/ConfirmProvider.jsx'
import { instalarRecargaPorChunk } from './shared/erroDeChunk.js'

// Depois de um deploy, chunk antigo que sumiu: recarrega uma vez por sessão (ver erroDeChunk.js).
instalarRecargaPorChunk()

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
