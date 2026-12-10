// Ce que Mealio sait faire avec les apps de ton Mac : envoyer la liste dans
// Notes, et confier les courses à l'agent du navigateur Aside. Rien de tout ça
// n'existe ailleurs que sur macOS.
import { execFile, spawn } from 'node:child_process'
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const surMac = process.platform === 'darwin'

/** La commande « aside » si elle est installée (le site lancé par l'app n'a pas le PATH du Terminal). */
export function trouverAside(): string | null {
  if (!surMac) return null
  const chemins = [join(homedir(), '.local/bin/aside'), '/opt/homebrew/bin/aside', '/usr/local/bin/aside']
  return chemins.find((c) => existsSync(c)) ?? null
}

/**
 * Lance une session de l'agent Aside avec cette demande, sans attendre la fin :
 * Aside s'ouvre et travaille dans ton navigateur. Ce qu'il écrit va dans
 * ~/Library/Logs/Mealio/aside.log. Rend faux si Aside n'est pas installé.
 */
export function lancerAside(demande: string): boolean {
  const aside = trouverAside()
  if (!aside) return false
  const logs = join(homedir(), 'Library/Logs/Mealio')
  mkdirSync(logs, { recursive: true })
  const journal = openSync(join(logs, 'aside.log'), 'a')
  const session = spawn(aside, ['exec', demande], { detached: true, stdio: ['ignore', journal, journal] })
  session.unref()
  return true
}

/** La fin du journal de l'agent Aside (sa dernière réponse s'y trouve), ou '' s'il n'existe pas. */
export function finDuJournalAside(octets = 200_000): string {
  const chemin = join(homedir(), 'Library/Logs/Mealio/aside.log')
  if (!existsSync(chemin)) return ''
  const fichier = openSync(chemin, 'r')
  try {
    const taille = fstatSync(fichier).size
    const tampon = Buffer.alloc(Math.min(octets, taille))
    readSync(fichier, tampon, 0, tampon.length, taille - tampon.length)
    return tampon.toString('utf8')
  } finally {
    closeSync(fichier)
  }
}

/** Échappe un texte pour le mettre dans du HTML. */
export function enHtml(texte: string): string {
  return texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/**
 * Crée une note dans l'app Notes (dans son dossier par défaut ; si Notes est
 * synchronisé avec iCloud, elle arrive aussi sur ton téléphone). La première
 * fois, macOS demande l'autorisation de piloter Notes.
 */
export function creerNote(html: string): Promise<void> {
  return new Promise((reussi, echec) => {
    if (!surMac) {
      echec(new Error('Notes n\'existe que sur Mac.'))
      return
    }
    execFile('osascript', [
      '-e', 'on run argv',
      '-e', 'tell application "Notes" to make new note with properties {body:(item 1 of argv)}',
      '-e', 'end run',
      html,
    ], { timeout: 60_000 }, (erreur, _sortie, messages) => {
      if (!erreur) reussi()
      else if (/-1743|not authori[sz]ed|pas autoris/i.test(String(messages))) {
        echec(new Error('Mealio n\'a pas le droit de piloter Notes : autorise-le dans Réglages Système › Confidentialité et sécurité › Automatisation.'))
      } else echec(new Error(String(messages || erreur.message).trim()))
    })
  })
}
