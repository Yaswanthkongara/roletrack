import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import { App } from './AuthApp.jsx'
import { initializeTheme } from './theme.js'
import './styles.css'
import './auth.css'

initializeTheme()
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
