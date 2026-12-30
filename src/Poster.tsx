import { QRCodeSVG } from 'qrcode.react'
import { Brand } from './Brand'

export function Poster() {
  // Preserve a static host's subfolder, but never include query strings or login fragments.
  const url = new URL(location.pathname, location.origin)
  url.hash = 'join'
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)

  return <div className="poster-area">
    <article className="poster">
      <div className="poster-brand"><Brand /></div>
      <h2>Scan to join the queue</h2>
      <QRCodeSVG value={url.href} size={320} level="M" marginSize={4}
        title="QR code for the Join page" />
      <p>Choose a service and tap <strong>Get token</strong>.</p>
      <p>Keep the queue tab visible or enable background alerts in My Token.</p>
      <a href={url.href}>{url.href}</a>
    </article>
    <div className="poster-controls">
      <h2>QR poster</h2>
      <p>Print on A4 paper or choose Save as PDF in the print window.</p>
      {local && <p className="local-warning">Local preview only. This address works on this computer.
        Open the deployed app to print a poster visitors can scan on their phones.</p>}
      <button className="action" onClick={() => window.print()}>Print poster</button>
    </div>
  </div>
}
