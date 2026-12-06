import { watchEffect } from 'vue'
import { useSettingsStore } from '@/stores/settings'

const THEME_COLOR = { bright: '#eef4fa', night: '#101827' } as const

/** Applies the saved appearance (Night by default) to <html> and the browser/PWA title bar. */
export function applyThemeFromSettings() {
  const settings = useSettingsStore()
  watchEffect(() => {
    const appearance = settings.settings.appearance === 'bright' ? 'bright' : 'night'
    document.documentElement.classList.toggle('theme-bright', appearance === 'bright')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[appearance])
  })
}

export function toggleAppearance() {
  const settings = useSettingsStore()
  return settings.update({ appearance: settings.settings.appearance === 'bright' ? 'night' : 'bright' })
}
