'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  DollarSign, Plus, Pencil, Trash2, ToggleLeft, ToggleRight, Users, Building2, Search, X, BadgeCheck,
} from 'lucide-react'
import { Badge, Button, Spinner, EmptyState, Modal, Input, cn } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabasePlanRepository } from '@/modules/billing/infrastructure/SupabasePlanRepository'
import { SupabaseSubscriptionRepository } from '@/modules/billing/infrastructure/SupabaseSubscriptionRepository'
import { SupabaseUserRepository } from '@/modules/users/infrastructure/SupabaseUserRepository'
import { SupabaseVenueRepository } from '@/modules/venues/infrastructure/SupabaseVenueRepository'
import {
  ListPlans, CreatePlan, UpdatePlan, TogglePlanActive, DeletePlan,
  ListSubscriptions, AssignSubscription, UpdateSubscriptionStatus, CancelSubscription,
} from '@/modules/billing/application'
import { ListUsers } from '@/modules/users/application'
import { ListVenues } from '@/modules/venues/application'
import type { Plan, PlanAudience, BillingPeriod, Subscription, SubscriptionStatus } from '@outloop/domain'

function useDeps() {
  const supabase = createClient()
  const planRepo = new SupabasePlanRepository(supabase)
  const subRepo = new SupabaseSubscriptionRepository(supabase)
  const userRepo = new SupabaseUserRepository(supabase)
  const venueRepo = new SupabaseVenueRepository(supabase)
  return {
    listPlans: new ListPlans(planRepo),
    createPlan: new CreatePlan(planRepo),
    updatePlan: new UpdatePlan(planRepo),
    togglePlanActive: new TogglePlanActive(planRepo),
    deletePlan: new DeletePlan(planRepo),
    listSubscriptions: new ListSubscriptions(subRepo),
    assignSubscription: new AssignSubscription(subRepo, planRepo),
    updateSubscriptionStatus: new UpdateSubscriptionStatus(subRepo),
    cancelSubscription: new CancelSubscription(subRepo),
    listUsers: new ListUsers(userRepo),
    listVenues: new ListVenues(venueRepo),
  }
}

const money = (cents: number, currency: string) =>
  cents === 0 ? 'Gratis' : new Intl.NumberFormat('es-CO', { style: 'currency', currency, maximumFractionDigits: 0 }).format(cents / 100)

const periodLabel: Record<BillingPeriod, string> = { monthly: '/ mes', yearly: '/ año', one_time: 'pago único' }

const statusVariant: Record<SubscriptionStatus, 'success' | 'warning' | 'danger' | 'default'> = {
  active: 'success', trialing: 'default', past_due: 'warning', canceled: 'danger', expired: 'danger',
}
const statusLabel: Record<SubscriptionStatus, string> = {
  active: 'Activa', trialing: 'Prueba', past_due: 'Pago pendiente', canceled: 'Cancelada', expired: 'Expirada',
}

type PlanFormState = {
  key: string; audience: PlanAudience; name: string; description: string
  priceCents: string; currency: string; billingPeriod: BillingPeriod
  tier: string; commissionPct: string; features: string; active: boolean
}

const emptyPlanForm: PlanFormState = {
  key: '', audience: 'user', name: '', description: '',
  priceCents: '0', currency: 'COP', billingPeriod: 'monthly',
  tier: '', commissionPct: '', features: '', active: true,
}

export default function BillingPage() {
  const deps = useDeps()
  const qc = useQueryClient()
  const [tab, setTab] = useState<'plans' | 'subscriptions'>('plans')

  // ── Planes ──
  const [audienceFilter, setAudienceFilter] = useState<PlanAudience | undefined>(undefined)
  const [planModal, setPlanModal] = useState<'new' | Plan | null>(null)
  const [planForm, setPlanForm] = useState<PlanFormState>(emptyPlanForm)
  const [planError, setPlanError] = useState('')
  const [deletePlanModal, setDeletePlanModal] = useState<Plan | null>(null)

  const { data: plans, isLoading: plansLoading } = useQuery({
    queryKey: ['admin', 'plans', audienceFilter],
    queryFn: () => deps.listPlans.execute(audienceFilter),
  })

  const invalidatePlans = () => qc.invalidateQueries({ queryKey: ['admin', 'plans'] })

  const createPlanMut = useMutation({
    mutationFn: () => deps.createPlan.execute({
      key: planForm.key, audience: planForm.audience, name: planForm.name,
      description: planForm.description || null, priceCents: Number(planForm.priceCents) || 0,
      currency: planForm.currency, billingPeriod: planForm.billingPeriod,
      tier: planForm.tier || null,
      commissionPct: planForm.commissionPct.trim() === '' ? null : Number(planForm.commissionPct),
      features: planForm.features.split('\n').map(f => f.trim()).filter(Boolean),
      active: planForm.active,
    }),
    onSuccess: () => { invalidatePlans(); setPlanModal(null) },
    onError: (e: Error) => setPlanError(e.message),
  })

  const updatePlanMut = useMutation({
    mutationFn: (key: string) => deps.updatePlan.execute(key, {
      name: planForm.name, description: planForm.description || null,
      priceCents: Number(planForm.priceCents) || 0, currency: planForm.currency,
      billingPeriod: planForm.billingPeriod, tier: planForm.tier || null,
      commissionPct: planForm.commissionPct.trim() === '' ? null : Number(planForm.commissionPct),
      features: planForm.features.split('\n').map(f => f.trim()).filter(Boolean),
      active: planForm.active,
    }),
    onSuccess: () => { invalidatePlans(); setPlanModal(null) },
    onError: (e: Error) => setPlanError(e.message),
  })

  const toggleActiveMut = useMutation({
    mutationFn: ({ key, active }: { key: string; active: boolean }) => deps.togglePlanActive.execute(key, active),
    onSuccess: invalidatePlans,
  })

  const deletePlanMut = useMutation({
    mutationFn: (key: string) => deps.deletePlan.execute(key),
    onSuccess: () => { invalidatePlans(); setDeletePlanModal(null) },
  })

  const openNewPlan = () => { setPlanForm(emptyPlanForm); setPlanError(''); setPlanModal('new') }
  const openEditPlan = (plan: Plan) => {
    setPlanForm({
      key: plan.key, audience: plan.audience, name: plan.name, description: plan.description ?? '',
      priceCents: String(plan.priceCents), currency: plan.currency, billingPeriod: plan.billingPeriod,
      tier: plan.tier ?? '', commissionPct: plan.commissionPct != null ? String(plan.commissionPct) : '',
      features: plan.features.join('\n'), active: plan.active,
    })
    setPlanError('')
    setPlanModal(plan)
  }
  const savePlan = () => {
    setPlanError('')
    if (planModal === 'new') createPlanMut.mutate()
    else if (planModal) updatePlanMut.mutate(planModal.key)
  }

  // ── Suscripciones ──
  const [subFilter, setSubFilter] = useState<{ subscriberType?: PlanAudience; status?: SubscriptionStatus }>({})
  const [assignModal, setAssignModal] = useState(false)
  const [assignType, setAssignType] = useState<PlanAudience>('user')
  const [assignSearch, setAssignSearch] = useState('')
  const [assignTarget, setAssignTarget] = useState<{ id: string; name: string } | null>(null)
  const [assignPlanKey, setAssignPlanKey] = useState('')
  const [assignNotes, setAssignNotes] = useState('')
  const [assignError, setAssignError] = useState('')

  const { data: subscriptions, isLoading: subsLoading } = useQuery({
    queryKey: ['admin', 'subscriptions', subFilter],
    queryFn: () => deps.listSubscriptions.execute(subFilter),
  })

  const { data: allPlans } = useQuery({ queryKey: ['admin', 'plans', 'all'], queryFn: () => deps.listPlans.execute() })

  const { data: searchResults } = useQuery({
    queryKey: ['admin', 'billing-search', assignType, assignSearch],
    queryFn: async () => {
      if (assignType === 'user') {
        const res = await deps.listUsers.execute({ search: assignSearch || undefined, limit: 8 })
        return res.data.map(u => ({ id: u.id, name: u.displayName || u.username || u.id }))
      }
      const res = await deps.listVenues.execute({ limit: 25 })
      const filtered = assignSearch
        ? res.data.filter(v => v.name.toLowerCase().includes(assignSearch.toLowerCase()))
        : res.data
      return filtered.slice(0, 8).map(v => ({ id: v.id, name: v.name }))
    },
    enabled: assignModal,
  })

  const invalidateSubs = () => qc.invalidateQueries({ queryKey: ['admin', 'subscriptions'] })

  const assignMut = useMutation({
    mutationFn: () => {
      if (!assignTarget) throw new Error('Selecciona un usuario o venue')
      if (!assignPlanKey) throw new Error('Selecciona un plan')
      return deps.assignSubscription.execute({
        subscriberType: assignType, subscriberId: assignTarget.id, planKey: assignPlanKey,
        notes: assignNotes || null,
      })
    },
    onSuccess: () => {
      invalidateSubs()
      setAssignModal(false)
      setAssignTarget(null); setAssignPlanKey(''); setAssignNotes(''); setAssignSearch('')
    },
    onError: (e: Error) => setAssignError(e.message),
  })

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: SubscriptionStatus }) => deps.updateSubscriptionStatus.execute(id, status),
    onSuccess: invalidateSubs,
  })

  const cancelMut = useMutation({
    mutationFn: (id: string) => deps.cancelSubscription.execute(id),
    onSuccess: invalidateSubs,
  })

  const assignablePlans = (allPlans ?? []).filter(p => p.audience === assignType && p.active)

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-mist-050 flex items-center gap-2">
            <DollarSign className="w-6 h-6 text-brand-400" /> Planes y servicios
          </h1>
          <p className="text-sm text-mist-500 mt-0.5 max-w-2xl">
            Planes P2P y emparejamiento aleatorio son <strong>siempre gratis</strong> (no aparecen acá a propósito).
            Lo que se cobra: la suscripción de Interacciones (Rutas y Mini Battles, con prueba gratis por ciudad),
            y del lado de venues/aliados B2B — presencia como destino de ruta, ser sede de una Experience, o comisión
            por reserva. El cobro hoy es manual; al activar un plan que tenga un efecto configurado, se sincroniza solo.
          </p>
        </div>
        {tab === 'plans' ? (
          <Button onClick={openNewPlan}><Plus className="w-4 h-4" /> Nuevo plan</Button>
        ) : (
          <Button onClick={() => { setAssignModal(true); setAssignError(''); setAssignTarget(null) }}>
            <Plus className="w-4 h-4" /> Asignar plan
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-xl bg-ink-800 p-1">
        <button
          onClick={() => setTab('plans')}
          className={cn('px-4 py-1.5 rounded-lg text-sm font-medium transition-colors', tab === 'plans' ? 'bg-brand-500 text-white' : 'text-mist-500 hover:text-mist-050')}
        >
          Planes
        </button>
        <button
          onClick={() => setTab('subscriptions')}
          className={cn('px-4 py-1.5 rounded-lg text-sm font-medium transition-colors', tab === 'subscriptions' ? 'bg-brand-500 text-white' : 'text-mist-500 hover:text-mist-050')}
        >
          Suscripciones
        </button>
      </div>

      {tab === 'plans' ? (
        <div className="space-y-4">
          <div className="flex gap-2">
            {([undefined, 'user', 'venue'] as const).map((a) => (
              <button
                key={a ?? 'all'}
                onClick={() => setAudienceFilter(a)}
                className={cn('px-3 py-1.5 rounded-full text-xs font-medium', audienceFilter === a ? 'bg-brand-500 text-white' : 'bg-ink-800 text-mist-500')}
              >
                {a === undefined ? 'Todos' : a === 'user' ? 'Usuarios' : 'Venues'}
              </button>
            ))}
          </div>

          {plansLoading ? (
            <div className="py-20"><Spinner /></div>
          ) : !plans?.length ? (
            <EmptyState icon="💳" title="Sin planes" description="Crea el primer plan para empezar a cobrar" />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {plans.map((plan) => (
                <div key={plan.key} className="bg-ink-900 rounded-2xl border border-ink-800 p-5 flex flex-col gap-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        {plan.audience === 'user' ? <Users className="w-3.5 h-3.5 text-mist-500" /> : <Building2 className="w-3.5 h-3.5 text-mist-500" />}
                        <p className="text-sm font-semibold text-mist-050">{plan.name}</p>
                      </div>
                      <p className="text-xs text-mist-500 mt-1 font-mono">{plan.key}</p>
                    </div>
                    <button onClick={() => toggleActiveMut.mutate({ key: plan.key, active: !plan.active })} aria-label={plan.active ? 'Desactivar' : 'Activar'}>
                      {plan.active ? <ToggleRight className="w-8 h-8 text-brand-400" /> : <ToggleLeft className="w-8 h-8 text-mist-300" />}
                    </button>
                  </div>

                  <p className="text-2xl font-bold text-mist-050">
                    {money(plan.priceCents, plan.currency)}
                    {plan.priceCents > 0 && <span className="text-xs font-normal text-mist-500 ml-1">{periodLabel[plan.billingPeriod]}</span>}
                  </p>
                  {plan.commissionPct != null && (
                    <p className="text-xs text-brand-400 font-medium -mt-2">+ {plan.commissionPct}% de comisión por reserva</p>
                  )}

                  {plan.description && <p className="text-xs text-mist-500">{plan.description}</p>}

                  {plan.features.length > 0 && (
                    <ul className="space-y-1">
                      {plan.features.map((f, i) => (
                        <li key={i} className="flex items-start gap-1.5 text-xs text-mist-300">
                          <BadgeCheck className="w-3.5 h-3.5 text-brand-400 shrink-0 mt-0.5" /> {f}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-ink-800 mt-auto">
                    <Badge variant={plan.active ? 'success' : 'default'}>{plan.active ? 'Activo' : 'Inactivo'}</Badge>
                    <div className="flex gap-1">
                      <button onClick={() => openEditPlan(plan)} className="p-1.5 rounded-lg text-mist-500 hover:text-brand-400 hover:bg-ink-800">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => setDeletePlanModal(plan)} className="p-1.5 rounded-lg text-mist-500 hover:text-live-500 hover:bg-ink-800">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2 flex-wrap">
            {([undefined, 'user', 'venue'] as const).map((a) => (
              <button
                key={a ?? 'all'}
                onClick={() => setSubFilter((s) => ({ ...s, subscriberType: a }))}
                className={cn('px-3 py-1.5 rounded-full text-xs font-medium', subFilter.subscriberType === a ? 'bg-brand-500 text-white' : 'bg-ink-800 text-mist-500')}
              >
                {a === undefined ? 'Todos' : a === 'user' ? 'Usuarios' : 'Venues'}
              </button>
            ))}
          </div>

          {subsLoading ? (
            <div className="py-20"><Spinner /></div>
          ) : !subscriptions?.length ? (
            <EmptyState icon="🧾" title="Sin suscripciones" description="Asigna un plan a un usuario o venue para empezar a cobrar" />
          ) : (
            <div className="bg-ink-900 rounded-2xl border border-ink-800 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-mist-500 border-b border-ink-800">
                    <th className="px-4 py-3 font-medium">Suscriptor</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Estado</th>
                    <th className="px-4 py-3 font-medium">Notas</th>
                    <th className="px-4 py-3 font-medium text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {subscriptions.map((sub: Subscription) => (
                    <tr key={sub.id} className="border-b border-ink-800/60 last:border-0">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {sub.subscriberType === 'user' ? <Users className="w-3.5 h-3.5 text-mist-500" /> : <Building2 className="w-3.5 h-3.5 text-mist-500" />}
                          <span className="text-mist-050">{sub.subscriberName ?? sub.subscriberId}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-mist-300">{sub.planName ?? sub.planKey}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn('w-2 h-2 rounded-full shrink-0', {
                              success: 'bg-emerald-500',
                              warning: 'bg-amber-500',
                              danger: 'bg-live-500',
                              default: 'bg-mist-600',
                            }[statusVariant[sub.status]])}
                            title={statusLabel[sub.status]}
                          />
                          <select
                            value={sub.status}
                            onChange={(e) => statusMut.mutate({ id: sub.id, status: e.target.value as SubscriptionStatus })}
                            className={cn('text-xs rounded-lg border-0 px-2 py-1 bg-ink-800 text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500')}
                          >
                            {(['active', 'trialing', 'past_due', 'canceled', 'expired'] as SubscriptionStatus[]).map((s) => (
                              <option key={s} value={s}>{statusLabel[s]}</option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-mist-500 max-w-[220px] truncate">{sub.notes ?? '—'}</td>
                      <td className="px-4 py-3 text-right">
                        {sub.status !== 'canceled' && (
                          <button onClick={() => cancelMut.mutate(sub.id)} className="text-xs text-live-500 hover:underline">
                            Cancelar
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal: crear/editar plan */}
      <Modal open={!!planModal} onClose={() => setPlanModal(null)} title={planModal === 'new' ? 'Nuevo plan' : `Editar — ${(planModal as Plan)?.name ?? ''}`}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Identificador" placeholder="ej. venue_gold" value={planForm.key} disabled={planModal !== 'new'}
              onChange={(e) => setPlanForm((f) => ({ ...f, key: e.target.value }))} />
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-mist-300">Audiencia</label>
              <select
                value={planForm.audience} disabled={planModal !== 'new'}
                onChange={(e) => setPlanForm((f) => ({ ...f, audience: e.target.value as PlanAudience }))}
                className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-50"
              >
                <option value="user">Usuarios</option>
                <option value="venue">Venues</option>
              </select>
            </div>
          </div>

          <Input label="Nombre" value={planForm.name} onChange={(e) => setPlanForm((f) => ({ ...f, name: e.target.value }))} />
          <Input label="Descripción" value={planForm.description} onChange={(e) => setPlanForm((f) => ({ ...f, description: e.target.value }))} />

          <div className="grid grid-cols-3 gap-3">
            <Input label="Precio (centavos)" type="number" value={planForm.priceCents} onChange={(e) => setPlanForm((f) => ({ ...f, priceCents: e.target.value }))} />
            <Input label="Moneda" value={planForm.currency} onChange={(e) => setPlanForm((f) => ({ ...f, currency: e.target.value }))} />
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-mist-300">Periodo</label>
              <select
                value={planForm.billingPeriod}
                onChange={(e) => setPlanForm((f) => ({ ...f, billingPeriod: e.target.value as BillingPeriod }))}
                className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="monthly">Mensual</option>
                <option value="yearly">Anual</option>
                <option value="one_time">Pago único</option>
              </select>
            </div>
          </div>

          <Input
            label={`Efecto al activar — opcional (${planForm.audience === 'user' ? "'pro', o vacío" : "'basic'/'premium', o vacío"})`}
            placeholder={planForm.audience === 'user' ? 'vacío = sin efecto automático' : 'vacío = sin efecto automático'}
            value={planForm.tier} onChange={(e) => setPlanForm((f) => ({ ...f, tier: e.target.value }))}
          />
          <Input
            label="Comisión % por reserva (solo planes de comisión — vacío si no aplica)"
            type="number" placeholder="ej. 10"
            value={planForm.commissionPct} onChange={(e) => setPlanForm((f) => ({ ...f, commissionPct: e.target.value }))}
          />

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-mist-300">Features (una por línea)</label>
            <textarea
              value={planForm.features} onChange={(e) => setPlanForm((f) => ({ ...f, features: e.target.value }))}
              rows={4} className="w-full text-sm rounded-xl border border-ink-700 bg-ink-800 p-3 text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <button onClick={() => setPlanForm((f) => ({ ...f, active: !f.active }))} className="flex items-center gap-2">
            {planForm.active ? <ToggleRight className="w-8 h-8 text-brand-400" /> : <ToggleLeft className="w-8 h-8 text-mist-300" />}
            <span className="text-xs text-mist-500">{planForm.active ? 'Plan activo' : 'Plan inactivo'}</span>
          </button>

          {planError && <p className="text-xs text-live-500">{planError}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setPlanModal(null)}>Cancelar</Button>
            <Button onClick={savePlan} loading={createPlanMut.isPending || updatePlanMut.isPending}>Guardar</Button>
          </div>
        </div>
      </Modal>

      {/* Modal: eliminar plan */}
      <Modal open={!!deletePlanModal} onClose={() => setDeletePlanModal(null)} title="Eliminar plan">
        <div className="space-y-4">
          <p className="text-sm text-mist-300">
            ¿Eliminar el plan <strong>{deletePlanModal?.name}</strong>? Si hay suscripciones activas usándolo, esta acción fallará —
            reasigna o cancélalas primero.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeletePlanModal(null)}>Cancelar</Button>
            <Button variant="danger" onClick={() => deletePlanModal && deletePlanMut.mutate(deletePlanModal.key)} loading={deletePlanMut.isPending}>
              Eliminar
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal: asignar suscripción */}
      <Modal open={assignModal} onClose={() => setAssignModal(false)} title="Asignar plan">
        <div className="space-y-3">
          <div className="inline-flex rounded-xl bg-ink-800 p-1">
            {(['user', 'venue'] as PlanAudience[]).map((t) => (
              <button
                key={t}
                onClick={() => { setAssignType(t); setAssignTarget(null); setAssignPlanKey('') }}
                className={cn('px-3 py-1.5 rounded-lg text-xs font-medium', assignType === t ? 'bg-brand-500 text-white' : 'text-mist-500')}
              >
                {t === 'user' ? 'Usuario' : 'Venue'}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-mist-300">Buscar {assignType === 'user' ? 'usuario' : 'venue'}</label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-mist-500" />
              <input
                value={assignSearch} onChange={(e) => { setAssignSearch(e.target.value); setAssignTarget(null) }}
                placeholder="Nombre..."
                className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 pl-9 pr-3 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            {assignTarget ? (
              <div className="flex items-center justify-between bg-ink-800 rounded-xl px-3 py-2 text-sm">
                <span className="text-mist-050">{assignTarget.name}</span>
                <button onClick={() => setAssignTarget(null)}><X className="w-3.5 h-3.5 text-mist-500" /></button>
              </div>
            ) : (
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {(searchResults ?? []).map((r) => (
                  <button
                    key={r.id} onClick={() => setAssignTarget(r)}
                    className="w-full text-left px-3 py-2 rounded-xl text-sm text-mist-300 hover:bg-ink-800"
                  >
                    {r.name}
                  </button>
                ))}
                {searchResults?.length === 0 && <p className="text-xs text-mist-500 px-1">Sin resultados</p>}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-mist-300">Plan</label>
            <select
              value={assignPlanKey} onChange={(e) => setAssignPlanKey(e.target.value)}
              className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="">Selecciona un plan...</option>
              {assignablePlans.map((p) => (
                <option key={p.key} value={p.key}>{p.name} — {money(p.priceCents, p.currency)}</option>
              ))}
            </select>
          </div>

          <Input
            label="Notas de pago (opcional)" placeholder="ej. Transferencia Nequi #123456"
            value={assignNotes} onChange={(e) => setAssignNotes(e.target.value)}
          />

          {assignError && <p className="text-xs text-live-500">{assignError}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setAssignModal(false)}>Cancelar</Button>
            <Button onClick={() => assignMut.mutate()} loading={assignMut.isPending}>Asignar</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
