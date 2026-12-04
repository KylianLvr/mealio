// Recettes d'autres sites que HelloFresh (Jow, Marmiton), lues dans leur format
// standard (schema.org/Recipe). Ce fichier ne fait aucun appel réseau : il lit
// une page et dit si la recette convient (« plat du quotidien, simple, bien noté »).
import type { DetailsRecette, Ingredient, TypeRecette } from './hellofresh'
import { minutesDepuisDuree, texteSansHtml, typeDeRecette } from './hellofresh'

export type Source = 'jow' | 'marmiton'

/** Unités écrites de mille façons par les sites, ramenées à celles de Mealio. */
const UNITES: [RegExp, string][] = [
  [/^(kg|kilos?|kilogrammes?)$/i, 'kg'],
  [/^(g|gr|grammes?)$/i, 'g'],
  [/^(mg)$/i, 'mg'],
  [/^(l|litres?)$/i, 'l'],
  [/^(dl)$/i, 'dl'],
  [/^(cl)$/i, 'cl'],
  [/^(ml)$/i, 'ml'],
  [/^(c\.?\s?à\.?\s?s\.?|càs|cas|cs|cuill[eè]res?\s+à\s+soupe|c\.?\s?s\.?)$/i, 'cs'],
  [/^(c\.?\s?à\.?\s?c\.?|càc|cac|cc|cuill[eè]res?\s+à\s+caf[ée]|c\.?\s?c\.?)$/i, 'cc'],
  [/^(gou\.?|gousses?)$/i, 'gousse'],
  [/^(pinc[ée]es?|pinc\.)$/i, 'pincée'],
  [/^(tranches?|tran\.)$/i, 'tranche'],
  [/^(quartiers?)$/i, 'quartier'],
  [/^(bo[iî]tes?)$/i, 'boîte'],
  [/^(sachets?)$/i, 'sachet'],
  [/^(bottes?|bouquets?|bou\.)$/i, 'bouquet'],
  [/^(brins?)$/i, 'brin'],
  [/^(feuilles?)$/i, 'feuille'],
  [/^(pots?)$/i, 'pot'],
  [/^(bouteilles?)$/i, 'bouteille'],
  [/^(paquets?)$/i, 'paquet'],
  [/^(pi[eè]ces?|pc|pcs)$/i, 'pièce'],
  [/^(verres?)$/i, 'verre'],
  [/^(poign[ée]es?)$/i, 'poignée'],
]
/** Unités en plusieurs mots, à reconnaître avant de découper en mots. */
const UNITES_LONGUES = /^(cuill[eè]res?\s+à\s+(?:soupe|caf[ée])|c\.\s?à\s?[sc]\.?)\s+/i

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 }

/** Lit « 1.5 », « 1,5 », « 1/2 », « 1 1/2 », « ½ » au début d'une ligne. */
function lireQuantite(texte: string): { quantite: number | null, reste: string } {
  // « 1 1/2 » ou « 1/2 »
  const fraction = /^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)\s*/.exec(texte)
  if (fraction && Number(fraction[3]) > 0) {
    return { quantite: Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3]), reste: texte.slice(fraction[0].length) }
  }
  // « 1.5 », « 1,5 », « 1½ », « ½ »
  const m = /^(\d+(?:[.,]\d+)?)?\s*([½¼¾⅓⅔])?\s*/.exec(texte)
  if (!m || (!m[1] && !m[2])) return { quantite: null, reste: texte }
  const quantite = (m[1] ? Number(m[1].replace(',', '.')) : 0) + (m[2] ? FRACTIONS[m[2]]! : 0)
  return { quantite, reste: texte.slice(m[0].length) }
}

/** Les morceaux qui changent le produit à acheter : « Poulet (pilon) » se dit « Pilon de poulet ». */
const MORCEAUX = /^(pilons?|cuisses?|hauts? de cuisses?|filets?|escalopes?|blancs?|steaks?|c[ôo]tes?|[ée]minc[ée]s?|lardons?|aiguillettes?|r[ôo]ti|pav[ée]s?|dos)$/i
/** Les précisions qui changent le rayon : « Ail (semoule) » est de l'ail en poudre. */
const EN_POUDRE = /^(semoule|moulue?s?|en poudre|poudre)$/i

/** Garde ce qui compte dans la parenthèse de Jow avant qu'elle soit retirée. */
function precisionUtile(nom: string): string {
  const m = /^([^(]+?)\s*\(([^)]+)\)\s*$/.exec(nom.trim())
  if (!m) return nom
  const [, base, precision] = m as unknown as [string, string, string]
  const p = precision.trim()
  if (MORCEAUX.test(p)) return `${p.charAt(0).toUpperCase()}${p.slice(1)} de ${base.toLowerCase()}`
  if (EN_POUDRE.test(p)) return `${base} en poudre`
  return nom
}

/** « de lardons » → « lardons », « d'huile » → « huile » ; parenthèses retirées ; majuscule au début. */
function nettoyerNom(nom: string): string {
  const propre = nom
    .replace(/\([^)]*\)/g, ' ')
    .replace(/^(de\s+la\s+|de\s+l['’]\s*|des\s+|du\s+|de\s+|d['’]\s*)/i, '')
    // « Lieu noir d'environ 400 g », « Saumon coupé en dés », « Crème épaisse ou liquide »
    .replace(/\s+(d['’]environ|environ|coup[ée]e?s?|[ée]minc[ée]e?s?|en d[ée]s|en rondelles|pour\s|ou\s).*$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s,;.]+$/, '')
    .trim()
  return propre.charAt(0).toUpperCase() + propre.slice(1)
}

/**
 * Découpe une ligne d'ingrédient écrite librement :
 * « 1.5 kg de courgettes », « 1/2 gou. Ail », « 8 càs Parmesan (râpé) », « 1 oeuf », « Sel, poivre ».
 */
export function decouperIngredientLibre(ligne: string): Ingredient {
  const brut = ligne.replace(/\s+/g, ' ').trim()
  const { quantite, reste } = lireQuantite(brut)
  let unite: string | null = null
  let nom = reste
  const longue = UNITES_LONGUES.exec(reste)
  if (longue) {
    unite = UNITES.find(([motif]) => motif.test(longue[1]!.trim()))?.[1] ?? null
    nom = reste.slice(longue[0].length)
  } else {
    const premier = /^(\S+)\s+(.+)$/.exec(reste)
    const trouvee = premier ? UNITES.find(([motif]) => motif.test(premier[1]!)) : undefined
    if (premier && trouvee) {
      unite = trouvee[1]
      nom = premier[2]!
    }
  }
  // « 1 gousse d'ail » : la gousse est la pièce d'ail ; « 1 verre de lait » ≈ 200 ml.
  let q = quantite
  if (unite === 'gousse') unite = 'pièce'
  if (unite === 'verre' && q !== null) { q = q * 200; unite = 'ml' }
  if (unite === 'dl' && q !== null) { q = q * 100; unite = 'ml' }
  if (unite === 'mg' && q !== null) { q = q / 1000; unite = 'g' }
  if (unite === 'poignée' && q !== null) { q = q * 30; unite = 'g' }
  if (unite === 'bouteille' && q !== null) { q = q * 750; unite = 'ml' }
  // « 70 concentré de tomates » : l'unité oubliée est presque toujours le gramme.
  if (unite === null && q !== null && q >= 30) unite = 'g'
  // « 1 quartier de citron » : un quart de citron.
  if (unite === 'quartier') { q = q === null ? null : q / 4; unite = null }
  return { brut, quantite: q, unite, nom: nettoyerNom(precisionUtile(nom)) || brut }
}

/** Une recette lue sur un site, prête à entrer dans la réserve. */
export interface RecetteWeb {
  source: Source
  id: string
  nom: string
  sousTitre: string | null
  url: string
  image: string | null
  minutes: number | null
  type: TypeRecette
  portions: number
  ingredients: Ingredient[]
  etiquettes: string[]
  categorie: string | null
  note: number | null
  avis: number
  details: DetailsRecette
}

/** Trouve l'objet Recipe, où qu'il soit dans les blocs de données de la page. */
function trouverRecipe(html: string): any | null {
  for (const bloc of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>(.*?)<\/script>/gis)) {
    let donnees: unknown
    try {
      donnees = JSON.parse(bloc[1]!.trim())
    } catch {
      continue
    }
    const pile: unknown[] = [donnees]
    while (pile.length) {
      const o = pile.pop() as any
      if (Array.isArray(o)) pile.push(...o)
      else if (o && typeof o === 'object') {
        const types = Array.isArray(o['@type']) ? o['@type'] : [o['@type']]
        if (types.includes('Recipe')) return o
        if (o['@graph']) pile.push(o['@graph'])
      }
    }
  }
  return null
}

const premiereImage = (image: unknown): string | null => {
  if (typeof image === 'string') return image
  if (Array.isArray(image)) {
    // Jow donne plusieurs formats : on préfère le paysage 4/3 en jpg, comme les cartes.
    const paysage = image.find((i) => typeof i === 'string' && i.includes('1024x768') && !i.endsWith('.webp'))
    return paysage ?? premiereImage(image[0])
  }
  if (image && typeof image === 'object' && typeof (image as any).url === 'string') return (image as any).url
  return null
}

function lireEtapes(instructions: unknown): DetailsRecette['etapes'] {
  const etapes: DetailsRecette['etapes'] = []
  const ajouter = (texte: string) => {
    const consignes = texteSansHtml(texte).split('\n')
      .map((l) => l.replace(/\*?Consultez nos tips[^.]*\.?/i, '').trim())
      .filter((l) => l && !l.startsWith('*'))
    if (consignes.length) etapes.push({ numero: etapes.length + 1, consignes, photos: [] })
  }
  const parcourir = (o: any) => {
    if (typeof o === 'string') ajouter(o)
    else if (Array.isArray(o)) o.forEach(parcourir)
    else if (o?.['@type'] === 'HowToSection') parcourir(o.itemListElement)
    else if (typeof o?.text === 'string') ajouter(o.text)
  }
  parcourir(instructions)
  return etapes
}

const lireNombre = (v: unknown) => {
  const n = Number(String(v ?? '').replace(',', '.').replace(/[^\d.]/g, ''))
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Les étiquettes utiles affichées sur la carte (« Bon marché », « Très facile », « Italienne »…). */
function etiquettesDe(r: any): string[] {
  const motsCles = String(Array.isArray(r.keywords) ? r.keywords.join(',') : r.keywords ?? '').split(',').map((m) => m.trim())
  const utiles = motsCles.filter((m) => /^(très facile|facile|bon marché|végétarien|vegan|rapide)$/i.test(m))
    .map((m) => m.charAt(0).toUpperCase() + m.slice(1))
  const cuisine = Array.isArray(r.recipeCuisine) ? r.recipeCuisine[0] : r.recipeCuisine
  if (typeof cuisine === 'string' && cuisine && !/fran[cç]aise/i.test(cuisine)) utiles.push(cuisine)
  return [...new Set(utiles)].slice(0, 3)
}

/** « jow:<nom-de-la-page> » ou « marmiton:<numéro> », tiré de l'adresse de la recette. */
export function identifiantWeb(source: Source, url: string): string {
  const fin = source === 'marmiton'
    ? /_(\d+)\.aspx/.exec(url)?.[1]
    : /\/recipes\/([a-z0-9-]+)/.exec(url)?.[1]
  return `${source}:${fin ?? url}`
}

/** Lit une page de recette. Rend null si la page ne contient pas de recette exploitable. */
export function lireRecetteWeb(html: string, source: Source, url: string): RecetteWeb | null {
  const r = trouverRecipe(html)
  const lignes = r?.recipeIngredient
  if (!r || typeof r.name !== 'string' || !Array.isArray(lignes) || lignes.length === 0) return null

  const minutes = minutesDepuisDuree(r.totalTime) ?? (() => {
    const p = minutesDepuisDuree(r.prepTime)
    const c = minutesDepuisDuree(r.cookTime)
    return p === null && c === null ? null : (p ?? 0) + (c ?? 0)
  })()
  const portions = lireNombre(Array.isArray(r.recipeYield) ? r.recipeYield[0] : r.recipeYield) ?? 2
  const calories = lireNombre(r.nutrition?.calories)
  const proteines = lireNombre(r.nutrition?.proteinContent)
  const categorie = Array.isArray(r.recipeCategory) ? r.recipeCategory.join(', ') : r.recipeCategory ?? null
  const description = typeof r.description === 'string' ? texteSansHtml(r.description).split('\n')[0]!.trim() : ''

  return {
    source,
    id: identifiantWeb(source, url),
    nom: r.name.replace(/\s*:\s*la meilleure recette\s*$/i, '').replace(/\s*:\s*recette facile\s*$/i, '').trim(),
    sousTitre: description && description.length <= 120 ? description : null,
    url,
    image: premiereImage(r.image),
    minutes,
    type: typeDeRecette(minutes),
    portions: Math.round(portions),
    ingredients: lignes.filter((l: unknown) => typeof l === 'string' && l.trim()).map(decouperIngredientLibre),
    etiquettes: etiquettesDe(r),
    categorie,
    note: lireNombre(r.aggregateRating?.ratingValue),
    avis: lireNombre(r.aggregateRating?.reviewCount ?? r.aggregateRating?.ratingCount) ?? 0,
    details: {
      etapes: lireEtapes(r.recipeInstructions),
      ingredients: [],
      nutrition: [
        ...(calories ? [{ nom: 'Calories', valeur: calories, unite: 'kcal' }] : []),
        ...(proteines ? [{ nom: 'Protéines', valeur: proteines, unite: 'g' }] : []),
      ],
      allergenes: [],
      ustensiles: [],
      difficulte: null,
    },
  }
}

/** Ce qui n'est pas un plat du quotidien. */
const PAS_UN_PLAT = /dessert|g[âa]teau|cake|tarte sucr|cookie|biscuit|cr[êe]pe|boisson|cocktail|smoothie|ap[ée]ro|petit[- ]d[ée]j|brunch|go[uû]ter|confiture|sauce|condiment|pain\b|glace|entremets|b[ûu]che|confiserie|chocolat|porridge|pancake|muffin|brownie|tiramisu|mousse|compote|crumble|clafoutis|granola/i
/** Jamais un plat, même avec du poulet dedans : « Marinade pour brochettes de poulet ». */
const JAMAIS_UN_PLAT = /^(marinade|dip|tartinade|vinaigrette|sauce)\b/i

/** Ce qui n'est pas du quotidien (prix, rareté) : on laisse ces recettes aux jours de fête. */
const PAS_DU_QUOTIDIEN = /langouste|homard|saint[- ]jacques|st[- ]jacques|foie gras|caviar|truffe|rognon|ris de veau|grenouille|gibier|chevreuil|magret/i

/**
 * « Plat du quotidien, simple et bien noté » : plat principal, 3 à 12 ingrédients,
 * 45 minutes au plus, une photo, et une bonne note (4/5 au moins, avec assez d'avis).
 */
export function recetteConvient(r: RecetteWeb): boolean {
  if (r.categorie && PAS_UN_PLAT.test(r.categorie)) return false
  if (JAMAIS_UN_PLAT.test(r.nom)) return false
  // Les recettes pour un robot précis (Thermomix, Cookeo…) : tout le monde n'en a pas.
  if (/thermomix|cookeo|monsieur cuisine|companion|i-?cook/i.test(r.nom)) return false
  if (PAS_UN_PLAT.test(r.nom) && !/plat|poulet|b[œoe]uf|porc|poisson|p[âa]tes|riz|l[ée]gumes/i.test(r.nom)) return false
  if (r.source === 'marmiton' && !/plat/i.test(r.categorie ?? '')) return false
  if (PAS_DU_QUOTIDIEN.test(r.nom) || r.ingredients.some((i) => PAS_DU_QUOTIDIEN.test(i.nom))) return false
  if (r.ingredients.length < 3 || r.ingredients.length > 12) return false
  if (r.minutes === null || r.minutes > 45) return false
  if (!r.image) return false
  if (r.note === null || r.note < 4 || r.avis < (r.source === 'marmiton' ? 10 : 20)) return false
  return true
}

/** Les recettes Jow listées dans son plan de site (fichier XML). */
export function liensJow(planDuSite: string): string[] {
  return [...new Set([...planDuSite.matchAll(/<loc>(https:\/\/jow\.fr\/recipes\/[a-z0-9-]+)<\/loc>/g)].map((m) => m[1]!))]
}

/** Les recettes listées sur une page de catégorie Marmiton. */
export function liensMarmiton(page: string): string[] {
  return [...new Set([...page.matchAll(/\/recettes\/recette_[a-z0-9_-]+\.aspx/g)].map((m) => `https://www.marmiton.org${m[0]}`))]
}
