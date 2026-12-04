// Commencer une nouvelle semaine : la sélection est vidée ; garde-manger, placard et réglages restent.
import { nouvelleSemaine } from '../../utils/semaine'
import { laBase } from '../../utils/service'

export default defineEventHandler(() => {
  nouvelleSemaine(laBase())
  return { ok: true }
})
