// La semaine : tes réglages (budget, personnes, repas, types, magasin), le
// menu retenu et la liste de courses qui en découle. Tout est rangé dans la
// table « reglages », sous une seule clé.
import { CONSIGNE_RECAP, repereLigne } from './collectgo'
import type { LigneAchat, ListeAchats } from './achats'
import { type EntreeStock, type Stock, calculerAchats } from './achats'
import {
  type Base, type Magasin, MAGASINS, ecartColruyt, ecrireMagasinChoisi, ecrireReglage, enregistrerCourses, lireMagasinChoisi,
  lireRapports, lireReglage, lireStock, listerProduitsAvecPrix, listerStock,
} from './base'
import { preparerChoix, lireLignesParRecette, listerRecettesChiffrees } from './chiffrage'
import type { TypeRecette } from './hellofresh'
import { surMac, trouverAside } from './mac'
import { type Candidat, composerMenu } from './menu'

export const TYPES: TypeRecette[] = ['rapide', 'classique', 'longue']

export interface Reglages {
  budget: number
  personnes: number
  repas: number
  /** Vrai : chaque recette est cuisinée pour 2 repas (moins de recettes, des paquets mieux finis). */
  doubles: boolean
  /** Types acceptés ; vide = tous. */
  types: TypeRecette[]
  magasin: Magasin
}

export interface EtatSemaine {
  reglages: Reglages
  /** Identifiants des recettes du menu, dans l'ordre des jours. */
  menu: string[]
  /** Recettes que tu as verrouillées : « Recomposer » ne les touche pas. */
  verrouillees: string[]
  /** Produits déjà cochés dans la liste de courses (« magasin|id »). */
  coches: string[]
  graine: number
  /** Vrai une fois ta sélection validée : la liste de courses est alors calculée. */
  valide: boolean
  /** Date à laquelle tu as dit « J'ai fait mes courses » pour cette sélection, sinon null. */
  coursesFaites: string | null
  /**
   * Le garde-manger tel qu'il était avant ces courses : la liste de la semaine reste
   * calculée avec lui, sans compter comme « déjà chez toi » ce que tu viens d'acheter.
   */
  stockAvant: { cle: string, quantite: number, unite: string }[] | null
}

export const REGLAGES_PAR_DEFAUT: Reglages = { budget: 60, personnes: 2, repas: 5, doubles: false, types: [], magasin: 'colruyt' }
const CLE = 'semaine.etat'

const borner = (valeur: unknown, min: number, max: number, defaut: number) => {
  const nombre = Number(valeur)
  return Number.isFinite(nombre) ? Math.min(max, Math.max(min, nombre)) : defaut
}

/** Combien de repas donne une recette cuisinée : 2 en portions doubles, sinon 1. */
export const repasParRecette = (reglages: Pick<Reglages, 'doubles'>) => (reglages.doubles ? 2 : 1)
/** Le nombre de portions à cuisiner par recette : les personnes, fois les repas qu'elle doit couvrir. */
export const couverts = (reglages: Pick<Reglages, 'personnes' | 'doubles'>) => reglages.personnes * repasParRecette(reglages)
/** Le nombre de recettes qu'il faut pour couvrir les repas de la semaine. */
export const recettesVoulues = (reglages: Pick<Reglages, 'repas' | 'doubles'>) => Math.ceil(reglages.repas / repasParRecette(reglages))

/** Remet des réglages venus de l'écran dans des bornes raisonnables. */
export function normaliserReglages(entree: Partial<Record<keyof Reglages, unknown>> | null | undefined): Reglages {
  const d = REGLAGES_PAR_DEFAUT
  const types = Array.isArray(entree?.types) ? TYPES.filter((t) => (entree!.types as unknown[]).includes(t)) : d.types
  return {
    budget: Math.round(borner(entree?.budget, 5, 1000, d.budget) * 100) / 100,
    personnes: Math.round(borner(entree?.personnes, 1, 12, d.personnes)),
    repas: Math.round(borner(entree?.repas, 1, 14, d.repas)),
    doubles: entree?.doubles === true,
    // Tous les types cochés revient à n'en filtrer aucun.
    types: types.length === TYPES.length ? [] : types,
    magasin: MAGASINS.find((m) => m === entree?.magasin) ?? d.magasin,
  }
}

export function lireSemaine(base: Base): EtatSemaine {
  let brut: any = null
  try {
    brut = JSON.parse(lireReglage(base, CLE) ?? 'null')
  } catch {
    brut = null
  }
  const liste = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
  return {
    reglages: normaliserReglages({ ...brut?.reglages, magasin: lireMagasinChoisi(base) }),
    menu: liste(brut?.menu),
    verrouillees: liste(brut?.verrouillees),
    coches: liste(brut?.coches),
    graine: Number.isInteger(brut?.graine) ? brut.graine : 1,
    valide: brut?.valide === true,
    coursesFaites: typeof brut?.coursesFaites === 'string' ? brut.coursesFaites : null,
    stockAvant: Array.isArray(brut?.stockAvant) ? brut.stockAvant : null,
  }
}

export function enregistrerSemaine(base: Base, etat: EtatSemaine): void {
  ecrireMagasinChoisi(base, etat.reglages.magasin)
  ecrireReglage(base, CLE, JSON.stringify(etat))
}

/** Les recettes que le menu peut proposer, avec leurs lignes et le fait d'être complètes (tous les ingrédients ont un prix). */
export function lireCandidats(base: Base, choisir = preparerChoix(base)): Candidat[] {
  const lignes = lireLignesParRecette(base)
  const recettes = base.prepare(
    'select id, nom, portions, type from recettes where ingredients_lus_le is not null order by nom',
  ).all() as { id: string, nom: string, portions: number | null, type: TypeRecette }[]
  return recettes.map((r) => {
    const sesLignes = lignes.get(r.id) ?? []
    const complete = sesLignes.every((l) => {
      if (l.quantite === null) return true
      const choix = choisir(l.nom)
      return choix.statut === 'placard' || choix.statut === 'sans' || choix.produit !== null
    })
    return { id: r.id, nom: r.nom, portions: r.portions ?? 2, lignes: sesLignes, type: r.type, complete }
  })
}

/** Ajoute une recette à ta sélection ; la sélection change, donc elle n'est plus validée. */
export function ajouterALaSelection(base: Base, recetteId: string): EtatSemaine {
  const etat = lireSemaine(base)
  const existe = base.prepare('select 1 from recettes where id = ?').get(recetteId)
  if (!existe || etat.menu.includes(recetteId)) return etat
  const suivant = { ...etat, menu: [...etat.menu, recetteId], valide: false, coches: [], coursesFaites: null, stockAvant: null }
  enregistrerSemaine(base, suivant)
  return suivant
}

export function retirerDeLaSelection(base: Base, recetteId: string): EtatSemaine {
  const etat = lireSemaine(base)
  if (!etat.menu.includes(recetteId)) return etat
  const suivant = {
    ...etat,
    menu: etat.menu.filter((id) => id !== recetteId),
    verrouillees: etat.verrouillees.filter((id) => id !== recetteId),
    valide: false,
    coches: [],
    coursesFaites: null,
    stockAvant: null,
  }
  enregistrerSemaine(base, suivant)
  return suivant
}

/**
 * Le garde-manger à utiliser pour la liste de la semaine : celui d'avant les
 * courses si elles sont faites, sinon celui d'aujourd'hui.
 */
export function stockDeLaSemaine(base: Base, etat: EtatSemaine, maintenant: Date): Stock {
  if (!etat.coursesFaites || !etat.stockAvant) return lireStock(base, maintenant)
  const produits = new Map(listerProduitsAvecPrix(base).map((p) => [`${p.magasin}|${p.id}`, p]))
  const stock: Stock = new Map()
  for (const e of etat.stockAvant) {
    const produit = produits.get(e.cle)
    if (produit) stock.set(e.cle, { produit, quantite: e.quantite, unite: e.unite as EntreeStock['unite'] })
  }
  return stock
}

/** Les achats de la sélection, avec le garde-manger de la semaine. */
function achatsDeLaSelection(base: Base, etat: EtatSemaine, maintenant: Date) {
  const lignes = lireLignesParRecette(base)
  const recettes = base.prepare('select id, nom, portions from recettes').all() as { id: string, nom: string, portions: number | null }[]
  const parId = new Map(recettes.map((r) => [r.id, r]))
  const menu = etat.menu.map((id) => parId.get(id)).filter((r) => r !== undefined)
  return calculerAchats(
    menu.map((r) => ({ id: r.id, nom: r.nom, portions: r.portions ?? 2, lignes: lignes.get(r.id) ?? [] })),
    couverts(etat.reglages),
    preparerChoix(base),
    stockDeLaSemaine(base, etat, maintenant),
  )
}

/**
 * « J'ai fait mes courses » : les restes des produits qui se gardent vont au
 * garde-manger, pour les semaines suivantes. Une seule fois par sélection.
 * Rend le nombre de restes gardés, ou null si ce n'est pas possible.
 */
export function marquerCoursesFaites(base: Base, maintenant: Date): number | null {
  const etat = lireSemaine(base)
  if (!etat.valide || etat.coursesFaites) return null
  const avant = lireStock(base, maintenant)
  const achats = achatsDeLaSelection(base, etat, maintenant)
  const gardes = enregistrerCourses(base, achats, maintenant)
  enregistrerSemaine(base, {
    ...etat,
    coursesFaites: maintenant.toISOString(),
    stockAvant: [...avant.entries()].map(([cle, e]) => ({ cle, quantite: e.quantite, unite: e.unite })),
  })
  return gardes
}

/** Commencer une nouvelle semaine : sélection vidée ; garde-manger, placard et réglages restent. */
export function nouvelleSemaine(base: Base): EtatSemaine {
  const etat = lireSemaine(base)
  const suivant = { ...etat, menu: [], verrouillees: [], coches: [], valide: false, coursesFaites: null, stockAvant: null }
  enregistrerSemaine(base, suivant)
  return suivant
}

/** Valide (ou rouvre) ta sélection. Une sélection vide ne peut pas être validée. */
export function validerSelection(base: Base, valide: boolean): EtatSemaine {
  const etat = lireSemaine(base)
  const suivant = { ...etat, valide: valide && etat.menu.length > 0 }
  enregistrerSemaine(base, suivant)
  return suivant
}

/** Compose un nouveau menu en gardant les recettes verrouillées. Une nouvelle graine donne un autre tirage. */
export function recomposer(base: Base, nouvelleGraine: number): EtatSemaine {
  const etat = lireSemaine(base)
  const choisir = preparerChoix(base)
  const garder = etat.verrouillees.filter((id) => etat.menu.includes(id))
  const resultat = composerMenu(lireCandidats(base, choisir), { ...etat.reglages, personnes: couverts(etat.reglages), repas: recettesVoulues(etat.reglages), garder, graine: nouvelleGraine }, choisir)
  const suivant = { ...etat, menu: resultat.recettes, verrouillees: garder, coches: [], graine: nouvelleGraine }
  enregistrerSemaine(base, suivant)
  return suivant
}

/** Remplace une recette du menu par la meilleure autre, sans toucher aux autres jours. */
export function remplacer(base: Base, recetteId: string, graine: number): EtatSemaine {
  const etat = lireSemaine(base)
  const place = etat.menu.indexOf(recetteId)
  if (place === -1) return etat
  const choisir = preparerChoix(base)
  const autres = etat.menu.filter((id) => id !== recetteId)
  const resultat = composerMenu(
    lireCandidats(base, choisir),
    { ...etat.reglages, personnes: couverts(etat.reglages), repas: etat.menu.length, garder: autres, exclure: [recetteId], graine },
    choisir,
  )
  const nouvelle = resultat.recettes.find((id) => !autres.includes(id))
  const menu = [...etat.menu]
  if (nouvelle) menu[place] = nouvelle
  else menu.splice(place, 1)
  const suivant = { ...etat, menu, verrouillees: etat.verrouillees.filter((id) => id !== recetteId) }
  enregistrerSemaine(base, suivant)
  return suivant
}

/** Les noms de rayon viennent des adresses Aldi, sans accents : on les remet. */
const ACCENTS: Record<string, string> = {
  cereales: 'céréales', legumes: 'légumes', oeufs: 'œufs', pates: 'pâtes', surgeles: 'surgelés', epices: 'épices',
  vegetarien: 'végétarien', vegetalien: 'végétalien', prepares: 'préparés', biere: 'bière', the: 'thé', cafe: 'café',
  petillants: 'pétillants', fin: 'fin', annee: 'année', special: 'spécial', boulangerie: 'boulangerie',
}

/** Le nom de rayon affiché dans la liste de courses. */
export function libelleRayon(rayon: string | null): string {
  const tete = (rayon ?? '').split('/')[0] ?? ''
  if (tete === 'frais' || tete.startsWith('pommes-de-terre')) return 'Fruits et légumes'
  if (tete === 'delhaize') return 'Produits Delhaize'
  if (tete === 'collect-and-go') return 'Déjà achetés sur Collect&Go (prix réels)'
  if (!tete) return 'Autres'
  const texte = tete.split('-').map((mot) => ACCENTS[mot] ?? mot).join(' ')
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

const euros = (montant: number) => `${montant.toFixed(2).replace('.', ',')} €`

/** Quantité lisible d'une ligne d'achat : « 2 × Crème (250 g) », « ≈ 360 g », « 3 pièces ». */
export function quantiteLisible(ligne: LigneAchat): string {
  if (ligne.paquets === 0) return 'déjà chez toi'
  if (ligne.paquets !== null) {
    const etiquette = ligne.produit.conditionnement ? ` de ${ligne.produit.conditionnement}` : ''
    return `${ligne.paquets} paquet${ligne.paquets > 1 ? 's' : ''}${etiquette}`
  }
  if (ligne.unite === 'kg') return ligne.besoin >= 1 ? `≈ ${ligne.besoin.toFixed(2).replace('.', ',')} kg` : `≈ ${Math.max(5, Math.round(ligne.besoin * 1000 / 5) * 5)} g`
  if (ligne.unite === 'l') return ligne.besoin >= 1 ? `≈ ${ligne.besoin.toFixed(2).replace('.', ',')} l` : `≈ ${Math.max(5, Math.round(ligne.besoin * 1000 / 5) * 5)} ml`
  const pieces = Math.ceil(ligne.besoin - 1e-9)
  return `${pieces} pièce${pieces > 1 ? 's' : ''}`
}

const UNITES_RECETTE: Record<string, string> = { cs: 'c. à soupe', cc: 'c. à café' }
const FRACTIONS: [number, string][] = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']]

/** « 266,67 g » → « 265 g », « 1,5 pièce » → « 1 ½ pièce », sans quantité → « un peu de ». */
export function quantiteRecette(quantite: number | null, unite: string | null): string {
  if (quantite === null) return 'un peu de'
  const nomUnite = unite ? ` ${UNITES_RECETTE[unite] ?? unite}` : ''
  if (unite === 'g' || unite === 'ml') {
    const arrondi = quantite >= 20 ? Math.round(quantite / 5) * 5 : Math.round(quantite)
    return `${Math.max(1, arrondi)}${nomUnite}`
  }
  const entier = Math.floor(quantite + 1e-9)
  const reste = quantite - entier
  if (reste < 0.05) return `${entier}${nomUnite}`
  if (reste > 0.95) return `${entier + 1}${nomUnite}`
  const fraction = FRACTIONS.reduce((m, f) => (Math.abs(f[0] - reste) < Math.abs(m[0] - reste) ? f : m))
  return `${entier ? `${entier} ` : ''}${fraction[1]}${nomUnite}`
}

const NOMS_MAGASINS: Record<Magasin, { nom: string, site: string }> = {
  // Les courses en ligne Colruyt se font sur Collect&Go (retrait ou livraison), pas sur colruyt.be.
  colruyt: { nom: 'Colruyt', site: 'Collect&Go (https://www.collectandgo.be), le service de courses en ligne de Colruyt,' },
  aldi: { nom: 'Aldi', site: 'aldi.be' },
  delhaize: { nom: 'Delhaize', site: 'delhaize.be' },
}

/**
 * Le texte à donner à une IA qui remplit ton panier. Il dit clairement qu'elle
 * ne doit ni valider la commande ni payer : c'est toi qui le fais.
 */
export function texteExport(achats: ListeAchats, reglages: Reglages, recettes: string[]): string {
  const magasin = NOMS_MAGASINS[reglages.magasin]
  const aAcheter = achats.lignes.filter((l) => l.cout > 0 || l.paquets !== 0)
  const dejaLa = achats.lignes.filter((l) => !(l.cout > 0 || l.paquets !== 0)).map((l) => l.produit.nom)
  const lignes = aAcheter.map((l) => {
    if (reglages.magasin === 'colruyt') {
      // Pour Colruyt, on décrit le besoin des recettes : les noms de produits Aldi égarent l'agent.
      const besoins = l.besoins.map((b) => `${quantiteRecette(b.quantite, b.unite)} ${b.ingredient}`).join(' + ')
      const indication = l.produit.rayon === 'collect-and-go'
        ? `déjà acheté : ${l.produit.nom}, ${quantiteLisible(l)}`
        : `repère Aldi : ${l.produit.nom}, ${quantiteLisible(l)}`
      return `- [${repereLigne(l.ingredients)}] ${besoins} (pour : ${l.recettes.join(', ')}) — ${indication}`
    }
    const marque = l.produit.marque ? ` (${l.produit.marque})` : ''
    return `- ${l.produit.nom}${marque} : ${quantiteLisible(l)} — pour ${l.ingredients.join(', ')}`
  })

  // Aldi Belgique ne vend pas l'alimentaire en ligne : pas de panier à remplir, juste une liste à emporter.
  if (reglages.magasin === 'aldi') {
    return [
      `Liste de courses Aldi — ${recettes.length * repasParRecette(reglages)} repas pour ${reglages.personnes} personne${reglages.personnes > 1 ? 's' : ''}, estimation ${euros(achats.total)} (budget ${euros(reglages.budget)}).`,
      '',
      ...achats.lignes.filter((l) => l.cout > 0 || l.paquets !== 0).map((l) => `☐ ${l.produit.nom} : ${quantiteLisible(l)}`),
      ...(achats.manquants.length
        ? ['', `À trouver en plus : ${[...new Set(achats.manquants.map((m) => m.ingredient))].join(', ')}.`]
        : []),
      '',
      `Menu : ${recettes.join(' ; ')}.`,
    ].join('\n')
  }
  const consignes = reglages.magasin === 'colruyt'
    ? [
        'Va sur https://www.collectandgo.be (et non sur colruyt.be, où l\'on ne peut pas commander) et connecte-toi à mon compte.',
        'Je veux être livré à domicile : si le site demande un mode de retrait, choisis la livraison à domicile, mais ne réserve aucun créneau.',
        'Chaque ligne décrit ce dont mes recettes ont besoin (quantité totale et nom de l\'ingrédient). Choisis chez Colruyt le produit qui correspond vraiment à cet ingrédient : cru s\'il est cuisiné (pas de viande déjà cuite ou en tranches), nature s\'il n\'est pas précisé (pas fumé, pas aromatisé), le moins cher (Boni ou Everyday de préférence), dans le plus petit format qui couvre la quantité.',
        'Le « repère Aldi » n\'est qu\'une indication de prix et de format, pas le produit à chercher. « Déjà acheté » est le produit Colruyt pris la dernière fois : reprends-le s\'il existe encore.',
        'Si l\'ingrédient exact n\'existe pas, prends l\'équivalent le plus proche pour le même usage en cuisine plutôt que de le sauter (ex. « fromage à la grecque » = feta, « haricots noirs » → haricots rouges, « graines de courge » → pépins de courge ou graines de tournesol), et signale-le.',
        'Pour les fruits et légumes, prends la quantité indiquée ou le plus petit conditionnement qui la couvre.',
      ]
    : ['Prends exactement ces produits, ou le plus proche s\'il n\'est plus disponible.'] // Delhaize
  return [
    `Remplis mon panier sur ${magasin.site} avec la liste ci-dessous.`,
    '',
    'Règles :',
    ...consignes.map((c) => `- ${c}`),
    '- Si un produit est introuvable, saute-le et note-le dans ton résumé.',
    '- Ne valide PAS la commande et ne paie PAS : je vérifie et je paie moi-même.',
    `- Budget visé : ${euros(reglages.budget)} (mon estimation : ${euros(achats.total)}). Préviens-moi si le panier dépasse le budget.`,
    '',
    `Menu (${recettes.length * repasParRecette(reglages)} repas pour ${reglages.personnes} personne${reglages.personnes > 1 ? 's' : ''}${reglages.doubles ? ', chaque recette cuisinée pour 2 repas' : ''}) : ${recettes.join(' ; ')}.`,
    '',
    'Liste :',
    ...lignes,
    ...(achats.placard.length || dejaLa.length
      ? ['', `Déjà à la maison, ne pas acheter : ${[...achats.placard, ...dejaLa].join(', ')}.`]
      : []),
    ...(achats.manquants.length
      ? ['', 'À chercher en plus (je n\'ai pas de prix, prends le plus petit format) :',
          ...[...new Set(achats.manquants.map((m) => m.ingredient))].map((i) => (reglages.magasin === 'colruyt' ? `- [${repereLigne([i])}] ${i}` : `- ${i}`))]
      : []),
    '',
    reglages.magasin === 'colruyt' ? CONSIGNE_RECAP : 'À la fin, donne-moi le total du panier et la liste de ce que tu as remplacé ou sauté.',
  ].join('\n')
}

/**
 * La liste de courses pour l'app Notes, en HTML simple : un titre, un intertitre
 * par rayon, une puce par produit avec sa quantité.
 */
export function htmlNotes(lignes: (LigneAchat & { rayon: string })[], magasin: string, aujourdHui: Date): string {
  const echapper = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const date = aujourdHui.toLocaleDateString('fr-BE', { day: 'numeric', month: 'long' })
  const rayons = new Map<string, LigneAchat[]>()
  // Ce qui vient entièrement du garde-manger n'est pas à acheter.
  for (const l of lignes.filter((x) => x.cout > 0 || x.paquets !== 0)) rayons.set(l.rayon, [...(rayons.get(l.rayon) ?? []), l])
  const blocs = [...rayons.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([rayon, articles]) =>
    `<h3>${echapper(rayon)}</h3><ul>${articles.map((l) => `<li>${echapper(l.produit.nom)} — ${echapper(quantiteLisible(l))}</li>`).join('')}</ul>`)
  return `<h1>Courses ${echapper(magasin)} du ${echapper(date)}</h1>${blocs.join('')}`
}

/** Un reste du garde-manger, lisible : « ≈ 450 ml », « ≈ 850 g », « 3 pièces », « ≈ 40 % d'un paquet ». */
export function resteLisible(quantite: number, unite: string): string {
  if (unite === 'kg' || unite === 'l') {
    const petit = unite === 'kg' ? 'g' : 'ml'
    return quantite >= 1 ? `≈ ${quantite.toFixed(2).replace('.', ',')} ${unite}` : `≈ ${Math.max(5, Math.round(quantite * 1000 / 5) * 5)} ${petit}`
  }
  if (unite === 'pièce') return `${Math.round(quantite)} pièce${Math.round(quantite) > 1 ? 's' : ''}`
  return quantite >= 1 ? `≈ ${Math.round(quantite * 10) / 10} paquet${quantite >= 2 ? 's' : ''}` : `≈ ${Math.round(quantite * 100)} % d'un paquet`
}

/** Tout ce que l'écran de la semaine affiche. */
export function vueSemaine(base: Base) {
  const etat = lireSemaine(base)
  const personnes = couverts(etat.reglages)
  const chiffrees = new Map(listerRecettesChiffrees(base, personnes).map((r) => [r.id, r]))
  const menu = etat.menu.map((id) => chiffrees.get(id)).filter((r) => r !== undefined)

  const maintenant = new Date()
  const achats = achatsDeLaSelection(base, etat, maintenant)

  // Anti-gaspillage : les produits que plusieurs recettes se partagent.
  const partages = achats.lignes
    .filter((l) => l.recettes.length > 1)
    .map((l) => ({ produit: l.produit.nom, recettes: l.recettes }))

  return {
    reglages: etat.reglages,
    valide: etat.valide,
    coursesFaites: etat.coursesFaites,
    // Le garde-manger d'aujourd'hui (pour ⚙ et l'écran Courses).
    gardeManger: listerStock(base, maintenant).map((e) => ({
      magasin: e.produit.magasin, id: e.produit.id, nom: e.produit.nom, quantite: resteLisible(e.quantite, e.unite), expireLe: e.expireLe,
    })),
    verrouillees: etat.verrouillees.filter((id) => etat.menu.includes(id)),
    coches: etat.coches,
    menu: menu.map((r) => ({
      id: r.id, nom: r.nom, sousTitre: r.sousTitre, image: r.image, url: r.url, minutes: r.minutes, type: r.type,
      etiquettes: r.etiquettes,
      cout: r.cout,
    })),
    achats: {
      ...achats,
      lignes: achats.lignes.map((l) => ({
        ...l, cle: `${l.produit.magasin}|${l.produit.id}`, rayon: libelleRayon(l.produit.rayon), quantite: quantiteLisible(l),
      })),
    },
    partages,
    export: texteExport(achats, etat.reglages, menu.map((r) => r.nom)),
    // Ce que ce Mac sait faire : envoyer dans Notes, confier les courses à Aside.
    possible: { notes: surMac, aside: trouverAside() !== null },
    // Ce que Mealio a appris de tes vrais paniers Colruyt.
    colruyt: { ecart: ecartColruyt(base), paniers: lireRapports(base).length },
  }
}
