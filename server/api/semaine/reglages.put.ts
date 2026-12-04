// Enregistre les réglages de la semaine. Le menu n'est recomposé que sur demande.
import { enregistrerSemaine, lireSemaine, normaliserReglages, vueSemaine } from '../../utils/semaine'
import { laBase } from '../../utils/service'

export default defineEventHandler(async (event) => {
  const base = laBase()
  const reglages = normaliserReglages(await readBody(event))
  enregistrerSemaine(base, { ...lireSemaine(base), reglages })
  return vueSemaine(base)
})
