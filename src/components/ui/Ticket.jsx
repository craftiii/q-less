/** Yellow paper ticket with a tear line. ground = colour behind it, needed for the punched holes */
export function Ticket({ top, bottom, ground, className = '' }) {
  return (
    <div className={`overflow-hidden rounded-2xl bg-ticket-400 text-brand-900 ${className}`} style={{ '--ground': ground }}>
      {top}
      <div className="perforation" />
      {bottom}
    </div>
  )
}
