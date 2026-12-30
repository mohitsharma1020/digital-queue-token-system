import { useContext, useState, type FormEvent } from 'react'
import { Brand, Branding, type Organisation } from './Brand'
import { db } from './queue'

// Re-encode the logo as a small raster image so a single settings row is enough.
async function resizeLogo(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)
    throw Error('Choose a PNG, JPEG or WebP image up to 5 MB.')
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 256 / Math.max(image.width, image.height))
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const logo = canvas.toDataURL('image/webp', 0.9)
  if (logo.length > 100000) throw Error('Choose a smaller or simpler image.')
  return logo
}

export function OrganisationSettings() {
  const { data, failed, retry, refresh } = useContext(Branding)!
  const [draft, setDraft] = useState<Organisation>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const org = draft ?? data

  function change(fields: Partial<Organisation>) {
    setSaved(false)
    setError('')
    setDraft({ ...org!, ...fields })
  }

  async function upload(file: File) {
    setBusy(true)
    setSaved(false)
    try { change({ logo: await resizeLogo(file) }) }
    catch (reason) {
      setError(reason instanceof DOMException ? 'Could not read this image.' : (reason as Error).message)
    } finally { setBusy(false) }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!org?.name.trim()) return setError('Enter an organisation name.')
    setBusy(true)
    setError('')
    try {
      await db!.from('organisation').update({
        name: org.name.trim(), address: org.address.trim(), logo: org.logo,
      }).eq('id', true).select('id').single().throwOnError()
      await refresh()
      setDraft(undefined)
      setSaved(true)
    } catch { setError('Could not save settings. Check your connection and admin access.') }
    finally { setBusy(false) }
  }

  if (failed) return <p className="problem" role="alert">Could not load branding. <button onClick={retry}>Retry</button></p>
  if (!org) return <p role="status">Loading organisation…</p>
  return <article className="org-settings">
    <h2>Public details</h2>
    <p>These details appear on customer, staff and admin pages, the display screen and printed QR posters.</p>
    <form onSubmit={save}>
      <fieldset disabled={busy} className="grid gap-5 my-5 min-w-0">
        <label>Organisation name
          <input name="organisation" required maxLength={80} value={org.name}
            onChange={e => change({ name: e.target.value })} />
        </label>
        <label>Address (optional)
          <textarea name="address" rows={3} maxLength={160} value={org.address}
            onChange={e => change({ address: e.target.value })} />
        </label>
        <div>
          <label>Logo (optional)
            <input type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="logo-help"
              onChange={e => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void upload(file)
              }} />
          </label>
          <p id="logo-help" className="text-sm mt-2">PNG, JPEG or WebP up to 5 MB. A square logo works best.</p>
          {org.logo && <button type="button" className="link" onClick={() => change({ logo: null })}>Remove logo</button>}
        </div>
      </fieldset>
      <h2>Preview</h2>
      <div className="org-preview"><Brand preview={org} /></div>
      {error && <p className="problem" role="alert">{error}</p>}
      {saved && <p role="status" className="my-4">Organisation settings saved.</p>}
      <div className="flex flex-wrap gap-3 mt-5">
        <button className="action" disabled={busy || !draft}>Save changes</button>
        <button className="secondary" type="button" disabled={busy || !draft}
          onClick={() => { setDraft(undefined); setError('') }}>Cancel</button>
      </div>
    </form>
  </article>
}
