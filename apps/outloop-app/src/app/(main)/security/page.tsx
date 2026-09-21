'use client'

import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ShieldCheck, ShieldOff, Copy, Check, BadgeCheck, Clock, XCircle, Upload } from 'lucide-react'
import { useMFA } from '@/lib/hooks/useMFA'
import { createClient } from '@/lib/supabase/client'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useCurrentUser } from '@/lib/hooks/useAuth'
import { useMyVerification, useSubmitVerification } from '@/lib/hooks/useIdentityVerification'
import { useModules } from '@/lib/hooks/useModules'
import { QueryError } from '@/shared/components/QueryError'

type Step = 'idle' | 'enrolling' | 'confirming'

export default function TwoFactorPage() {
  const router = useRouter()
  const { verifiedFactor, loading, error, startEnroll, confirmEnroll, generateBackupCodes, unenroll } = useMFA()

  const [step, setStep] = useState<Step>('idle')
  const [factorId, setFactorId] = useState('')
  const [qrSvg, setQrSvg] = useState('')
  const [secret, setSecret] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState('')
  const [copied, setCopied] = useState(false)
  const [confirmingDisable, setConfirmingDisable] = useState(false)
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null)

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
      // La sesión recién quedó en aal2 gracias al challenge/verify de
      // arriba — es el único momento en que generar los códigos de
      // respaldo va a funcionar (ver la nota larga en la migración).
      const codes = await generateBackupCodes()
      setBackupCodes(codes)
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
            <h1 className="text-base font-semibold text-mist-050">Seguridad</h1>
            <p className="text-xs text-mist-500">Verificación en dos pasos e identidad</p>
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

        <AccountCredentialsCard />

        <IdentityVerificationCard />

        <MyDataCard />

        <ActiveSessionsCard />

        <DangerZoneCard />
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

      {backupCodes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm bg-ink-900 rounded-2xl border border-ink-700 p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-mist-050">Guarda tus códigos de respaldo</h2>
              <p className="text-sm text-mist-400 mt-1.5 leading-relaxed">
                Si pierdes el acceso a tu app autenticadora, cada uno de estos códigos te deja entrar
                UNA sola vez. Guárdalos en un lugar seguro — no los vas a volver a ver.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 bg-ink-800 rounded-xl p-3 font-mono text-sm text-mist-050">
              {backupCodes.map((c) => <span key={c}>{c}</span>)}
            </div>
            <button
              onClick={() => setBackupCodes(null)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm font-medium bg-brand-500 hover:bg-brand-600 text-ink-950 transition-colors"
            >
              Ya los guardé
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

const STATUS_META = {
  pending:  { icon: Clock,       label: 'En revisión',  color: 'text-brand-400' },
  approved: { icon: BadgeCheck,  label: 'Verificado',   color: 'text-brand-400' },
  rejected: { icon: XCircle,     label: 'Rechazada',    color: 'text-live-500' },
} as const

function IdentityVerificationCard() {
  const { userId } = useCurrentUser()
  const { isEnabled, getModule } = useModules()
  const { verification, isLoading, isError, refetch } = useMyVerification(userId)
  const submit = useSubmitVerification(userId)
  const [localError, setLocalError] = useState('')
  const [startingThirdParty, setStartingThirdParty] = useState(false)

  const handleThirdParty = async () => {
    setLocalError('')
    setStartingThirdParty(true)
    try {
      const res = await fetch('/api/identity-verification/start', { method: 'POST' })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? 'No se pudo iniciar la verificación')
      window.location.href = body.redirectUrl
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'No se pudo iniciar la verificación')
      setStartingThirdParty(false)
    }
  }

  if (!isEnabled('identity_verification')) {
    const reason = getModule('identity_verification')?.disabledReason
    if (!reason) return null
    return (
      <div className="bg-ink-900 rounded-[1.5rem] p-4 border border-ink-800">
        <p className="text-xs text-mist-500">Verificación de identidad: {reason}</p>
      </div>
    )
  }

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setLocalError('')
    submit.mutate(file, {
      onError: (err) => setLocalError(err instanceof Error ? err.message : 'No se pudo enviar la solicitud'),
    })
    e.target.value = ''
  }

  return (
    <div className="bg-ink-900 rounded-[1.5rem] p-4 border border-ink-800 space-y-3">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-full bg-brand-500/10 flex items-center justify-center shrink-0">
          <BadgeCheck className="w-4.5 h-4.5 text-brand-400" />
        </div>
        <div>
          <p className="text-sm font-semibold text-mist-050">Verificación de identidad</p>
          <p className="text-xs text-mist-500">El check azul en tu perfil — más confianza para quedar con vos.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-4">
          <div className="w-5 h-5 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : isError ? (
        <QueryError what="tu verificación" onRetry={refetch} compact />
      ) : verification && verification.status !== 'rejected' ? (
        <div className="flex items-center gap-2 bg-ink-800 rounded-xl px-3 py-2.5">
          {(() => {
            const meta = STATUS_META[verification.status]
            const Icon = meta.icon
            return (
              <>
                <Icon className={`w-4 h-4 shrink-0 ${meta.color}`} />
                <p className="text-xs text-mist-300">
                  {verification.status === 'pending'
                    ? 'Tu selfie está en revisión — normalmente toma menos de 24 horas.'
                    : '¡Tu identidad está verificada!'}
                </p>
              </>
            )
          })()}
        </div>
      ) : (
        <>
          {verification?.status === 'rejected' && (
            <div className="bg-live-500/10 border border-live-500/20 rounded-xl px-3 py-2.5">
              <p className="text-xs text-live-500 font-medium">Tu solicitud anterior no fue aprobada.</p>
              {verification.rejectionReason && (
                <p className="text-xs text-mist-400 mt-0.5">{verification.rejectionReason}</p>
              )}
            </div>
          )}
          <p className="text-xs text-mist-500">
            Subí una selfie clara de tu cara, sin lentes de sol ni filtros. La revisa una persona del equipo.
          </p>
          <label className="inline-flex">
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleFile} />
            <span className="inline-flex items-center gap-1.5 text-sm font-medium bg-ink-800 hover:bg-ink-700 text-mist-050 rounded-xl px-3.5 py-2.5 cursor-pointer transition-colors">
              {submit.isPending
                ? <span className="w-3.5 h-3.5 border-2 border-mist-050 border-t-transparent rounded-full animate-spin" />
                : <Upload className="w-3.5 h-3.5" />
              }
              {verification?.status === 'rejected' ? 'Volver a intentar' : 'Subir selfie'}
            </span>
          </label>
          {localError && <p className="text-xs text-live-500">{localError}</p>}

          <div className="flex items-center gap-2 pt-1">
            <div className="h-px flex-1 bg-ink-800" />
            <span className="text-[11px] text-mist-500">o</span>
            <div className="h-px flex-1 bg-ink-800" />
          </div>
          <button
            onClick={handleThirdParty}
            disabled={startingThirdParty}
            className="text-xs font-medium text-brand-400 hover:underline disabled:opacity-50"
          >
            {startingThirdParty ? 'Abriendo…' : 'Verificar con cédula (más rápido)'}
          </button>
        </>
      )}
    </div>
  )
}

function AccountCredentialsCard() {
  const [openSection, setOpenSection] = useState<'password' | 'email' | null>(null)

  return (
    <div className="bg-ink-900 rounded-[1.5rem] p-4 border border-ink-800 space-y-3">
      <div>
        <p className="text-sm font-semibold text-mist-050">Contraseña y correo</p>
        <p className="text-xs text-mist-500">Cambia tus credenciales de acceso.</p>
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => setOpenSection(s => s === 'password' ? null : 'password')}
          className="flex-1 text-sm font-medium bg-ink-800 hover:bg-ink-700 text-mist-050 rounded-xl px-3.5 py-2.5 transition-colors"
        >
          Cambiar contraseña
        </button>
        <button
          onClick={() => setOpenSection(s => s === 'email' ? null : 'email')}
          className="flex-1 text-sm font-medium bg-ink-800 hover:bg-ink-700 text-mist-050 rounded-xl px-3.5 py-2.5 transition-colors"
        >
          Cambiar email
        </button>
      </div>

      {openSection === 'password' && <ChangePasswordForm onDone={() => setOpenSection(null)} />}
      {openSection === 'email' && <ChangeEmailForm onDone={() => setOpenSection(null)} />}
    </div>
  )
}

function ChangePasswordForm({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (password.length < 8) { setError('Mínimo 8 caracteres'); return }
    if (password !== confirmPassword) { setError('Las contraseñas no coinciden'); return }

    setBusy(true)
    const supabase = createClient()
    const { error: updateError } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (updateError) { setError('No se pudo actualizar. Intenta de nuevo.'); return }
    setDone(true)
    setTimeout(onDone, 1500)
  }

  if (done) {
    return <p className="text-xs text-brand-400">Contraseña actualizada.</p>
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2.5 pt-1">
      <input
        type="password" placeholder="Contraseña nueva" value={password} required minLength={8}
        onChange={e => setPassword(e.target.value)}
        className="w-full px-3.5 py-2.5 rounded-xl bg-ink-800 border border-ink-700 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
      />
      <input
        type="password" placeholder="Repite la contraseña" value={confirmPassword} required
        onChange={e => setConfirmPassword(e.target.value)}
        className="w-full px-3.5 py-2.5 rounded-xl bg-ink-800 border border-ink-700 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
      />
      {error && <p className="text-xs text-live-500">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="w-full h-10 rounded-xl bg-accent-500 text-ink-950 text-sm font-semibold hover:bg-accent-400 disabled:opacity-40"
      >
        {busy ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  )
}

function ChangeEmailForm({ onDone: _onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    const supabase = createClient()
    const { error: updateError } = await supabase.auth.updateUser({ email })
    setBusy(false)
    if (updateError) { setError('No se pudo actualizar. Intenta de nuevo.'); return }
    setDone(true)
  }

  if (done) {
    return (
      <p className="text-xs text-brand-400">
        Te mandamos un link de confirmación a las dos direcciones (la vieja y la nueva) — el cambio se aplica cuando confirmes ambas.
      </p>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2.5 pt-1">
      <input
        type="email" placeholder="Nuevo email" value={email} required
        onChange={e => setEmail(e.target.value)}
        className="w-full px-3.5 py-2.5 rounded-xl bg-ink-800 border border-ink-700 text-mist-050 placeholder:text-mist-500 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
      />
      {error && <p className="text-xs text-live-500">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="w-full h-10 rounded-xl bg-accent-500 text-ink-950 text-sm font-semibold hover:bg-accent-400 disabled:opacity-40"
      >
        {busy ? 'Enviando…' : 'Enviar confirmación'}
      </button>
    </form>
  )
}

function useMyDeactivationStatus(userId: string | null | undefined) {
  return useQuery({
    queryKey: ['my-deactivation-status', userId],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('profiles')
        .select('deactivated, deactivation_reason')
        .eq('id', userId as string)
        .single()
      if (error) throw new Error(error.message)
      return data as { deactivated: boolean; deactivation_reason: string | null }
    },
    enabled: !!userId,
  })
}

function MyDataCard() {
  return (
    <div className="bg-ink-900 rounded-[1.5rem] p-4 border border-ink-800 space-y-3">
      <div>
        <p className="text-sm font-semibold text-mist-050">Tus datos</p>
        <p className="text-xs text-mist-500">
          Descargá todo lo que Outloop guarda sobre vos — perfil, planes, mensajes, amistades — en
          un archivo que podés abrir o llevarte.
        </p>
      </div>
      <a
        href="/api/my-data/export"
        className="block w-full h-10 leading-10 text-center rounded-xl bg-ink-800 hover:bg-ink-700 text-mist-050 text-sm font-medium transition-colors"
      >
        Descargar mis datos
      </a>
    </div>
  )
}

function ActiveSessionsCard() {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  // Supabase NO expone ninguna API para listar las sesiones activas de
  // un usuario — no hay forma de mostrar "tus dispositivos" sin montar
  // un sistema de tracking propio (guardar user-agent/IP en cada login
  // en una tabla nuestra). Lo que sí soporta de fábrica es cerrar
  // todas las demás sesiones, que es lo que de verdad importa en el
  // caso que motiva esta función: te robaron el teléfono y querés
  // sacarlo de tu cuenta desde otro lado.
  const handleSignOutOthers = async () => {
    setBusy(true)
    setError('')
    const supabase = createClient()
    const { error: signOutError } = await supabase.auth.signOut({ scope: 'others' })
    setBusy(false)
    if (signOutError) { setError('No se pudo cerrar las otras sesiones. Intenta de nuevo.'); return }
    setDone(true)
  }

  return (
    <div className="bg-ink-900 rounded-[1.5rem] p-4 border border-ink-800 space-y-3">
      <div>
        <p className="text-sm font-semibold text-mist-050">Sesiones activas</p>
        <p className="text-xs text-mist-500">
          Si perdiste un dispositivo o entraste desde una computadora prestada, cerrá todas las
          sesiones menos esta.
        </p>
      </div>

      {error && <p className="text-xs text-live-500">{error}</p>}
      {done ? (
        <p className="text-xs text-brand-400">
          Listo — cerramos todas las demás sesiones. Esta sigue activa.
        </p>
      ) : (
        <button
          onClick={handleSignOutOthers}
          disabled={busy}
          className="w-full h-10 rounded-xl bg-ink-800 hover:bg-ink-700 text-mist-050 text-sm font-medium disabled:opacity-40"
        >
          {busy ? 'Cerrando…' : 'Cerrar las demás sesiones'}
        </button>
      )}
    </div>
  )
}

function DangerZoneCard() {
  const { userId } = useCurrentUser()
  const router = useRouter()
  const qc = useQueryClient()
  const { data: status, isLoading } = useMyDeactivationStatus(userId)
  const [confirmingDeactivate, setConfirmingDeactivate] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleDeactivate = async () => {
    if (!userId) return
    setBusy(true)
    setError('')
    const supabase = createClient()
    const { data, error: updateError } = await supabase
      .from('profiles')
      .update({ deactivated: true })
      .eq('id', userId)
      .select('id')
    setBusy(false)
    // El trigger de Postgres puede rechazar esto con un motivo real
    // (ej. la cuenta está bajo legal_hold por un proceso en curso) —
    // mostrar "intenta de nuevo" ahí sería mandar al usuario a
    // reintentar algo que nunca va a funcionar.
    if (updateError) { setError(updateError.message); return }
    if (!data || data.length === 0) {
      setError('No se pudo desactivar la cuenta. Contacta a soporte.')
      return
    }
    await supabase.auth.signOut()
    router.push('/login')
  }

  const handleReactivate = async () => {
    if (!userId) return
    setBusy(true)
    setError('')
    const supabase = createClient()
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ deactivated: false })
      .eq('id', userId)
    setBusy(false)
    if (updateError) { setError('No se pudo reactivar. Intenta de nuevo.'); return }
    qc.invalidateQueries({ queryKey: ['my-deactivation-status', userId] })
  }

  if (isLoading || !status) return null

  return (
    <div className="bg-ink-900 rounded-[1.5rem] p-4 border border-live-500/20 space-y-3">
      <div>
        <p className="text-sm font-semibold text-mist-050">Zona de peligro</p>
        <p className="text-xs text-mist-500">
          {status.deactivated
            ? 'Tu cuenta está desactivada — nadie más puede verla ni contactarte.'
            : 'Desactivá tu cuenta cuando quieras — podés reactivarla volviendo a entrar acá.'}
        </p>
      </div>

      {error && <p className="text-xs text-live-500">{error}</p>}

      {status.deactivated ? (
        <button
          onClick={handleReactivate}
          disabled={busy}
          className="w-full h-10 rounded-xl bg-ink-800 hover:bg-ink-700 text-mist-050 text-sm font-medium disabled:opacity-40"
        >
          {busy ? 'Reactivando…' : 'Reactivar mi cuenta'}
        </button>
      ) : (
        <button
          onClick={() => setConfirmingDeactivate(true)}
          className="w-full h-10 rounded-xl border border-live-500/30 text-live-500 hover:bg-live-500/10 text-sm font-medium transition-colors"
        >
          Desactivar mi cuenta
        </button>
      )}

      {confirmingDeactivate && (
        <ConfirmDialog
          title="Desactivar tu cuenta"
          message="Nadie más va a poder verte ni contactarte hasta que vuelvas a entrar y la reactives. Tus datos no se borran."
          confirmLabel="Desactivar"
          danger
          onConfirm={() => { setConfirmingDeactivate(false); handleDeactivate() }}
          onCancel={() => setConfirmingDeactivate(false)}
        />
      )}
    </div>
  )
}
