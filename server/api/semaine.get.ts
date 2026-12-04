// Tout l'écran de la semaine : réglages, menu, liste de courses, export.
import { vueSemaine } from '../utils/semaine'
import { laBase } from '../utils/service'

export default defineEventHandler(() => vueSemaine(laBase()))
