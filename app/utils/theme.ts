// Le thème du site : clair, sombre, ou « auto » (celui du Mac). Le choix est
// gardé dans le navigateur ; app.vue l'applique avant le premier affichage.
export type Theme = 'auto' | 'clair' | 'sombre'
export const CLE_THEME = 'mealio-theme'

export function lireTheme(): Theme {
  try {
    const t = localStorage.getItem(CLE_THEME)
    return t === 'clair' || t === 'sombre' ? t : 'auto'
  } catch {
    return 'auto'
  }
}

/** Pose le thème sur la page (attribut data-theme de <html>). */
export function appliquerTheme(theme: Theme = lireTheme()) {
  const sombre = theme === 'sombre' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = sombre ? 'sombre' : 'clair'
}

export function choisirTheme(theme: Theme) {
  try {
    localStorage.setItem(CLE_THEME, theme)
  } catch { /* navigation privée : le choix vaut pour cette page */ }
  appliquerTheme(theme)
}
