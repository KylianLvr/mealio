// Les recettes de la réserve avec leur coût estimé, filtrables par type.
import { lirePersonnes, listerRecettesChiffrees } from '../utils/chiffrage'
import { laBase } from '../utils/service'

const TYPES = ['rapide', 'classique', 'longue'] as const

export default defineEventHandler((event) => {
  const demande = getQuery(event)
  const type = TYPES.find((t) => t === demande.type)
  return listerRecettesChiffrees(laBase(), lirePersonnes(demande.personnes), type)
})
