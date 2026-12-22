const tones = {
  light: 'bg-gray-50',
  dark: 'bg-brand-700 text-white',
  ticket: 'bg-ticket-400 text-brand-900',
}

/** wide = use the room on a tablet, for screens with several columns */
export function AppShell({ children, tone = 'light', wide = false }) {
  return (
    <div className={`min-h-full flex flex-col ${tones[tone]}`}>
      <div className={`flex-1 flex flex-col w-full mx-auto ${wide ? 'max-w-6xl' : 'max-w-md'}`}>
        {children}
      </div>
    </div>
  )
}
