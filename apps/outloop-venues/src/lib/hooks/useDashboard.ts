'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/shared/supabase/client'
import { SupabaseDashboardRepository } from '@/modules/dashboard/infrastructure/SupabaseDashboardRepository'
import {
  GetMyVenue, UpdateVenueProfile,
  ListMembers, InviteMember, RemoveMember,
  ListPromotions, CreatePromotion, UpdatePromotion, DeletePromotion,
  ListCampaigns, CreateCampaign, UpdateCampaign, DeleteCampaign,
  GetVenueStats,
} from '@/modules/dashboard/application'
import type { IDashboardRepository } from '@/modules/dashboard/application/ports'
import type { MyVenue } from '@/modules/dashboard/domain'

function useDeps() {
  const supabase = createClient()
  const repo: IDashboardRepository = new SupabaseDashboardRepository(supabase)
  return { supabase, repo }
}

export function useMyVenue(userId: string | null | undefined) {
  const { repo } = useDeps()
  return useQuery({
    queryKey: ['my-venue', userId],
    queryFn: () => new GetMyVenue(repo).execute(userId as string),
    enabled: !!userId,
    retry: false,
  })
}

export function useUpdateVenueProfile() {
  const { repo } = useDeps()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ venueId, updates }: { venueId: string; updates: Parameters<IDashboardRepository['updateVenueProfile']>[1] }) =>
      new UpdateVenueProfile(repo).execute(venueId, updates),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-venue'] }),
  })
}

export function useMembers(venueId: string | undefined) {
  const { repo } = useDeps()
  return useQuery({
    queryKey: ['venue-members', venueId],
    queryFn: () => new ListMembers(repo).execute(venueId as string),
    enabled: !!venueId,
  })
}

export function useInviteMember(venueId: string | undefined) {
  const { repo } = useDeps()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ email, role, invitedBy }: { email: string; role: 'owner' | 'staff'; invitedBy: string }) =>
      new InviteMember(repo).execute(venueId as string, email, role, invitedBy),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['venue-members', venueId] }),
  })
}

export function useRemoveMember(venueId: string | undefined) {
  const { repo } = useDeps()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (memberId: string) => new RemoveMember(repo).execute(memberId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['venue-members', venueId] }),
  })
}

export function usePromotions(venueId: string | undefined) {
  const { repo } = useDeps()
  return useQuery({
    queryKey: ['venue-promotions', venueId],
    queryFn: () => new ListPromotions(repo).execute(venueId as string),
    enabled: !!venueId,
  })
}

export function useCreatePromotion(venueId: string | undefined) {
  const { repo } = useDeps()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: Parameters<IDashboardRepository['createPromotion']>[1]) =>
      new CreatePromotion(repo).execute(venueId as string, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['venue-promotions', venueId] }),
  })
}

export function useUpdatePromotion(venueId: string | undefined) {
  const { repo } = useDeps()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Parameters<IDashboardRepository['updatePromotion']>[1] }) =>
      new UpdatePromotion(repo).execute(id, updates),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['venue-promotions', venueId] }),
  })
}

export function useDeletePromotion(venueId: string | undefined) {
  const { repo } = useDeps()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => new DeletePromotion(repo).execute(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['venue-promotions', venueId] }),
  })
}

export function useCampaigns(venueId: string | undefined) {
  const { repo } = useDeps()
  return useQuery({
    queryKey: ['venue-campaigns', venueId],
    queryFn: () => new ListCampaigns(repo).execute(venueId as string),
    enabled: !!venueId,
  })
}

export function useCreateCampaign(venue: MyVenue | undefined) {
  const { repo } = useDeps()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: Parameters<IDashboardRepository['createCampaign']>[1]) =>
      new CreateCampaign(repo).execute(venue!, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['venue-campaigns', venue?.id] }),
  })
}

export function useUpdateCampaign(venueId: string | undefined) {
  const { repo } = useDeps()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Parameters<IDashboardRepository['updateCampaign']>[1] }) =>
      new UpdateCampaign(repo).execute(id, updates),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['venue-campaigns', venueId] }),
  })
}

export function useDeleteCampaign(venueId: string | undefined) {
  const { repo } = useDeps()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => new DeleteCampaign(repo).execute(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['venue-campaigns', venueId] }),
  })
}

export function useVenueStats(venueId: string | undefined) {
  const { repo } = useDeps()
  return useQuery({
    queryKey: ['venue-stats', venueId],
    queryFn: () => new GetVenueStats(repo).execute(venueId as string),
    enabled: !!venueId,
  })
}
