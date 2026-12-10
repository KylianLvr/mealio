import { describe, expect, test } from 'bun:test'
import type { LigneAchat } from '../server/utils/achats'
import {
  enregistrerFiche, enregistrerMenu, enregistrerProduits, mettreAuPlacard, ouvrirBase,
} from '../server/utils/base'
import { decouperIngredient } from '../server/utils/hellofresh'
import {
  REGLAGES_PAR_DEFAUT, ajouterALaSelection, enregistrerSemaine, libelleRayon, lireSemaine, normaliserReglages,
  quantiteLisible, recomposer, remplacer, retirerDeLaSelection, texteExport, validerSelection, vueSemaine,
} from '../server/utils/semaine'

describe('normaliserReglages', () => {
  test('valeurs par défaut quand rien n\'est donné', () => {
    expect(normaliserReglages(null)).toEqual(REGLAGES_PAR_DEFAUT)
  })
  test('borne les nombres et filtre les types inconnus', () => {
    expect(normaliserReglages({ budget: '45.5', personnes: 40, repas: 0, types: ['rapide', 'licorne'], magasin: 'lidl' }))
      .toEqual({ budget: 45.5, personnes: 12, repas: 1, doubles: false, types: ['rapide'], magasin: 'colruyt' })
  })
  test('portions doubles : 2 repas par recette, donc moins de recettes et deux fois les quantités', async () => {
    const { couverts, recettesVoulues, repasParRecette } = await import('../server/utils/semaine')
    const seul = normaliserReglages({ personnes: 1, repas: 7, doubles: true })
    expect(seul.doubles).toBe(true)
    expect([repasParRecette(seul), couverts(seul), recettesVoulues(seul)]).toEqual([2, 2, 4])
    const simple = normaliserReglages({ personnes: 3, repas: 5, doubles: 'oui' })
    expect([simple.doubles, couverts(simple), recettesVoulues(simple)]).toEqual([false, 3, 5])
  })
  test('tous les types cochés reviennent à aucun filtre', () => {
    expect(normaliserReglages({ types: ['rapide', 'classique', 'longue'] }).types).toEqual([])
  })
})

describe('libelleRayon', () => {
  test('nom lisible du rayon, fruits et légumes regroupés', () => {
    expect(libelleRayon('produits-laitiers-oeufs-et-beurre/beurre-margarine-et-creme')).toBe('Produits laitiers œufs et beurre')
    expect(libelleRayon('frais')).toBe('Fruits et légumes')
    expect(libelleRayon('pommes-de-terre-fruits-et-legumes/legumes-frais')).toBe('Fruits et légumes')
    expect(libelleRayon(null)).toBe('Autres')
    expect(libelleRayon('cereales-garnitures-et-toasts/x')).toBe('Céréales garnitures et toasts')
  })
})

function achat(champs: Partial<LigneAchat>): LigneAchat {
  return {
    produit: {
      magasin: 'aldi', id: '1', nom: 'Crème', marque: 'MILSANI', conditionnement: '250 g', prix: 1, prixDeBase: 4,
      uniteDeBase: 'kg', poidsPieceG: null, rayon: null, prixCorrige: false,
    },
    ingredients: ['Crème épaisse'], besoins: [{ ingredient: 'Crème épaisse', quantite: 100, unite: 'g' }], recettes: ['A'], besoin: 0.1, unite: 'kg', paquets: 1, cout: 1, coutUtilise: 0.4,
    fiabilite: 'ok', provisoire: false, ...champs,
  }
}

describe('quantiteLisible', () => {
  test('paquets, poids, volumes et pièces', () => {
    expect(quantiteLisible(achat({}))).toBe('1 paquet de 250 g')
    expect(quantiteLisible(achat({ paquets: 2 }))).toBe('2 paquets de 250 g')
    expect(quantiteLisible(achat({ paquets: null, besoin: 0.362 }))).toBe('≈ 360 g')
    expect(quantiteLisible(achat({ paquets: null, besoin: 1.25 }))).toBe('≈ 1,25 kg')
    expect(quantiteLisible(achat({ paquets: null, unite: 'l', besoin: 0.03 }))).toBe('≈ 30 ml')
    expect(quantiteLisible(achat({ paquets: null, unite: 'pièce', besoin: 2.4 }))).toBe('3 pièces')
  })
})

describe('texteExport', () => {
  const achats = { lignes: [achat({})], total: 1, totalUtilise: 0.4, manquants: [{ recette: 'A', ingredient: 'Sumac' }], placard: ['Sel'] }
  test('pour Colruyt : équivalents, interdiction de payer, placard et manquants', () => {
    const texte = texteExport(achats, { ...REGLAGES_PAR_DEFAUT, budget: 50 }, ['Pâtes'])
    expect(texte).toContain('https://www.collectandgo.be')
    expect(texte).toContain('livraison à domicile')
    expect(texte).toContain('le moins cher (Boni ou Everyday de préférence)')
    expect(texte).toContain('Ne valide PAS la commande et ne paie PAS')
    expect(texte).toContain('- [gisy] 100 g Crème épaisse (pour : A) — repère Aldi : Crème, 1 paquet de 250 g')
    expect(texte).toContain('cru s\'il est cuisiné')
    expect(texte).toContain('Budget visé : 50,00 € (mon estimation : 1,00 €)')
    expect(texte).toContain('ne pas acheter : Sel.')
    expect(texte).toContain('- [bl14] Sumac')
  })
  test('pour Aldi : une liste à emporter ; pour Delhaize : les produits exacts', () => {
    const aldi = texteExport(achats, { ...REGLAGES_PAR_DEFAUT, magasin: 'aldi' }, ['Pâtes'])
    expect(aldi).toContain('☐ Crème : 1 paquet de 250 g') // Aldi ne vend pas l'alimentaire en ligne : une liste, pas un panier
    expect(aldi).not.toContain('panier')
    expect(aldi).not.toContain('repère Aldi')
    const delhaize = texteExport(achats, { ...REGLAGES_PAR_DEFAUT, magasin: 'delhaize' }, ['Pâtes'])
    expect(delhaize).toContain('delhaize.be')
    expect(delhaize).toContain('Prends exactement ces produits')
  })
})

function baseAvecRecettes() {
  const base = ouvrirBase(':memory:')
  const maintenant = new Date('2026-12-04T10:00:00')
  const recette = (id: string, minutes: number) => ({
    id, nom: `Recette ${id}`, sousTitre: null, url: 'u', image: null, minutes, difficulte: 1,
    type: (minutes <= 20 ? 'rapide' : 'classique') as 'rapide' | 'classique', etiquettes: [],
  })
  enregistrerMenu(base, { semaine: '2026-W50', recettes: ['a', 'b', 'c', 'd'].map((id, i) => recette(id, 15 + i * 10)) })
  const fiches: Record<string, string[]> = {
    a: ['100 g Crème', '200 g Farfalle', '1 cs Huile'],
    b: ['150 g Crème', '200 g Farfalle'],
    c: ['250 g Saumon', '150 g Riz'],
    d: ['100 g Riz', '1 sachet(s) Sumac'],
  }
  for (const [id, lignes] of Object.entries(fiches)) {
    enregistrerFiche(base, id, { portions: 2, ingredients: lignes.map(decouperIngredient) }, maintenant)
  }
  enregistrerProduits(base, 'aldi', 'laitiers/creme', [
    { id: '1', nom: 'Crème', marque: null, conditionnement: '250 g', prix: 1, prixDeBase: 4, uniteDeBase: 'kg' },
  ], maintenant)
  enregistrerProduits(base, 'aldi', 'pates/pates', [
    { id: '2', nom: 'Farfalle', marque: null, conditionnement: '500 g', prix: 1, prixDeBase: 2, uniteDeBase: 'kg' },
    { id: '4', nom: 'Riz', marque: null, conditionnement: '1 kg', prix: 2, prixDeBase: 2, uniteDeBase: 'kg' },
  ], maintenant)
  enregistrerProduits(base, 'aldi', 'poisson/poisson', [
    { id: '3', nom: 'Saumon', marque: null, conditionnement: '250 g', prix: 6, prixDeBase: 24, uniteDeBase: 'kg' },
  ], maintenant)
  mettreAuPlacard(base, 'Huile', maintenant)
  return base
}

describe('la semaine dans la base', () => {
  test('sans rien d\'enregistré : réglages par défaut et menu vide', () => {
    const base = baseAvecRecettes()
    expect(lireSemaine(base)).toEqual({
      reglages: REGLAGES_PAR_DEFAUT, menu: [], verrouillees: [], coches: [], graine: 1, valide: false, coursesFaites: null, stockAvant: null,
    })
    expect(vueSemaine(base).menu).toEqual([])
  })

  test('recomposer remplit le menu, garde les verrouillées et vide les coches', () => {
    const base = baseAvecRecettes()
    enregistrerSemaine(base, { ...lireSemaine(base), reglages: { ...REGLAGES_PAR_DEFAUT, repas: 2 } })
    const premier = recomposer(base, 1)
    expect(premier.menu).toHaveLength(2)
    expect(premier.menu).not.toContain('d') // incomplète : le sumac n'a pas de prix

    enregistrerSemaine(base, { ...premier, verrouillees: ['c'], menu: ['c', premier.menu[0]!], coches: ['aldi|1'] })
    const second = recomposer(base, 2)
    expect(second.menu[0]).toBe('c')
    expect(second.coches).toEqual([])
  })

  test('choisir, retirer et valider sa sélection', () => {
    const base = baseAvecRecettes()
    expect(ajouterALaSelection(base, 'a').menu).toEqual(['a'])
    expect(ajouterALaSelection(base, 'a').menu).toEqual(['a']) // pas de doublon
    expect(ajouterALaSelection(base, 'inconnue').menu).toEqual(['a'])
    ajouterALaSelection(base, 'c')
    expect(validerSelection(base, true).valide).toBe(true)
    enregistrerSemaine(base, { ...lireSemaine(base), coches: ['aldi|1'] })
    // Changer la sélection la « dévalide » et vide les coches.
    expect(retirerDeLaSelection(base, 'a')).toMatchObject({ menu: ['c'], valide: false, coches: [] })
    retirerDeLaSelection(base, 'c')
    expect(validerSelection(base, true).valide).toBe(false) // sélection vide
  })

  test('remplacer change un seul jour', () => {
    const base = baseAvecRecettes()
    enregistrerSemaine(base, { ...lireSemaine(base), reglages: { ...REGLAGES_PAR_DEFAUT, repas: 2 }, menu: ['a', 'c'] })
    const apres = remplacer(base, 'a', 3)
    expect(apres.menu[1]).toBe('c')
    expect(apres.menu[0]).not.toBe('a')
    expect(apres.menu).toHaveLength(2)
  })

  test('la vue réunit menu, achats en paquets, partages et export', () => {
    const base = baseAvecRecettes()
    enregistrerSemaine(base, { ...lireSemaine(base), menu: ['a', 'b'] })
    const vue = vueSemaine(base)
    expect(vue.menu.map((r) => r.id)).toEqual(['a', 'b'])
    const creme = vue.achats.lignes.find((l) => l.produit.nom === 'Crème')!
    expect(creme).toMatchObject({ paquets: 1, rayon: 'Laitiers', quantite: '1 paquet de 250 g', cle: 'aldi|1' })
    expect(vue.achats.total).toBe(2) // 1 pot de crème + 1 paquet de farfalle partagé
    expect(vue.achats.placard).toEqual(['Huile'])
    expect(vue.partages.map((p) => p.produit).sort()).toEqual(['Crème', 'Farfalle'])
    expect(vue.export).toContain('Recette a ; Recette b')
  })
})

describe('htmlNotes', () => {
  test('un titre, un intertitre par rayon, une puce par produit, texte échappé', async () => {
    const { htmlNotes } = await import('../server/utils/semaine')
    const html = htmlNotes([
      { ...achat({}), rayon: 'Laitiers' },
      { ...achat({ produit: { ...achat({}).produit, nom: 'Sel & poivre <fin>' }, paquets: 2 }), rayon: 'Épicerie' },
    ], 'Colruyt', new Date('2026-12-06T10:00:00'))
    // Rayons dans l'ordre alphabétique français : « Épicerie » avant « Laitiers ».
    expect(html).toBe('<h1>Courses Colruyt du 6 décembre</h1>'
      + '<h3>Épicerie</h3><ul><li>Sel &amp; poivre &lt;fin&gt; — 2 paquets de 250 g</li></ul>'
      + '<h3>Laitiers</h3><ul><li>Crème — 1 paquet de 250 g</li></ul>')
  })
})

describe('« J\'ai fait mes courses » et le garde-manger', () => {
  test('les restes qui se gardent vont au garde-manger, une seule fois, et la liste de la semaine ne change pas', async () => {
    const { listerStock } = await import('../server/utils/base')
    const { marquerCoursesFaites, nouvelleSemaine } = await import('../server/utils/semaine')
    const base = baseAvecRecettes()
    // Le riz (rayon « pates ») se garde ; la crème (« laitiers ») non.
    enregistrerSemaine(base, { ...lireSemaine(base), reglages: { ...REGLAGES_PAR_DEFAUT, magasin: 'aldi' }, menu: ['c'] })
    expect(marquerCoursesFaites(base, new Date())).toBeNull() // pas encore validée
    validerSelection(base, true)
    const avant = vueSemaine(base).achats.total
    expect(marquerCoursesFaites(base, new Date())).toBe(1)
    expect(marquerCoursesFaites(base, new Date())).toBeNull() // déjà fait
    expect(listerStock(base, new Date()).map((e) => [e.produit.nom, Math.round(e.quantite * 1000)])).toEqual([['Riz', 850]])
    // La liste de cette semaine reste celle d'avant les courses.
    expect(vueSemaine(base).achats.total).toBe(avant)
    expect(vueSemaine(base).coursesFaites).not.toBeNull()

    // Semaine suivante : le riz vient du garde-manger.
    nouvelleSemaine(base)
    enregistrerSemaine(base, { ...lireSemaine(base), menu: ['d'] })
    const riz = vueSemaine(base).achats.lignes.find((l) => l.produit.nom === 'Riz')!
    expect(riz).toMatchObject({ paquets: 0, cout: 0 })
    expect(vueSemaine(base).gardeManger.map((g) => g.nom)).toEqual(['Riz'])
  })
})

describe('liste pour l\'agent avec le garde-manger', () => {
  test('ce qui vient entièrement du garde-manger n\'est pas réclamé', () => {
    const deja = achat({ paquets: 0, cout: 0, produit: { ...achat({}).produit, nom: 'Mayonnaise' } })
    const achats = { lignes: [achat({}), deja], total: 1, totalUtilise: 0.4, manquants: [], placard: ['Sel'], sans: [], valeurRestes: 0, stockNonUtilise: [] }
    const texte = texteExport(achats as any, { ...REGLAGES_PAR_DEFAUT, magasin: 'aldi' }, ['Pâtes'])
    expect(texte).toContain('☐ Crème')
    expect(texte).not.toContain('☐ Mayonnaise')
    expect(quantiteLisible(deja)).toBe('déjà chez toi')
  })
})

describe('resteLisible', () => {
  test('restes du garde-manger', async () => {
    const { resteLisible } = await import('../server/utils/semaine')
    expect(resteLisible(0.45, 'l')).toBe('≈ 450 ml')
    expect(resteLisible(1.25, 'kg')).toBe('≈ 1,25 kg')
    expect(resteLisible(3, 'pièce')).toBe('3 pièces')
    expect(resteLisible(0.4, 'paquet')).toBe('≈ 40 % d\'un paquet')
  })
})
