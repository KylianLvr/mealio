// La base de données : un simple fichier SQLite sur le Mac.
// « node:sqlite » est fourni d'origine par Node et par Bun, rien à installer.
import { DatabaseSync } from 'node:sqlite'
import type { ProduitMagasin } from './aldi'
import type { FicheRecette, Menu, TypeRecette } from './hellofresh'

export type Base = DatabaseSync

const SCHEMA = `
  create table if not exists recettes (
    id                text primary key,
    nom               text not null,
    sous_titre        text,
    url               text not null,
    image             text,
    minutes           integer,
    difficulte        integer,
    type              text not null,
    etiquettes        text not null default '[]',
    portions          integer,
    premiere_semaine  text,
    derniere_semaine  text,
    ingredients_lus_le text
  );
  create table if not exists ingredients (
    id          integer primary key autoincrement,
    recette_id  text not null references recettes(id) on delete cascade,
    position    integer not null,
    brut        text not null,
    quantite    real,
    unite       text,
    nom         text not null
  );
  create index if not exists ingredients_par_recette on ingredients(recette_id);
  create table if not exists produits (
    magasin         text not null,
    id              text not null,
    nom             text not null,
    marque          text,
    conditionnement text,
    prix            real,
    prix_base       real,
    unite_base      text,
    rayon           text not null,
    lu_le           text not null,
    primary key (magasin, id)
  );
  create table if not exists reglages (
    cle    text primary key,
    valeur text not null
  );
`

/** Ouvre la base (« :memory: » pour les tests) et crée les tables si besoin. */
export function ouvrirBase(chemin: string): Base {
  const base = new DatabaseSync(chemin)
  base.exec('pragma foreign_keys = on')
  base.exec(SCHEMA)
  return base
}

/**
 * Ajoute les recettes du menu à la réserve. Une recette déjà connue est mise
 * à jour mais garde ses ingrédients et sa première semaine d'apparition.
 * Rend le nombre de recettes nouvelles.
 */
export function enregistrerMenu(base: Base, menu: Menu): number {
  const connue = base.prepare('select 1 from recettes where id = ?')
  const ajouter = base.prepare(`
    insert into recettes (id, nom, sous_titre, url, image, minutes, difficulte, type, etiquettes, premiere_semaine, derniere_semaine)
    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    on conflict(id) do update set
      nom = excluded.nom, sous_titre = excluded.sous_titre, url = excluded.url, image = excluded.image,
      minutes = excluded.minutes, difficulte = excluded.difficulte, type = excluded.type,
      etiquettes = excluded.etiquettes, derniere_semaine = excluded.derniere_semaine
  `)
  let nouvelles = 0
  base.exec('begin')
  try {
    for (const r of menu.recettes) {
      if (!connue.get(r.id)) nouvelles++
      ajouter.run(r.id, r.nom, r.sousTitre, r.url, r.image, r.minutes, r.difficulte, r.type,
        JSON.stringify(r.etiquettes), menu.semaine, menu.semaine)
    }
    base.exec('commit')
  } catch (erreur) {
    base.exec('rollback')
    throw erreur
  }
  return nouvelles
}

/** Les recettes dont la fiche (ingrédients) n'a pas encore été lue. */
export function recettesSansIngredients(base: Base): { id: string, url: string }[] {
  return base.prepare('select id, url from recettes where ingredients_lus_le is null order by nom').all() as any
}

/** Enregistre les ingrédients d'une recette, en remplaçant les anciens. */
export function enregistrerFiche(base: Base, recetteId: string, fiche: FicheRecette, maintenant: Date): void {
  const ajouter = base.prepare(
    'insert into ingredients (recette_id, position, brut, quantite, unite, nom) values (?, ?, ?, ?, ?, ?)',
  )
  base.exec('begin')
  try {
    base.prepare('delete from ingredients where recette_id = ?').run(recetteId)
    fiche.ingredients.forEach((i, position) => {
      ajouter.run(recetteId, position, i.brut, i.quantite, i.unite, i.nom)
    })
    base.prepare('update recettes set portions = ?, ingredients_lus_le = ? where id = ?')
      .run(fiche.portions, maintenant.toISOString(), recetteId)
    base.exec('commit')
  } catch (erreur) {
    base.exec('rollback')
    throw erreur
  }
}

export interface RecetteReserve {
  id: string
  nom: string
  sousTitre: string | null
  url: string
  image: string | null
  minutes: number | null
  difficulte: number | null
  type: TypeRecette
  etiquettes: string[]
  portions: number | null
  premiereSemaine: string | null
  derniereSemaine: string | null
  nbIngredients: number
}

/** Les recettes utilisables (ingrédients connus), les plus récentes d'abord. */
export function listerRecettes(base: Base, type?: TypeRecette): RecetteReserve[] {
  const lignes = base.prepare(`
    select r.*, (select count(*) from ingredients i where i.recette_id = r.id) as nb_ingredients
    from recettes r
    where r.ingredients_lus_le is not null and (? is null or r.type = ?)
    order by r.derniere_semaine desc, r.nom
  `).all(type ?? null, type ?? null) as any[]
  return lignes.map((l) => ({
    id: l.id,
    nom: l.nom,
    sousTitre: l.sous_titre,
    url: l.url,
    image: l.image,
    minutes: l.minutes,
    difficulte: l.difficulte,
    type: l.type,
    etiquettes: JSON.parse(l.etiquettes),
    portions: l.portions,
    premiereSemaine: l.premiere_semaine,
    derniereSemaine: l.derniere_semaine,
    nbIngredients: l.nb_ingredients,
  }))
}

export function lireIngredients(base: Base, recetteId: string) {
  return base.prepare(
    'select brut, quantite, unite, nom from ingredients where recette_id = ? order by position',
  ).all(recetteId) as { brut: string, quantite: number | null, unite: string | null, nom: string }[]
}

export function lireReglage(base: Base, cle: string): string | null {
  const ligne = base.prepare('select valeur from reglages where cle = ?').get(cle) as { valeur: string } | undefined
  return ligne?.valeur ?? null
}

export function ecrireReglage(base: Base, cle: string, valeur: string): void {
  base.prepare(
    'insert into reglages (cle, valeur) values (?, ?) on conflict(cle) do update set valeur = excluded.valeur',
  ).run(cle, valeur)
}

/** Enregistre les produits d'un rayon ; un produit déjà connu voit son prix mis à jour. */
export function enregistrerProduits(base: Base, magasin: string, rayon: string, produits: ProduitMagasin[], maintenant: Date): void {
  const ajouter = base.prepare(`
    insert into produits (magasin, id, nom, marque, conditionnement, prix, prix_base, unite_base, rayon, lu_le)
    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    on conflict(magasin, id) do update set
      nom = excluded.nom, marque = excluded.marque, conditionnement = excluded.conditionnement,
      prix = excluded.prix, prix_base = excluded.prix_base, unite_base = excluded.unite_base,
      rayon = excluded.rayon, lu_le = excluded.lu_le
  `)
  const instant = maintenant.toISOString()
  base.exec('begin')
  try {
    for (const p of produits) {
      ajouter.run(magasin, p.id, p.nom, p.marque, p.conditionnement, p.prix, p.prixDeBase, p.uniteDeBase, rayon, instant)
    }
    base.exec('commit')
  } catch (erreur) {
    base.exec('rollback')
    throw erreur
  }
}

/** Retire les produits qui n'ont pas été revus depuis cette date (ils ont quitté l'assortiment). */
export function retirerProduitsDisparus(base: Base, magasin: string, depuis: Date): number {
  const bilan = base.prepare('delete from produits where magasin = ? and lu_le < ?').run(magasin, depuis.toISOString())
  return Number(bilan.changes)
}

export function compterProduits(base: Base, magasin: string): { total: number, avecPrix: number } {
  const ligne = base.prepare(
    'select count(*) as total, count(prix) as avec_prix from produits where magasin = ?',
  ).get(magasin) as { total: number, avec_prix: number }
  return { total: ligne.total, avecPrix: ligne.avec_prix }
}
