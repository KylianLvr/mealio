import { describe, expect, test } from 'bun:test'
import { semainesDeConservation } from '../server/utils/garde-manger'

const p = (nom: string, rayon: string | null, magasin = 'aldi') => ({ nom, rayon, magasin })

describe('ce qui se garde', () => {
  test('sauces et condiments entamés : 6 semaines', () => {
    expect(semainesDeConservation(p('Mayonnaise', 'sauces-epices-et-conserves/sauces-vinaigrettes-et-vinaigres'))).toBe(6)
    expect(semainesDeConservation(p('Sauce soja', null, 'delhaize'))).toBe(6)
  })
  test('épicerie sèche, conserves : 6 mois ; surgelés : 3 mois', () => {
    expect(semainesDeConservation(p('Épices en sachet', 'sauces-epices-et-conserves/epices-et-exhausteurs-de-gout'))).toBe(26)
    expect(semainesDeConservation(p('Riz', 'pates-riz-et-cuisine-du-monde/riz-et-couscous'))).toBe(26)
    expect(semainesDeConservation(p('Haricots verts', 'produits-surgeles/fruit-et-legumes-surgeles'))).toBe(12)
  })
  test('le frais ne se garde pas', () => {
    expect(semainesDeConservation(p('Feta grecque', 'fromages-charcuterie-et-tapas/fromage'))).toBeNull()
    expect(semainesDeConservation(p('Guacamole', 'fromages-charcuterie-et-tapas/tapas-et-sauces'))).toBeNull()
    expect(semainesDeConservation(p('Oignon', 'frais', 'estimation'))).toBeNull()
    expect(semainesDeConservation(p('Pâtes fraîches', 'pates-riz-et-cuisine-du-monde/pates-et-nouilles'))).toBeNull()
    expect(semainesDeConservation(p('Graines de grenade', 'chips-noix-et-fruits-secs/fruits-secs'))).toBeNull()
  })
})

describe('garde-manger dans la base', () => {
  async function preparer() {
    const b = await import('../server/utils/base')
    const { calculerAchats } = await import('../server/utils/achats')
    const base = b.ouvrirBase(':memory:')
    const maintenant = new Date('2026-12-06T10:00:00')
    b.enregistrerProduits(base, 'aldi', 'sauces-epices-et-conserves/sauces-vinaigrettes-et-vinaigres', [
      { id: 'mayo', nom: 'Mayonnaise', marque: null, conditionnement: '550 ml', prix: 2.2, prixDeBase: 4, uniteDeBase: 'l' },
    ], maintenant)
    b.enregistrerProduits(base, 'aldi', 'fromages-charcuterie-et-tapas/fromage', [
      { id: 'feta', nom: 'Feta', marque: null, conditionnement: '200 g', prix: 2, prixDeBase: 10, uniteDeBase: 'kg' },
    ], maintenant)
    b.ecrireMagasinChoisi(base, 'aldi')
    const produits = new Map(b.listerProduitsAvecPrix(base).map((p) => [p.nom, p]))
    // « Je n'en ai pas » : sinon 50 ml de mayonnaise passeraient pour une petite dose déjà chez toi.
    const choisir = (nom: string) => ({ statut: 'valide' as const, produit: produits.get(nom)!, aAcheter: true })
    const recette = { id: 'r', nom: 'R', portions: 2, lignes: [
      { brut: '50 ml Mayonnaise', nom: 'Mayonnaise', quantite: 50, unite: 'ml' },
      { brut: '50 g Feta', nom: 'Feta', quantite: 50, unite: 'g' },
    ] }
    return { b, base, maintenant, achats: (stock?: any) => calculerAchats([recette], 2, choisir, stock) }
  }

  test('après les courses, seuls les restes qui se gardent vont au garde-manger', async () => {
    const { b, base, maintenant, achats } = await preparer()
    expect(b.enregistrerCourses(base, achats(), maintenant)).toBe(1)
    const stock = b.listerStock(base, maintenant)
    expect(stock.map((e) => [e.produit.nom, Math.round(e.quantite * 1000)])).toEqual([['Mayonnaise', 500]]) // 550 − 50 ml
    expect(stock[0]!.expireLe).toBe(new Date('2027-01-17T10:00:00').toISOString()) // 6 semaines
  })

  test('la semaine suivante, le reste sert d\'abord et diminue ; il disparaît une fois périmé', async () => {
    const { b, base, maintenant, achats } = await preparer()
    b.enregistrerCourses(base, achats(), maintenant)
    const semaine2 = achats(b.lireStock(base, maintenant))
    expect(semaine2.lignes.find((l) => l.produit.nom === 'Mayonnaise')).toMatchObject({ paquets: 0, cout: 0 })
    b.enregistrerCourses(base, semaine2, maintenant)
    expect(Math.round(b.listerStock(base, maintenant)[0]!.quantite * 1000)).toBe(450)
    expect(b.listerStock(base, new Date('2027-02-01T10:00:00'))).toEqual([])
  })

  test('on peut retirer un reste à la main', async () => {
    const { b, base, maintenant, achats } = await preparer()
    b.enregistrerCourses(base, achats(), maintenant)
    b.retirerDuStock(base, 'aldi', 'mayo')
    expect(b.listerStock(base, maintenant)).toEqual([])
  })
})

describe('légumes et fruits de garde', () => {
  const g = (nom: string, magasin = 'perso', rayon: string | null = 'collect-and-go') => semainesDeConservation({ nom, rayon, magasin } as any)
  test('oignons, ail, pommes de terre, carottes et pommes se gardent 2 semaines', () => {
    for (const nom of ['Oignons', 'Oignons rouges', 'EVERYDAY Ail 250g', 'Pommes de terre mi-fermes', 'BONI carottes fines 500g', 'BONI pomme jonagold 6pc', 'Panais (en vrac)']) {
      expect([nom, g(nom)]).toEqual([nom, 2])
    }
  })
  test('pas le reste du frais, ni ce qui est râpé, en botte ou transformé', () => {
    for (const nom of ['BONI chou blanc rapé 250g', 'BONI Concombre Mini 400g', 'courgettes', 'radis botte', 'Carottes râpées', 'Oignons nouveaux', 'tomates en grappe', 'BONI Pousses d\'épinards 200g']) {
      expect([nom, g(nom)]).toEqual([nom, null])
    }
  })
  test('une estimation n\'a pas de vrai paquet : rien au garde-manger', () => {
    expect(g('Oignon', 'estimation', 'frais')).toBeNull()
  })
})
