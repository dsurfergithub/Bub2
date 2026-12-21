import { useId } from 'react'

/** The app's bubble mark, same drawing as the home-screen icon (without the background). */
export default function Logo({ size = 32, className = '' }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg className={`logo ${className}`} width={size} height={size} viewBox="60 40 420 420" aria-hidden="true">
      <defs>
        <linearGradient id={`i${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f472b6" stopOpacity="0.55" />
          <stop offset="0.35" stopColor="#a78bfa" stopOpacity="0.35" />
          <stop offset="0.65" stopColor="#7cc4ff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#2dd4bf" stopOpacity="0.6" />
        </linearGradient>
        <radialGradient id={`b${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0.62" stopColor="#7cc4ff" stopOpacity="0.06" />
          <stop offset="0.9" stopColor="#9fd3ff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#d6ecff" stopOpacity="0.55" />
        </radialGradient>
        <linearGradient id={`r${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="0.5" stopColor="#b9dcff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#5eead4" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      <g className="logo-main">
        <circle cx="246" cy="284" r="150" fill={`url(#i${id})`} />
        <circle cx="246" cy="284" r="150" fill={`url(#b${id})`} />
        <circle cx="246" cy="284" r="148" fill="none" stroke={`url(#r${id})`} strokeWidth="9" />
        <path d="M150 232 A112 112 0 0 1 246 166" fill="none" stroke="#fff" strokeWidth="18" strokeLinecap="round" opacity="0.85" />
        <circle cx="142" cy="268" r="10" fill="#fff" opacity="0.8" />
      </g>
      <g className="logo-small">
        <circle cx="384" cy="132" r="40" fill={`url(#i${id})`} />
        <circle cx="384" cy="132" r="38.5" fill="none" stroke={`url(#r${id})`} strokeWidth="6" />
        <path d="M362 120 A26 26 0 0 1 380 106" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity="0.85" />
      </g>
      <g className="logo-tiny">
        <circle cx="440" cy="82" r="18" fill={`url(#i${id})`} />
        <circle cx="440" cy="82" r="17" fill="none" stroke={`url(#r${id})`} strokeWidth="4" />
      </g>
    </svg>
  )
}
