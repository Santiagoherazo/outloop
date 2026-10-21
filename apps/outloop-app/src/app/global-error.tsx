'use client'

import { useEffect } from 'react'

/**
 * Último recurso — solo se activa si el error ocurre en el ROOT
 * layout mismo (algo que ninguno de los otros error.tsx puede
 * atrapar, porque están todos por debajo de él). Next.js exige que
 * este archivo incluya sus propios <html>/<body> porque reemplaza
 * por completo el layout raíz cuando se dispara.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[GlobalError]', error)
  }, [error])

  return (
    <html lang="es">
      <body style={{
        background: '#0a0a0f', color: '#f5f5f7', minHeight: '100vh',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', textAlign: 'center', padding: '2rem',
        fontFamily: 'system-ui, sans-serif',
      }}>
        <p style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '0.75rem' }}>!</p>
        <p style={{ fontSize: '0.9rem', fontWeight: 600 }}>Algo salió mal</p>
        <p style={{ fontSize: '0.75rem', color: '#9ca3af', marginTop: '0.5rem', maxWidth: '20rem' }}>
          Intentá recargar la app.
        </p>
        <button
          onClick={reset}
          style={{
            marginTop: '1.25rem', fontSize: '0.85rem', fontWeight: 500,
            background: '#6366f1', color: 'white', borderRadius: '999px',
            padding: '0.5rem 1.25rem', border: 'none',
          }}
        >
          Reintentar
        </button>
      </body>
    </html>
  )
}
