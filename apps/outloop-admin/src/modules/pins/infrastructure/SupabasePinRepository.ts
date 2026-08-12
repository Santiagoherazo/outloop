import type { SupabaseClient } from '@supabase/supabase-js'
import type { IPinRepository, PaginatedResult } from '@outloop/domain'
import { Pin, PinCategory, PinStatus, Coordinates } from '@outloop/domain'

function toPin(row: Record<string, unknown>): Pin {
  return Pin.create({
    id: row.id as string,
    creatorId: row.creator_id as string,
    title: row.title as string,
    description: (row.description as string) ?? null,
    category: PinCategory.create(row.category as string),
    coordinates: Coordinates.create(row.lat as number, row.lng as number),
    venueId: (row.venue_id as string) ?? null,
    venueName: (row.venue_name as string) ?? null,
    maxMembers: row.max_members as number,
    expiresAt: new Date(row.expires_at as string),
    status: PinStatus.create(row.status as string),
    meetingPoint: (row.meeting_point as string) ?? null,
    memberCount: (row.member_count as number) ?? 0,
    createdAt: new Date(row.created_at as string),
  })
}

export class SupabasePinRepository implements IPinRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async findById(id: string): Promise<Pin | null> {
    const { data } = await this.supabase
      .from('pins').select('*, pin_members(count)').eq('id', id).single()
    if (!data) return null
    return toPin({ ...data, member_count: data.pin_members?.[0]?.count ?? 0 })
  }

  async findActive(opts?: { lat?: number; lng?: number; radiusKm?: number; category?: string }): Promise<Pin[]> {
    let q = this.supabase
      .from('pins')
      .select('*, pin_members(count)')
      .in('status', ['active', 'full'])
    if (opts?.category) q = q.eq('category', opts.category)
    const { data } = await q.order('created_at', { ascending: false })
    return (data ?? []).map((r) => toPin({ ...r, member_count: r.pin_members?.[0]?.count ?? 0 }))
  }

  async create(_input: Parameters<IPinRepository['create']>[0]): Promise<Pin> {
    throw new Error('Not implemented in admin scope')
  }

  async updateStatus(id: string, status: string): Promise<void> {
    const { error } = await this.supabase
      .from('pins').update({ status }).eq('id', id)
    if (error) throw new Error(error.message)
  }

  async expireOldPins(): Promise<number> {
    const { data, error } = await this.supabase
      .from('pins')
      .update({ status: 'expired' })
      .in('status', ['active', 'full'])
      .lt('expires_at', new Date().toISOString())
      .select('id')
    if (error) throw new Error(error.message)
    return data?.length ?? 0
  }

  async list(opts?: Parameters<IPinRepository['list']>[0]): Promise<PaginatedResult<Pin>> {
    const page = opts?.page ?? 1
    const limit = opts?.limit ?? 25
    const from = (page - 1) * limit

    let q = this.supabase
      .from('pins')
      .select('*, pin_members(count)', { count: 'exact' })
    if (opts?.status) q = q.eq('status', opts.status)
    if (opts?.category) q = q.eq('category', opts.category)
    if (opts?.creatorId) q = q.eq('creator_id', opts.creatorId)

    const { data, count, error } = await q
      .order('created_at', { ascending: false })
      .range(from, from + limit - 1)
    if (error) throw new Error(error.message)

    return {
      data: (data ?? []).map((r) => toPin({ ...r, member_count: r.pin_members?.[0]?.count ?? 0 })),
      total: count ?? 0,
      page, limit,
      hasMore: (count ?? 0) > from + limit,
    }
  }

  // requesterId no se usa hoy — nada en el panel admin llama a este
  // delete() todavía (CancelPin usa updateStatus, no borra). Queda acá
  // porque IPinRepository lo exige. Si algún día se conecta un borrado
  // real desde el admin, ahí sí hay que verificar requesterId contra
  // el dueño del pin antes de borrar.
  async delete(id: string, _requesterId: string): Promise<void> {
    const { error } = await this.supabase.from('pins').delete().eq('id', id)
    if (error) throw new Error(error.message)
  }
}
