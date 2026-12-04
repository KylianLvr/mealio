// Les ingrédients d'une recette.
import { lireIngredients } from '../../utils/base'
import { laBase } from '../../utils/service'

export default defineEventHandler((event) => lireIngredients(laBase(), getRouterParam(event, 'id') ?? ''))
