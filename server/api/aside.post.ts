// Confie les courses à l'agent du navigateur Aside, avec le même texte que
// « Copier pour l'IA » (qui lui interdit de valider la commande et de payer).
import { lancerAside } from '../utils/mac'
import { lireSemaine, vueSemaine } from '../utils/semaine'
import { laBase } from '../utils/service'

export default defineEventHandler(() => {
  const base = laBase()
  const etat = lireSemaine(base)
  if (!etat.valide) throw createError({ statusCode: 409, message: 'Valide d\'abord ta sélection.' })
  if (etat.reglages.magasin === 'aldi') throw createError({ statusCode: 409, message: 'Aldi ne vend pas l\'alimentaire en ligne.' })
  if (!lancerAside(vueSemaine(base).export)) throw createError({ statusCode: 404, message: 'Aside n\'est pas installé sur ce Mac.' })
  return { ok: true }
})
