import { createContext, useContext, useEffect, type ReactNode } from 'react'
import { Icon } from './Icon'
import { db } from './queue'
import { useLiveData } from './useLiveData'

export type Organisation = { name: string; address: string; logo: string | null }
const fallback: Organisation = { name: 'Digital Queue Token System', address: '', logo: null }

async function readOrganisation() {
  const { data } = await db!.from('organisation').select('name,address,logo')
    .single<Organisation>().throwOnError()
  return data
}

export const Branding = createContext<ReturnType<typeof useLiveData<Organisation>> | null>(null)

export function BrandProvider({ children }: { children: ReactNode }) {
  const state = useLiveData(readOrganisation, 'organisation')
  useEffect(() => {
    document.title = state.data?.name ?? fallback.name
  }, [state.data])
  return <Branding.Provider value={state}>{children}</Branding.Provider>
}

export function Brand({ preview }: { preview?: Organisation }) {
  const state = useContext(Branding)
  const org = preview ?? state?.data ?? fallback
  return <span className="org-mark">
    {org.logo ? <img src={org.logo} alt="" /> :
      <span className="org-symbol"><Icon name="ticket" size={26} /></span>}
    <span className="org-copy">
      <strong>{org.name || fallback.name}</strong>
      {org.address && <small>{org.address}</small>}
    </span>
  </span>
}
