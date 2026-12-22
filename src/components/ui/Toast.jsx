import { useEffect, useState } from 'react'

export function Toast({ message, onDone }) {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const t = setTimeout(() => { setVisible(false); setTimeout(onDone, 300) }, 3000)
    return () => clearTimeout(t)
  }, [])

  return (
    <div className={`fixed top-20 left-1/2 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 z-50 transition-all duration-300 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'}`}>
      <div role="status" className="bg-brand-900 text-white text-sm font-medium px-4 py-3 rounded-xl shadow-lg">
        {message}
      </div>
    </div>
  )
}
