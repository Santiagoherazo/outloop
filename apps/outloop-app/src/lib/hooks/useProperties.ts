'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { Property, PropertyListingType, PropertyType } from '@/types'

/**
 * Listado de inmuebles activos — usado tanto en el mapa (como pines,
 * igual que un outloop, pero con su propio ícono en el frontend) como
 * en la sección de listado aparte. Un solo hook alimenta las dos
 * vistas para no duplicar la query.
 */
export function useProperties(opts?: {
  city?: string
  listing_type?: PropertyListingType
  property_type?: PropertyType
  enabled?: boolean
}) {
  return useQuery({
    queryKey: ['properties', opts?.city, opts?.listing_type, opts?.property_type],
    enabled: opts?.enabled ?? true,
    queryFn: async (): Promise<Property[]> => {
      const supabase = createClient()
      let query = supabase
        .from('properties')
        .select(`
          id, owner_id, title, description, listing_type, property_type,
          price, currency, area_m2, bedrooms, bathrooms, address,
          neighborhood, city, lat, lng, photo_urls, contact_phone,
          contact_whatsapp, status, featured, created_at, updated_at,
          owner:profiles!properties_owner_id_fkey(
            id, display_name, avatar_url, verified, is_real_estate_agent
          )
        `)
        .eq('status', 'active')
        .order('featured', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(50)

      if (opts?.city) query = query.eq('city', opts.city)
      if (opts?.listing_type) query = query.eq('listing_type', opts.listing_type)
      if (opts?.property_type) query = query.eq('property_type', opts.property_type)

      const { data, error } = await query
      if (error) throw error
      return (data ?? []) as unknown as Property[]
    },
    staleTime: 45_000,
    gcTime: 120_000,
    refetchOnWindowFocus: false,
  })
}

export function useProperty(id: string) {
  return useQuery({
    queryKey: ['property', id],
    enabled: !!id,
    queryFn: async (): Promise<Property | null> => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('properties')
        .select(`
          *,
          owner:profiles!properties_owner_id_fkey(
            id, display_name, avatar_url, verified, is_real_estate_agent
          )
        `)
        .eq('id', id)
        .single()

      if (error) throw error
      return data as Property
    },
    staleTime: 30_000,
  })
}

/** Inmuebles publicados por el usuario actual (para su panel "Mis inmuebles"). */
export function useMyProperties() {
  return useQuery({
    queryKey: ['properties', 'mine'],
    queryFn: async (): Promise<Property[]> => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return []

      const { data, error } = await supabase
        .from('properties')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false })

      if (error) throw error
      return (data ?? []) as Property[]
    },
  })
}

interface CreatePropertyInput {
  title: string
  description?: string
  listing_type: PropertyListingType
  property_type: PropertyType
  price: number
  currency?: string
  area_m2?: number
  bedrooms?: number
  bathrooms?: number
  address?: string
  neighborhood?: string
  city?: string
  lat: number
  lng: number
  photo_urls?: string[]
  contact_phone?: string
  contact_whatsapp?: string
}

export function useCreateProperty() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: CreatePropertyInput) => {
      const supabase = createClient()
      const { data: { user }, error: authErr } = await supabase.auth.getUser()
      if (authErr || !user) throw new Error('Debes iniciar sesión para publicar un inmueble')

      // Validación client-side en espejo del `check` de la DB
      // (supabase/migrations/setup.sql, tabla properties). El
      // servidor sigue siendo la barrera real — esto solo da feedback
      // inmediato en vez de un 400 crudo.
      const title = input.title.trim()
      if (title.length < 1 || title.length > 100) {
        throw new Error('El título debe tener entre 1 y 100 caracteres')
      }
      if (input.price < 0) {
        throw new Error('El precio no puede ser negativo')
      }

      // Quién puede insertar de verdad lo decide la policy de RLS
      // "Solo agentes o admin pueden publicar inmuebles" — si el
      // usuario no es agente ni admin, esto falla con un error de
      // Postgres (row-level security policy violation) que
      // traducimos acá a un mensaje entendible.
      const { data, error } = await supabase
        .from('properties')
        .insert({
          owner_id: user.id,
          title,
          description: input.description?.trim() || null,
          listing_type: input.listing_type,
          property_type: input.property_type,
          price: input.price,
          currency: input.currency ?? 'COP',
          area_m2: input.area_m2 ?? null,
          bedrooms: input.bedrooms ?? null,
          bathrooms: input.bathrooms ?? null,
          address: input.address?.trim() || null,
          neighborhood: input.neighborhood?.trim() || null,
          city: input.city ?? 'medellin',
          lat: input.lat,
          lng: input.lng,
          photo_urls: input.photo_urls ?? [],
          contact_phone: input.contact_phone?.trim() || null,
          contact_whatsapp: input.contact_whatsapp?.trim() || null,
        })
        .select()
        .single()

      if (error) {
        if (error.code === '42501' || error.message.toLowerCase().includes('row-level security')) {
          throw new Error('Necesitas ser agente inmobiliario verificado para publicar inmuebles')
        }
        throw new Error(error.message)
      }

      return data as Property
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['properties'] })
    },
    onError: (err) => {
      console.error('Error creating property:', err)
    },
  })
}

/** El dueño marca su inmueble como vendido / arrendado / inactivo (o lo reactiva). */
export function useUpdatePropertyStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      propertyId,
      status,
    }: {
      propertyId: string
      status: Property['status']
    }) => {
      const supabase = createClient()
      const { error } = await supabase
        .from('properties')
        .update({ status })
        .eq('id', propertyId)
      if (error) throw new Error(error.message)
    },
    onSuccess: (_, { propertyId }) => {
      qc.invalidateQueries({ queryKey: ['property', propertyId] })
      qc.invalidateQueries({ queryKey: ['properties'] })
    },
  })
}

export function useUpdateProperty() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      propertyId,
      updates,
    }: {
      propertyId: string
      updates: Partial<CreatePropertyInput>
    }) => {
      const supabase = createClient()
      const { error } = await supabase
        .from('properties')
        .update(updates)
        .eq('id', propertyId)
      if (error) throw new Error(error.message)
    },
    onSuccess: (_, { propertyId }) => {
      qc.invalidateQueries({ queryKey: ['property', propertyId] })
      qc.invalidateQueries({ queryKey: ['properties'] })
    },
  })
}

export function useDeleteProperty() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (propertyId: string) => {
      const supabase = createClient()
      const { error } = await supabase.from('properties').delete().eq('id', propertyId)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['properties'] })
    },
  })
}
