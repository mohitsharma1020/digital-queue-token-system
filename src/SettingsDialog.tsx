import { useEffect, useRef, useState, type FormEvent } from 'react'
import { saveSettings, type Editor, type Settings } from './adminData'

function PasswordField() {
  const [visible, setVisible] = useState(false)
  return <div>
    <label>New password<input type={visible ? 'text' : 'password'} name="password"
      autoComplete="new-password" spellCheck={false} autoCapitalize="none"
      minLength={8} required placeholder="At least 8 characters" /></label>
    <label className="flex items-center gap-3 min-h-11">
      <input type="checkbox" checked={visible} onChange={e => setVisible(e.target.checked)} />
      Show password
    </label>
  </div>
}

type Props = {
  editor: Editor
  settings: Settings
  close: (saved: boolean) => void
}

export function SettingsDialog({ editor, settings, close }: Props) {
  const modal = useRef<HTMLDialogElement>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await saveSettings(editor, new FormData(event.currentTarget))
      close(true)
    } catch (reason) {
      const issue = reason as { code: string; message: string }
      if (editor.kind === 'create' || editor.kind === 'reset' || editor.kind === 'delete') setError(issue.message)
      else if (issue.code === '23505') setError('That name or prefix is in use or reserved for past records.')
      else if (issue.code === 'P0001') setError(issue.message)
      else if (issue.message.includes('Finish the current token')) setError(issue.message)
      else setError('Could not save. Check your entries and connection.')
      setSaving(false)
    }
  }

  if (editor.kind === 'delete' || editor.kind === 'archive') {
    const account = editor.kind === 'delete'
    const desk = account ? settings.counters.find(c => c.id === editor.item.counter_id) : null
    return <dialog ref={modal} className="editor" aria-labelledby="delete-title"
      aria-describedby="delete-info" onCancel={event => { event.preventDefault(); if (!saving) close(false) }}>
      <h2 id="delete-title">Delete {account ? 'staff account' : editor.target}?</h2>
      <div id="delete-info" className="my-5">
        {account ? <>
        <strong>{editor.item.email}</strong>
        <p>{desk?.name ?? 'Unassigned'}</p>
        <p className="mt-4">This permanently deletes the login, assignment and saved password.
          The counter and its queue history will remain. This cannot be undone.</p>
        </> : <>
          <strong>{editor.item.name}</strong>
          <p className="mt-4">{editor.target === 'counter'
            ? 'Assigned staff will keep their logins and become unassigned. This counter name will stay reserved.'
            : 'Visitors will no longer see this service. Its name and prefix will stay reserved.'}</p>
          <p className="mt-4">Past tokens and reports will remain available. This cannot be undone in Admin.</p>
        </>}
      </div>
      {error && <p className="problem" role="alert">{error}</p>}
      <form onSubmit={submit} className="flex gap-3">
        <button type="button" className="secondary" disabled={saving} onClick={() => close(false)}>Cancel</button>
        <button className="action danger" disabled={saving}>{saving ? 'Deleting…' : 'Delete ' + (account ? 'account' : editor.target)}</button>
      </form>
    </dialog>
  }

  return <dialog ref={modal} aria-labelledby="editor-title" className="editor"
    onCancel={event => { event.preventDefault(); if (!saving) close(false) }}>
    <h2 id="editor-title">{editor.kind === 'reset' ? 'Reset staff password' : editor.kind === 'create' ? 'Create staff account' : editor.kind === 'assignment' ? 'Assign counter' :
      (editor.item ? 'Edit ' : 'Add ') + editor.kind}</h2>
    <form onSubmit={submit} className="grid gap-5 mt-5">
      {(editor.kind === 'service' || editor.kind === 'counter') && <label>Name
        <input name="name" required pattern=".*\S.*" defaultValue={editor.item?.name} />
      </label>}
      {editor.kind === 'service' && <>
        <label>Token prefix
          <input name="prefix" required pattern="[A-Za-z]{1,4}" maxLength={4}
            title="Use 1 to 4 letters" defaultValue={editor.item?.prefix} />
        </label>
        <label>Default service time (minutes)
          <input name="minutes" required type="number" min={1} step={1}
            defaultValue={editor.item?.default_service_minutes} />
        </label>
      </>}
      {editor.kind === 'counter' && <label>Service
        <select name="service" required defaultValue={editor.item?.service_id ?? ''}>
          <option value="" disabled>Select a service</option>
          {settings.services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>}
      {editor.kind === 'reset' ? <>
        <p>This replaces the password for <strong>{editor.item.email}</strong>. Share the new password privately.</p>
        <PasswordField />
      </> : editor.kind === 'assignment' || editor.kind === 'create' ? <>
        {editor.kind === 'create' ? <>
          <label>Staff email<input type="email" name="email" autoComplete="off" required /></label>
          <PasswordField />
          <p>Use an email the staff member controls. Share the password privately. No email will be sent.</p>
        </> : <p>{editor.item.email}</p>}
        <label>Counter
          <select name="counter" required={editor.kind === 'create'}
            defaultValue={editor.kind === 'assignment' ? editor.item.counter_id ?? '' : ''}>
            <option value="">{editor.kind === 'create' ? 'Choose a counter' : 'Unassigned'}</option>
            {settings.counters.map(c => <option key={c.id} value={c.id}>
              {c.name} · {settings.services.find(s => s.id === c.service_id)?.name}
            </option>)}
          </select>
        </label>
      </> : <label className="flex items-center gap-3 min-h-11">
        <input type="checkbox" name="open" defaultChecked={editor.item?.is_open ?? true} />
        {editor.kind === 'service' ? 'Accept new tokens' : 'Open for calls'}
      </label>}
      {error && <p className="problem" role="alert">{error}</p>}
      <div className="flex gap-3">
        <button type="button" className="secondary" disabled={saving} onClick={() => close(false)}>Cancel</button>
        <button className="action" disabled={saving}>{saving ? 'Saving…' : editor.kind === 'create' ? 'Create account' :
          editor.kind === 'reset' ? 'Reset password' : 'Save'}</button>
      </div>
    </form>
  </dialog>
}
