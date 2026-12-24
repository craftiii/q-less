import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { handleStaffAccount } from './handler.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
})

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '')
  if (!token) return reply(401, { error: 'Bitte neu anmelden.' })

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
  const { data: { user } } = await admin.auth.getUser(token)
  if (!user) return reply(401, { error: 'Bitte neu anmelden.' })
  // Same rule as second_factor_ok() in the database. getUser has checked the signature of the token
  const { aal } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
  if (aal !== 'aal2' && user.factors?.some(f => f.status === 'verified')) return reply(401, { error: 'Bitte neu anmelden.' })

  try {
    const { status, body } = await handleStaffAccount(admin, user.id, await req.json())
    return reply(status, body)
  } catch (e) {
    console.error(e)
    return reply(500, { error: 'Das hat nicht geklappt. Bitte noch einmal versuchen.' })
  }
})
