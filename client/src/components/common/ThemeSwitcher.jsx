import { useTheme } from '../../context/ThemeContext.jsx'

const SunIcon = ({ size = 15 }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} style={{ width: size, height: size, flexShrink: 0 }} aria-hidden="true">
    <circle cx="12" cy="12" r="4.5" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" strokeLinecap="round" />
  </svg>
)

const MoonIcon = ({ size = 15 }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} style={{ width: size, height: size, flexShrink: 0 }} aria-hidden="true">
    <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const MonitorIcon = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} style={{ width: size, height: size, flexShrink: 0 }} aria-hidden="true">
    <rect x="2" y="3" width="20" height="14" rx="2" />
    <line x1="8" y1="21" x2="16" y2="21" />
    <line x1="12" y1="17" x2="12" y2="21" />
  </svg>
)

export default function ThemeSwitcher({ variant = 'icon', className = '' }) {
  const ctx = useTheme()
  if (!ctx) return null

  const { theme, isDark, setTheme, toggleTheme } = ctx

  if (variant === 'segmented') {
    const options = [
      { id: 'light', label: 'Light', Icon: SunIcon },
      { id: 'dark', label: 'Dark', Icon: MoonIcon },
      { id: 'system', label: 'Auto', Icon: MonitorIcon },
    ]
    return (
      <div className={`theme-segmented ${className}`.trim()} role="group" aria-label="Theme appearance">
        {options.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`theme-segmented-btn${theme === id ? ' active' : ''}`}
            aria-pressed={theme === id}
            onClick={() => setTheme(id)}
          >
            <Icon size={14} />
            <span>{label}</span>
          </button>
        ))}
      </div>
    )
  }

  return (
    <button
      type="button"
      className={`theme-toggle-btn ${className}`.trim()}
      onClick={toggleTheme}
      title={isDark ? 'Switch to Light theme' : 'Switch to Dark theme'}
      aria-label={isDark ? 'Switch to Light theme' : 'Switch to Dark theme'}
    >
      {isDark ? <SunIcon size={15} /> : <MoonIcon size={15} />}
      <span className="theme-toggle-label">{isDark ? 'Light' : 'Dark'}</span>
    </button>
  )
}
