import { BriefcaseBusiness } from 'lucide-react'

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark"><BriefcaseBusiness size={20} strokeWidth={1.8} aria-hidden="true" /></span>
      <span>Role<span className="brand-accent">Track</span></span>
    </div>
  )
}
