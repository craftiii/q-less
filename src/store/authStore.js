import { create } from 'zustand'

export const useAuthStore = create((set) => ({
  user: null,
  role: null,           // 'admin' (owner of the salon) | 'staff' | 'platform' | 'customer' | null
  staffProfile: null,   // also set for owners who serve customers themselves
  isPlatformAdmin: false,
  support: null,        // { provider_id, expires_at } while a platform admin is in a salon
  loading: true,
  setUser: (user) => set({ user }),
  setRole: (role) => set({ role }),
  setStaffProfile: (staffProfile) => set({ staffProfile }),
  setAccess: ({ platform_admin, support }) => set({ isPlatformAdmin: platform_admin, support }),
  setLoading: (loading) => set({ loading }),
}))
