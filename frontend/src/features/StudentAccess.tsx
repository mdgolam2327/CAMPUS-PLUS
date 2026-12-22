import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { DiscoveryError, hostedAccess, messages, swiggy } from '../services/swiggy'
import { Field } from '../components/ui'

export const accessKey = ['hosted-student-access']
const explain = (error: unknown) => error instanceof DiscoveryError ? error.message : messages.API

// Only cache the access state while this view is open. The cookie is HttpOnly and all
// sign-in fields live in the form, never in the demo store or query/mutation cache.
export default function StudentAccess({ children, entry = false }: { children: ReactNode; entry?: boolean }) {
  const access = useQuery({
    queryKey: accessKey, queryFn: ({ signal }) => hostedAccess(signal),
    retry: false, gcTime: 0, refetchOnWindowFocus: true, refetchOnReconnect: true,
    refetchInterval: (query) => query.state.data?.status === 'authenticated' ? 60000 : false,
  })
  const [account, setAccount] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef<AbortController | null>(null)
  const hadSession = useRef(false)
  const authenticated = access.data?.status === 'authenticated'
  const invited = access.data?.invites === true && !account
  useEffect(() => () => active.current?.abort(), [])
  useEffect(() => {
    if (authenticated) hadSession.current = true
  }, [authenticated])

  async function submit(form?: HTMLFormElement) {
    const controller = new AbortController()
    active.current = controller
    setMessage('')
    setBusy(true)
    try {
      const body = form ? Object.fromEntries(new FormData(form)) : {}
      form?.reset()
      await swiggy(form ? 'access' : 'logout', controller.signal, body)
      if (!form) hadSession.current = false
      const next = await access.refetch()
      if (form && next.data?.status !== 'authenticated')
        setMessage('Could not restore your session. Allow site cookies and try again.')
    } catch (error) {
      setMessage(explain(error))
      if (!form) await access.refetch()
    } finally {
      setBusy(false)
    }
  }

  if (access.isSuccess && authenticated) {
    if (entry) return children
    return (
      <>
        <div className="between wrap mt-5">
          <small>Campus+ student session</small>
          <button className="textlink" onClick={() => submit()} disabled={busy}>Sign out of Campus+</button>
        </div>
        {message && <p role="alert" className="warning">{message}</p>}
        {children}
      </>
    )
  }
  return (
    <div className={entry ? 'container narrow stack panel mt-5' : 'conversation panel stack mt-5'}>
      {access.isPending ? <p role="status">Checking Campus+ student access…</p> : access.isError ? (
        <>
          <p role="alert" className="warning">{explain(access.error)}</p>
          <button className="outline" disabled={access.isFetching} onClick={() => access.refetch()}>Retry connection</button>
        </>
      ) : (
        <form className="stack" onSubmit={(event) => {
          event.preventDefault()
          void submit(event.currentTarget)
        }}>
          <h3>Campus+ student access</h3>
          <p>Sign in for Swiggy Discovery. Campus+ Demo remains available without signing in.</p>
          {hadSession.current && <p role="alert" className="warning">{messages.SESSION}</p>}
          {message && <p role="alert" className="warning">{message}</p>}
          {invited ? (
            <Field label="Private Campus+ invitation">
              <input name="invite" type="password" autoComplete="off" required maxLength={64} />
            </Field>
          ) : (
            <>
              <Field label="Campus+ student handle">
                <input name="handle" autoComplete="username" maxLength={80} required />
              </Field>
              <Field label="Campus+ password">
                <input name="password" type="password" autoComplete="current-password" required maxLength={72} />
              </Field>
            </>
          )}
          <small>Use only Campus+ details here. Swiggy handles its own sign-in on its website.</small>
          <button className="primary" disabled={busy}>{invited ? 'Use invitation' : 'Sign in to Campus+'}</button>
          {access.data?.invites && (
            <button type="button" className="textlink" disabled={busy} onClick={() => {
              setMessage('')
              setAccount(!account)
            }}>{invited ? 'Use a Campus+ student account' : 'Use a private invitation'}</button>
          )}
        </form>
      )}
      {entry && <a href="/" className="textlink">Open Campus+ Demo</a>}
    </div>
  )
}
