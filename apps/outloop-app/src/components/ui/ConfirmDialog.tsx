'use client'

interface ConfirmDialogProps {
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Reemplaza window.confirm() nativo (diálogo gris del navegador) por
 * uno con la identidad visual de la app. Mismo patrón de overlay que
 * el resto de los modales (ReportModal, NewPinForm, etc).
 */
export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-ink-900 rounded-2xl border border-ink-700 p-5 space-y-4"
      >
        <div>
          <h2 id="confirm-dialog-title" className="text-sm font-semibold text-mist-050">{title}</h2>
          <p className="text-sm text-mist-400 mt-1.5 leading-relaxed">{message}</p>
        </div>
        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-3.5 py-2 rounded-xl text-sm font-medium text-mist-300 hover:bg-ink-800 transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            className={
              danger
                ? 'px-3.5 py-2 rounded-xl text-sm font-medium bg-live-500 text-white hover:brightness-110 transition-all'
                : 'px-3.5 py-2 rounded-xl text-sm font-medium bg-brand-500 hover:bg-brand-600 text-ink-950 transition-colors'
            }
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
