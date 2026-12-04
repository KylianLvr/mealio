// Les recettes de la réserve, filtrables par type (rapide, classique, longue).
import { listerRecettes } from '../utils/base'
import { laBase } from '../utils/service'

const TYPES = ['rapide', 'classique', 'longue'] as const

export default defineEventHandler((event) => {
  const demande = getQuery(event).type
  const type = TYPES.find((t) => t === demande)
  return listerRecettes(laBase(), type)
})
