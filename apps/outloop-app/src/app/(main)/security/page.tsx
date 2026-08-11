'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ShieldCheck, ShieldOff, Copy, Check } from 'lucide-react'
import { useMFA } from '@/lib/hooks/useMFA'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

type Step = 'idle' | 'enrolling' | 'confirming'

export default function TwoFactorPage() {
  const router = useRouter()
  const { verifiedFactor, loading, error, startEnroll, confirmEnroll, unenroll } = useMFA()

  const [step, setStep] = useState<Step>('idle')
  const [factorId, setFactorId] = useState('')
  const [qrSvg, setQrSvg] = useState('')
  const [secret, setSecret] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState('')
  const [copied, setCopied] = useState(false)
  const [confirmingDisable, setConfirmingDisable] = useState(false)

  const handleStart = async () => {
    setBusy(true)
    setLocalError('')
    try {
      const res = await startEnroll()
      setFactorId(res.factorId)
      setQrSvg(res.qrCodeSvg)
      setSecret(res.secret)
      setStep('enrolling')
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : 'No se pudo iniciar la configuración de 2FA')
    } finally {
      setBusy(false)
    }
  }

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setLocalError('')
    try {
      await confirmEnroll(factorId, code)
      setStep('idle')
      setCode('')
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : 'Código incorrecto')
    } finally {
      setBusy(false)
    }
  }

  const handleDisable = async () => {
    if (!verifiedFactor) return
    setBusy(true)
    try {
      await unenroll(verifiedFactor.id)
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : 'No se pudo desactivar')
    } finally {
      setBusy(false)
    }
  }

  const copySecret = () => {
    navigator.clipboard.writeText(secret)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="relative min-h-screen bg-ink-950 overflow-hidden">
      <div className="pointer-events-none absolute -z-10 -top-24 left-1/2 -translate-x-1/2 w-[32rem] h-[32rem] rounded-full bg-cyan-500/10 blur-[110px]" />

      <div className="bg-ink-900/90 backdrop-blur-md border-b border-ink-700 sticky top-0 z-10">
        <div className="flex items-center gap-3 px-4 py-3">
          <button onClick={() => router.back()} className="p-2 -ml-2 rounded-xl hover:bg-ink-800">
            <ArrowLeft className="w-5 h-5 text-mist-300" />
          </button>
          <div>
            <h1 className="text-base font-semibold text-mist-050">Verificación en dos pasos</h1>
            <p className="text-xs text-mist-500">Protege tu cuenta con un código adicional</p>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-4 max-w-md mx-auto pb-16">
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-7 h-7 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : error ? (
          <div className="bg-live-500/10 border border-live-500/20 rounded-[1.5rem] p-4">
            <p className="text-sm text-live-500">{error}</p>
            <p className="text-xs text-mist-500 mt-2">
              Si el error persiste, verifica que MFA (TOTP) esté habilitado en la configuración de
              Auth de tu proyecto de Supabase.
            </p>
          </div>
        ) : step === 'idle' ? (
          <>
            <div className="bg-ink-900/80 backdrop-blur-sm border border-ink-700 rounded-[1.75rem] p-6 text-center">
              <div className={`inline-flex items-center justify-center w-16 h-16 rounded-full mb-4 ${
                verifiedFactor ? 'bg-cyan-500/15' : 'bg-ink-800'
              }`}>
                {verifiedFactor
                  ? <ShieldCheck className="w-7 h-7 text-cyan-400" />
                  : <ShieldOff className="w-7 h-7 text-mist-500" />
                }
              </div>
              <h2 className="text-base font-bold text-mist-050">
                {verifiedFactor ? '2FA activado' : '2FA desactivado'}
              </h2>
              <p className="text-xs text-mist-500 mt-1.5 max-w-xs mx-auto">
                {verifiedFactor
                  ? 'Cada inicio de sesión pedirá un código de tu app autenticadora, además de tu contraseña.'
                  : 'Agrega una capa extra de seguridad usando una app como Google Authenticator o Authy.'}
              </p>

              {localError && <p className="text-xs text-live-500 mt-3">{localError}</p>}

              <button
                onClick={() => (verifiedFactor ? setConfirmingDisable(true) : handleStart())}
                disabled={busy}
                className={`mt-5 w-full h-11 rounded-full font-semibold text-sm transition-colors disabled:opacity-50 ${
                  verifiedFactor
                    ? 'bg-ink-800 text-live-500 hover:bg-ink-700'
                    : 'bg-accent-500 text-ink-950 hover:bg-accent-400 shadow-lg shadow-accent-500/20'
                }`}
              >
                {busy ? 'Procesando…' : verifiedFactor ? 'Desactivar 2FA' : 'Activar 2FA'}
              </button>
            </div>
          </>
        ) : step === 'enrolling' ? (
          <div className="bg-ink-900/80 backdrop-blur-sm border border-ink-700 rounded-[1.75rem] p-6">
            <h2 className="text-sm font-bold text-mist-050 mb-1">1. Escanea este código</h2>
            <p className="text-xs text-mist-500 mb-4">
              Ábrelo con Google Authenticator, Authy o cualquier app compatible con TOTP.
            </p>

            <div
              className="bg-white rounded-2xl p-4 flex items-center justify-center mb-4"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />

            <p className="text-xs text-mist-500 mb-1.5">¿No puedes escanear? Ingresa este código manualmente:</p>
            <button
              onClick={copySecret}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-ink-800 border border-ink-700 text-xs font-mono text-mist-300 mb-5"
            >
              <span className="truncate">{secret}</span>
              {copied ? <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" /> : <Copy className="w-3.5 h-3.5 text-mist-500 shrink-0" />}
            </button>

            <form onSubmit={handleConfirm} className="space-y-3">
              <div>
                <h2 className="text-sm font-bold text-mist-050 mb-1">2. Ingresa el código de 6 dígitos</h2>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={code}
                  onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full px-4 py-3 rounded-2xl bg-ink-800 border border-ink-700 text-mist-050 text-center text-lg font-mono tracking-[0.5em] placeholder:text-mist-500 focus:outline-none focus:ring-2 focus:ring-accent-500"
                />
              </div>

              {localError && <p className="text-xs text-live-500">{localError}</p>}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { setStep('idle'); setCode(''); setLocalError('') }}
                  className="flex-1 h-11 rounded-full bg-ink-800 text-mist-300 text-sm font-semibold hover:bg-ink-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy || code.length !== 6}
                  className="flex-1 h-11 rounded-full bg-accent-500 text-ink-950 text-sm font-semibold hover:bg-accent-400 disabled:opacity-40 shadow-lg shadow-accent-500/20"
                >
                  {busy ? 'Verificando…' : 'Confirmar'}
                </button>
              </div>
            </form>
          </div>
        ) : null}
      </div>

      {confirmingDisable && (
        <ConfirmDialog
          title="Desactivar verificación en dos pasos"
          message="Tu cuenta quedará protegida solo con tu contraseña."
          confirmLabel="Desactivar"
          danger
          onConfirm={() => { setConfirmingDisable(false); handleDisable() }}
          onCancel={() => setConfirmingDisable(false)}
        />
      )}
    </div>
  )
}
