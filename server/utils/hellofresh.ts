// Lecture des pages HelloFresh. Ce fichier ne fait AUCUN appel réseau :
// il reçoit le texte d'une page (HTML) et en sort des données propres.
// C'est ce qui le rend facile à tester.

export type TypeRecette = 'rapide' | 'classique' | 'longue'

/** Une recette telle qu'elle apparaît dans le menu de la semaine (sans ingrédients). */
export interface RecetteMenu {
  id: string
  nom: string
  sousTitre: string | null
  url: string
  image: string | null
  minutes: number | null
  difficulte: number | null
  type: TypeRecette
  etiquettes: string[]
}

export interface Menu {
  /** Semaine HelloFresh, par exemple « 2026-W50 ». */
  semaine: string | null
  recettes: RecetteMenu[]
}

export interface Ingredient {
  /** La ligne d'origine, par exemple « 180 g Farfalle ». */
  brut: string
  /** null quand la recette dit « à votre convenance ». */
  quantite: number | null
  unite: string | null
  nom: string
}

export interface FicheRecette {
  /** Nombre de personnes pour lequel les quantités sont données. */
  portions: number
  ingredients: Ingredient[]
  /** Le contenu de la fiche (étapes, photos, nutrition…), quand la page le fournit. */
  details: DetailsRecette | null
}

export interface EtapeRecette {
  numero: number
  /** Texte de l'étape, une consigne par ligne. */
  consignes: string[]
  /** Chemins des photos de l'étape sur le service d'images HelloFresh. */
  photos: string[]
}

export interface DetailsRecette {
  etapes: EtapeRecette[]
  /** Photo de chaque ingrédient, par nom, et s'il est livré par HelloFresh (sinon : « à avoir chez soi »). */
  ingredients: { nom: string, photo: string | null, livre: boolean }[]
  /** Valeurs pour une portion. */
  nutrition: { nom: string, valeur: number, unite: string }[]
  allergenes: string[]
  ustensiles: string[]
  difficulte: number | null
}

/** Retire les balises HTML et les entités courantes d'un texte d'étape. */
export function texteSansHtml(html: string): string {
  return html
    .replace(/<\s*br\s*\/?>|<\/?p[^>]*>|<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    // « &amp; » d'abord : HelloFresh échappe parfois deux fois (« &amp;#39; »).
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, '\'').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+/g, ' ')
}

/** Lit le contenu complet d'une fiche dans les données embarquées de la page (bloc __NEXT_DATA__). */
export function extraireDetails(html: string, nomRecette?: string): DetailsRecette | null {
  const bloc = /<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s.exec(html)
  if (!bloc) return null
  let donnees: unknown
  try {
    donnees = JSON.parse(bloc[1]!)
  } catch {
    return null
  }
  const candidates: any[] = []
  const parcourir = (o: any) => {
    if (Array.isArray(o)) o.forEach(parcourir)
    else if (o && typeof o === 'object') {
      if (Array.isArray(o.steps) && Array.isArray(o.ingredients) && o.ingredients.length && Array.isArray(o.yields)) candidates.push(o)
      Object.values(o).forEach(parcourir)
    }
  }
  parcourir(donnees)
  const r = candidates.find((c) => !nomRecette || c.name === nomRecette) ?? candidates[0]
  if (!r) return null

  const noms = (liste: unknown) => (Array.isArray(liste) ? liste.map((x: any) => x?.name).filter((n: unknown): n is string => typeof n === 'string' && n.length > 0) : [])
  return {
    etapes: [...r.steps]
      .sort((a: any, b: any) => (a?.index ?? 0) - (b?.index ?? 0))
      .map((e: any, i: number) => ({
        numero: typeof e?.index === 'number' ? e.index : i + 1,
        consignes: texteSansHtml(String(e?.instructionsHTML ?? e?.instructions ?? ''))
          .split('\n').map((l) => l.trim()).filter(Boolean),
        photos: (Array.isArray(e?.images) ? e.images : []).map((im: any) => im?.path ?? im?.link).filter((c: unknown): c is string => typeof c === 'string'),
      }))
      .filter((e: EtapeRecette) => e.consignes.length > 0),
    ingredients: r.ingredients
      .filter((i: any) => typeof i?.name === 'string')
      .map((i: any) => ({ nom: i.name.trim(), photo: typeof i.imagePath === 'string' ? i.imagePath : null, livre: i.shipped !== false })),
    nutrition: (Array.isArray(r.nutrition) ? r.nutrition : [])
      .filter((n: any) => typeof n?.name === 'string' && typeof n?.amount === 'number')
      .map((n: any) => ({ nom: n.name, valeur: n.amount, unite: String(n.unit ?? '') })),
    allergenes: [...new Set(noms(r.allergens))],
    ustensiles: [...new Set(noms(r.utensils))],
    difficulte: typeof r.difficulty === 'number' ? r.difficulty : null,
  }
}

/** « PT25M » → 25, « PT1H10M » → 70. */
export function minutesDepuisDuree(duree: string | null | undefined): number | null {
  if (!duree) return null
  const morceaux = /^PT(?:(\d+)H)?(?:(\d+)M)?/.exec(duree)
  if (!morceaux || (morceaux[1] === undefined && morceaux[2] === undefined)) return null
  return Number(morceaux[1] ?? 0) * 60 + Number(morceaux[2] ?? 0)
}

/** Rapide : 20 min ou moins. Classique : jusqu'à 35 min. Longue : au-delà. */
export function typeDeRecette(minutes: number | null): TypeRecette {
  if (minutes === null) return 'classique'
  if (minutes <= 20) return 'rapide'
  if (minutes <= 35) return 'classique'
  return 'longue'
}

const FRACTIONS: Record<string, number> = {
  '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125,
}

/** Quelques unités restent en anglais sur les pages françaises de HelloFresh. */
const UNITES_TRADUITES: Record<string, string> = { head: 'pièce', roll: 'rouleau' }

/**
 * Découpe une ligne d'ingrédient HelloFresh en quantité, unité et nom.
 * « ½ pièce(s) Piment rouge » → 0.5, « pièce », « Piment rouge ».
 *
 * HelloFresh écrit les unités en minuscules et les noms avec une majuscule :
 * c'est ce qui permet de reconnaître « 1 Concentré de tomate » (pas d'unité).
 */
export function decouperIngredient(ligne: string): Ingredient {
  const brut = ligne.replace(/\s+/g, ' ').trim()

  const libre = /^à votre convenance\s+(.+)$/i.exec(brut)
  if (libre) return { brut, quantite: null, unite: null, nom: libre[1]! }

  const morceaux = /^(\d+(?:[.,]\d+)?)?\s*([½¼¾⅓⅔⅛])?\s*(.*)$/.exec(brut)!
  const aUneQuantite = morceaux[1] !== undefined || morceaux[2] !== undefined
  const entier = morceaux[1] ? Number(morceaux[1].replace(',', '.')) : 0
  const fraction = morceaux[2] ? FRACTIONS[morceaux[2]]! : 0
  const reste = morceaux[3] || brut

  const avecUnite = /^(\p{Ll}\S*)\s+(.+)$/u.exec(reste)
  const unite = avecUnite ? avecUnite[1]!.replace(/\(s\)$/, '') : null
  return {
    brut,
    quantite: aUneQuantite ? entier + fraction : null,
    unite: unite ? (UNITES_TRADUITES[unite] ?? unite) : null,
    nom: avecUnite ? avecUnite[2]! : reste,
  }
}

/** Lit la page « menu de la semaine » et rend la liste des recettes proposées. */
export function extraireMenu(html: string): Menu {
  const bloc = /<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s.exec(html)
  if (!bloc) throw new Error('Page de menu HelloFresh non reconnue : bloc de données introuvable.')

  const donnees = JSON.parse(bloc[1]!)
  const charge = donnees?.props?.pageProps?.ssrPayload
  const plats: any[] = charge?.courses
  if (!Array.isArray(plats)) throw new Error('Page de menu HelloFresh non reconnue : liste des plats introuvable.')

  const vues = new Set<string>()
  const recettes: RecetteMenu[] = []
  for (const plat of plats) {
    const r = plat?.recipe
    if (!r?.id || !r?.name || !r?.websiteUrl || vues.has(r.id)) continue
    vues.add(r.id)
    const minutes = minutesDepuisDuree(r.totalTime) ?? minutesDepuisDuree(r.prepTime)
    recettes.push({
      id: r.id,
      nom: r.name,
      sousTitre: r.headline || null,
      url: r.websiteUrl,
      image: r.imageLink || null,
      minutes,
      difficulte: typeof r.difficulty === 'number' ? r.difficulty : null,
      type: typeDeRecette(minutes),
      etiquettes: etiquettesLisibles(r.tags),
    })
  }
  return { semaine: charge.activeWeek ?? charge.currentWeek ?? null, recettes }
}

/** Garde les étiquettes destinées aux clients (« Rapido », « Végétarien ») et écarte les codes internes (« dinner-bowls »). */
function etiquettesLisibles(tags: unknown): string[] {
  if (!Array.isArray(tags)) return []
  const noms = tags
    .map((t) => (typeof t?.name === 'string' ? t.name.trim() : ''))
    .filter((nom) => nom && !/^[a-z0-9-]+$/.test(nom))
  return [...new Set(noms)]
}

/** Lit la page d'une recette et rend ses ingrédients, ou null si la page n'en contient pas. */
export function extraireFiche(html: string): FicheRecette | null {
  const blocs = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>(.*?)<\/script>/gis)
  for (const bloc of blocs) {
    let donnees: unknown
    try {
      donnees = JSON.parse(bloc[1]!.trim())
    } catch {
      continue
    }
    const recette = trouverRecette(donnees)
    const lignes = recette?.recipeIngredient
    if (!Array.isArray(lignes) || lignes.length === 0) continue
    return {
      portions: lirePortions(recette.recipeYield),
      ingredients: lignes.filter((l) => typeof l === 'string').map(decouperIngredient),
      details: extraireDetails(html, typeof recette.name === 'string' ? recette.name : undefined),
    }
  }
  return null
}

function trouverRecette(objet: any): any | null {
  if (Array.isArray(objet)) {
    for (const element of objet) {
      const trouvee = trouverRecette(element)
      if (trouvee) return trouvee
    }
    return null
  }
  if (!objet || typeof objet !== 'object') return null
  const types = Array.isArray(objet['@type']) ? objet['@type'] : [objet['@type']]
  if (types.includes('Recipe')) return objet
  return trouverRecette(objet['@graph'] ?? null)
}

function lirePortions(valeur: unknown): number {
  const texte = Array.isArray(valeur) ? String(valeur[0]) : String(valeur ?? '')
  const nombre = /\d+/.exec(texte)
  return nombre ? Number(nombre[0]) : 2
}
