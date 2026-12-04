// Envoie la liste de courses de la semaine dans l'app Notes du Mac.
import { creerNote } from '../utils/mac'
import { htmlNotes, lireSemaine, vueSemaine } from '../utils/semaine'
import { laBase } from '../utils/service'

const NOMS: Record<string, string> = { colruyt: 'Colruyt', aldi: 'Aldi', delhaize: 'Delhaize' }

export default defineEventHandler(async () => {
  const base = laBase()
  if (!lireSemaine(base).valide) throw createError({ statusCode: 409, message: 'Valide d\'abord ta sélection.' })
  const vue = vueSemaine(base)
  if (!vue.achats.lignes.length) throw createError({ statusCode: 409, message: 'La liste est vide.' })
  try {
    await creerNote(htmlNotes(vue.achats.lignes, NOMS[vue.reglages.magasin] ?? '', new Date()))
  } catch (erreur) {
    throw createError({ statusCode: 500, message: erreur instanceof Error ? erreur.message : String(erreur) })
  }
  return { ok: true }
})
