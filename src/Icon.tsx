const paths = {
  settings: 'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10 M7 4h4v4H7z M13 10h4v4h-4z M7 16h4v4H7z',
  dashboard: 'M3 3h7v9H3z M14 3h7v5h-7z M14 12h7v9h-7z M3 16h7v5H3z',
  counter: 'M2 12h20v3H2z M4 15v6h16v-6 M7 12V4h10v8 M10 8h4',
  qr: 'M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z M15 15h2v2h4v4 M15 21h1 M21 13v1',
  logout: 'M10 3H4v18h6 M9 12h12 M16 7l5 5-5 5',
  ticket: 'M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4z M15 5v2m0 4v2m0 4v2',
  people: 'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M16 3.5a4 4 0 0 1 0 7.5m1 3.5q5 1 5 6',
  screen: 'M4 3h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V5q0-2 2-2 M12 17v4m-5 0h10',
  staff: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 6 0 0 1 16 0',
  down: 'M6 9l6 6 6-6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 2',
  fees: 'M6 4h12M6 9h12M8 4c8 0 8 10 0 10H6l8 7',
  certificate: 'M7 18H4a2 2 0 0 1-2-2V5q0-2 2-2h16q2 0 2 2v11q0 2-2 2h-1M6 7h7m-7 4h3 M18 14a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M11.5 17v5l2.5-1.5 2.5 1.5v-5',
  chat: 'M21 11c0 5-4 9-9 9q-2 0-4-1l-6 2 2-6a9 9 0 1 1 17-4 M8 11h.1m3.9 0h.1m3.9 0h.1',
  bell: 'M3 17h18q-3-3-3-8a6 6 0 0 0-12 0q0 5-3 8 M10 21q2 2 4 0 M12 2v1',
}

export function Icon({ name, size = 20 }: { name: keyof typeof paths, size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}
