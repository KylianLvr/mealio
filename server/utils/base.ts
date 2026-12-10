// La base de données : un simple fichier SQLite sur le Mac.
// « node:sqlite » est fourni d'origine par Node et par Bun, rien à installer.
import { DatabaseSync } from 'node:sqlite'
import type { EntreeStock, ListeAchats, Stock } from './achats'
import type { ProduitMagasin } from './aldi'
import type { UniteBesoin } from './cout'
import { semainesDeConservation } from './garde-manger'
import type { DetailsRecette, FicheRecette, Menu, TypeRecette } from './hellofresh'
import type { RecetteWeb } from './recettes-web'
import type { Revision } from './revision'

export type Base = DatabaseSync

/** Version 1 : recettes, ingrédients, réglages, produits. */
const SCHEMA_V1 = `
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

/** Version 2 : poids moyen d'une pièce (un oignon, une carotte) et liens ingrédient → produit. */
const SCHEMA_V2 = `
  alter table produits add column poids_piece_g real;
  create table liens (
    ingredient text primary key,
    magasin    text not null,
    produit_id text not null,
    valide_le  text not null
  );
`

/**
 * Les versions successives de la base. On n'en modifie jamais une existante :
 * pour changer la base, on ajoute une version à la fin. Chaque base retient
 * le numéro de la dernière version qu'elle a reçue.
 */
/** Version 3 : le placard, c'est-à-dire les ingrédients que tu as toujours à la maison. */
const SCHEMA_V3 = `
  create table placard (
    ingredient text primary key,
    ajoute_le  text not null
  );
`

/**
 * Version 4 : tes corrections. Le prix corrigé remplace le prix lu (au kilo, au
 * litre ou à la pièce si le produit en a un, sinon le prix du paquet), et le
 * poids corrigé remplace le poids supposé d'une pièce.
 */
const SCHEMA_V4 = `
  create table corrections (
    magasin       text not null,
    produit_id    text not null,
    prix_corrige  real,
    poids_piece_g real,
    corrige_le    text not null,
    primary key (magasin, produit_id)
  );
`

/**
 * Version 5 : un produit validé par famille de magasins. Les produits Aldi
 * servent aussi à estimer Colruyt (famille « aldi ») ; Delhaize a ses propres
 * produits (famille « delhaize »). Les liens déjà validés rejoignent la famille Aldi.
 */
const SCHEMA_V5 = `
  create table liens_v5 (
    famille    text not null,
    ingredient text not null,
    magasin    text not null,
    produit_id text not null,
    valide_le  text not null,
    primary key (famille, ingredient)
  );
  insert into liens_v5 (famille, ingredient, magasin, produit_id, valide_le)
    select 'aldi', ingredient, magasin, produit_id, valide_le from liens;
  drop table liens;
  alter table liens_v5 rename to liens;
`

/** Version 6 : le contenu complet de la fiche (étapes, photos, nutrition, allergènes, ustensiles), en JSON. */
const SCHEMA_V6 = `
  alter table recettes add column details text;
`

/** Version 7 : les ingrédients dont tu te passes (introuvables, jamais achetés ni comptés). */
const SCHEMA_V7 = `
  create table sans_lui (
    ingredient text primary key,
    ajoute_le  text not null
  );
`

/**
 * Version 8 : les semaines de chaque recette. Une recette peut revenir d'une
 * semaine à l'autre ; on garde toutes ses semaines pour les archives.
 */
const SCHEMA_V8 = `
  create table semaines_recettes (
    semaine    text not null,
    recette_id text not null references recettes(id) on delete cascade,
    primary key (semaine, recette_id)
  );
  insert or ignore into semaines_recettes (semaine, recette_id)
    select premiere_semaine, id from recettes where premiere_semaine is not null;
  insert or ignore into semaines_recettes (semaine, recette_id)
    select derniere_semaine, id from recettes where derniere_semaine is not null;
`

/** Version 9 : le garde-manger, ce qui reste des paquets qui se gardent après les courses. */
const SCHEMA_V9 = `
  create table stock (
    magasin    text not null,
    produit_id text not null,
    quantite   real not null,
    unite      text not null,
    mis_le     text not null,
    expire_le  text not null,
    primary key (magasin, produit_id)
  );
`

/**
 * Version 10 : d'où vient la recette (HelloFresh, Jow, Marmiton), et sa note
 * sur ce site (sur 5) avec le nombre d'avis.
 */
const SCHEMA_V10 = `
  alter table recettes add column source text not null default 'hellofresh';
  alter table recettes add column note real;
  alter table recettes add column avis integer;
`

/**
 * Version 11 : les recettes revisitées. Pour chaque recette relue : « revisitee »
 * (avec ses ingrédients, ses étapes et la liste de ce qui a changé) ou « inchangee ».
 * La recette d'origine reste intacte dans ses tables.
 */
const SCHEMA_V11 = `
  create table revisions (
    recette_id  text primary key references recettes(id) on delete cascade,
    statut      text not null,
    ingredients text not null default '[]',
    etapes      text not null default '[]',
    changements text not null default '[]',
    faite_le    text not null
  );
`

/**
 * Version 12 : tous les noms d'ingrédients, ceux des recettes d'origine et ceux des
 * recettes revisitées, pour pouvoir les relier à un produit ou les mettre au placard.
 */
const SCHEMA_V12 = `
  create view tous_ingredients as
    select nom from ingredients
    union all
    select json_extract(j.value, '$.nom') as nom
    from revisions r, json_each(r.ingredients) j
    where r.statut = 'revisitee';
`

const VERSIONS = [SCHEMA_V1, SCHEMA_V2, SCHEMA_V3, SCHEMA_V4, SCHEMA_V5, SCHEMA_V6, SCHEMA_V7, SCHEMA_V8, SCHEMA_V9, SCHEMA_V10, SCHEMA_V11, SCHEMA_V12]

/** Ouvre la base (« :memory: » pour les tests) et l'amène à la dernière version. */
export function ouvrirBase(chemin: string): Base {
  const base = new DatabaseSync(chemin)
  base.exec('pragma foreign_keys = on')
  const { user_version: actuelle } = base.prepare('pragma user_version').get() as { user_version: number }
  for (let numero = actuelle; numero < VERSIONS.length; numero++) {
    base.exec('begin')
    try {
      base.exec(VERSIONS[numero]!)
      base.exec(`pragma user_version = ${numero + 1}`)
      base.exec('commit')
    } catch (erreur) {
      base.exec('rollback')
      throw erreur
    }
  }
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
  const rattacher = base.prepare('insert or ignore into semaines_recettes (semaine, recette_id) values (?, ?)')
  let nouvelles = 0
  base.exec('begin')
  try {
    for (const r of menu.recettes) {
      if (!connue.get(r.id)) nouvelles++
      ajouter.run(r.id, r.nom, r.sousTitre, r.url, r.image, r.minutes, r.difficulte, r.type,
        JSON.stringify(r.etiquettes), menu.semaine, menu.semaine)
      if (menu.semaine) rattacher.run(menu.semaine, r.id)
    }
    base.exec('commit')
  } catch (erreur) {
    base.exec('rollback')
    throw erreur
  }
  return nouvelles
}

/** Les semaines connues, les plus récentes d'abord, avec leur nombre de recettes. */
export function listerSemaines(base: Base): { semaine: string, nombre: number }[] {
  return base.prepare(
    'select semaine, count(*) as nombre from semaines_recettes group by semaine order by semaine desc',
  ).all() as { semaine: string, nombre: number }[]
}

/** Les recettes d'une semaine (identifiants). */
export function recettesDeLaSemaine(base: Base, semaine: string): Set<string> {
  const lignes = base.prepare('select recette_id from semaines_recettes where semaine = ?').all(semaine) as { recette_id: string }[]
  return new Set(lignes.map((l) => l.recette_id))
}

/** Les recettes dont la fiche n'a pas encore été lue, ou lue avant qu'on en garde le contenu complet. */
export function recettesSansIngredients(base: Base): { id: string, url: string }[] {
  return base.prepare("select id, url from recettes where source = 'hellofresh' and (ingredients_lus_le is null or details is null) order by nom").all() as any
}

/** Le contenu complet d'une fiche, s'il a été lu. */
export function lireDetails(base: Base, recetteId: string): DetailsRecette | null {
  const ligne = base.prepare('select details from recettes where id = ?').get(recetteId) as { details: string | null } | undefined
  if (!ligne?.details) return null
  try {
    return JSON.parse(ligne.details)
  } catch {
    return null
  }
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
    // Une fiche sans contenu complet est notée '{}' : elle ne sera pas relue en boucle.
    base.prepare('update recettes set portions = ?, ingredients_lus_le = ?, details = ? where id = ?')
      .run(fiche.portions, maintenant.toISOString(), JSON.stringify(fiche.details ?? {}), recetteId)
    base.exec('commit')
  } catch (erreur) {
    base.exec('rollback')
    throw erreur
  }
}

/**
 * Ajoute une recette d'un autre site (Jow, Marmiton) avec ses ingrédients et sa
 * fiche, et la range dans la semaine donnée. Rend vrai si elle est nouvelle.
 */
export function enregistrerRecetteWeb(base: Base, r: RecetteWeb, semaine: string | null, maintenant: Date): boolean {
  const nouvelle = !base.prepare('select 1 from recettes where id = ?').get(r.id)
  base.exec('begin')
  try {
    base.prepare(`
      insert into recettes (id, nom, sous_titre, url, image, minutes, difficulte, type, etiquettes, premiere_semaine, derniere_semaine, source, note, avis)
      values (?, ?, ?, ?, ?, ?, null, ?, ?, ?, ?, ?, ?, ?)
      on conflict(id) do update set
        nom = excluded.nom, sous_titre = excluded.sous_titre, url = excluded.url, image = excluded.image,
        minutes = excluded.minutes, type = excluded.type, etiquettes = excluded.etiquettes,
        derniere_semaine = coalesce(excluded.derniere_semaine, recettes.derniere_semaine),
        note = excluded.note, avis = excluded.avis
    `).run(r.id, r.nom, r.sousTitre, r.url, r.image, r.minutes, r.type, JSON.stringify(r.etiquettes),
      semaine, semaine, r.source, r.note, r.avis)
    if (semaine) base.prepare('insert or ignore into semaines_recettes (semaine, recette_id) values (?, ?)').run(semaine, r.id)
    base.exec('commit')
  } catch (erreur) {
    base.exec('rollback')
    throw erreur
  }
  enregistrerFiche(base, r.id, { portions: r.portions, ingredients: r.ingredients, details: r.details }, maintenant)
  return nouvelle
}

/** Les identifiants déjà connus d'une source (pour ne pas relire deux fois la même page). */
export function recettesConnues(base: Base, source: string): Set<string> {
  const lignes = base.prepare('select id from recettes where source = ?').all(source) as { id: string }[]
  return new Set(lignes.map((l) => l.id))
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
  /** Le site d'origine : 'hellofresh', 'jow' ou 'marmiton'. */
  source: string
  /** Note sur le site d'origine (sur 5) et nombre d'avis, quand le site en donne. */
  note: number | null
  avis: number | null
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
    source: l.source,
    note: l.note,
    avis: l.avis,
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

export interface Produit {
  magasin: string
  id: string
  nom: string
  marque: string | null
  conditionnement: string | null
  prix: number | null
  prixDeBase: number | null
  uniteDeBase: string | null
  poidsPieceG: number | null
  rayon: string | null
  /** Vrai si le prix affiché est celui que tu as corrigé, et non celui lu ou estimé. */
  prixCorrige: boolean
}

export const MAGASINS = ['colruyt', 'aldi', 'delhaize'] as const
export type Magasin = typeof MAGASINS[number]
const CLE_MAGASIN = 'semaine.magasin'

/**
 * La famille de produits d'un magasin : Delhaize a les siens ; Colruyt, qu'on
 * ne peut pas lire, est estimé avec ceux d'Aldi.
 */
export type Famille = 'aldi' | 'delhaize'
export const familleDe = (magasin: Magasin): Famille => (magasin === 'delhaize' ? 'delhaize' : 'aldi')

/** Les magasins dont les produits servent pour une famille ; « estimation » = tes prix de départ des produits frais. */
// « perso » : les produits dont tu as tapé le prix toi-même.
const SOURCES: Record<Famille, string[]> = { aldi: ['aldi', 'estimation', 'perso'], delhaize: ['delhaize', 'estimation', 'perso'] }

/** Le magasin où tu fais tes courses cette semaine (Colruyt par défaut). */
export function lireMagasinChoisi(base: Base): Magasin {
  const valeur = lireReglage(base, CLE_MAGASIN)
  return MAGASINS.find((m) => m === valeur) ?? 'colruyt'
}

export function ecrireMagasinChoisi(base: Base, magasin: Magasin): void {
  ecrireReglage(base, CLE_MAGASIN, magasin)
}

/** Colonnes d'un produit et de sa correction éventuelle, à lire avec « produits p left join corrections c ». */
const COLONNES_PRODUIT = `
  p.magasin, p.id, p.nom, p.marque, p.conditionnement, p.prix, p.prix_base, p.unite_base, p.rayon,
  p.poids_piece_g, c.prix_corrige, c.poids_piece_g as poids_corrige
`
const JOINTURE_CORRECTIONS = 'left join corrections c on c.magasin = p.magasin and c.produit_id = p.id'

/**
 * Transforme une ligne de la base en produit, en appliquant tes corrections.
 * Un prix corrigé ne s'applique pas aux produits du magasin choisi lui-même :
 * si tu fais tes courses chez Aldi, ses prix lus sont les vrais.
 */
function versProduit(l: any, magasinChoisi: string, ecart = 1): Produit {
  let prix: number | null = l.prix
  let prixDeBase: number | null = l.prix_base
  const corriger = l.prix_corrige != null && l.magasin !== magasinChoisi
  // Colruyt est estimé d'après Aldi : on applique l'écart appris de tes vrais paniers,
  // sauf aux prix que tu as tapés toi-même (corrections, produits « perso »).
  if (!corriger && ecart !== 1 && (l.magasin === 'aldi' || l.magasin === 'estimation')) {
    prix = prix === null ? null : Math.round(prix * ecart * 100) / 100
    prixDeBase = prixDeBase === null ? null : Math.round(prixDeBase * ecart * 100) / 100
  }
  if (corriger) {
    if (l.prix_base != null && l.unite_base) {
      // Le paquet suit la même proportion que le prix au kilo, au litre ou à la pièce.
      prix = l.prix != null && l.prix_base > 0 ? Math.round(l.prix * l.prix_corrige / l.prix_base * 100) / 100 : l.prix
      prixDeBase = l.prix_corrige
    } else {
      prix = l.prix_corrige
    }
  }
  return {
    magasin: l.magasin, id: l.id, nom: l.nom, marque: l.marque, conditionnement: l.conditionnement,
    prix, prixDeBase, uniteDeBase: l.unite_base, poidsPieceG: l.poids_corrige ?? l.poids_piece_g,
    rayon: l.rayon ?? null, prixCorrige: corriger,
  }
}

/**
 * L'écart de prix entre Colruyt et Aldi, appris produit par produit : à chaque vrai
 * produit Collect&Go, on compare son prix au kilo (ou au litre, à la pièce) à celui du
 * produit Aldi qui servait d'estimation. On ne compare pas des totaux de paniers : un
 * paquet entier acheté contre une part estimée fausserait tout.
 */
const CLE_RAPPORTS = 'colruyt.rapports'
/** En dessous de ce nombre de produits comparés, on n'applique aucun écart. */
export const RAPPORTS_MINIMUM = 8

export function lireRapports(base: Base): number[] {
  try {
    const liste = JSON.parse(lireReglage(base, CLE_RAPPORTS) ?? '[]')
    return Array.isArray(liste) ? liste.filter((r) => typeof r === 'number' && r > 0.2 && r < 5) : []
  } catch {
    return []
  }
}

/** L'écart Colruyt/Aldi appris : la médiane des rapports de prix, bornée entre −20 % et +30 % (1 = pas assez de données). */
export function ecartColruyt(base: Base): number {
  const rapports = lireRapports(base).sort((a, b) => a - b)
  if (rapports.length < RAPPORTS_MINIMUM) return 1
  const milieu = rapports.length / 2
  const mediane = rapports.length % 2 ? rapports[Math.floor(milieu)]! : (rapports[milieu - 1]! + rapports[milieu]!) / 2
  return Math.round(Math.min(1.3, Math.max(0.8, mediane)) * 100) / 100
}

const ecartDuMagasin = (base: Base, magasin: string) => (magasin === 'colruyt' ? ecartColruyt(base) : 1)

/** Ajoute des rapports « prix Colruyt réel / prix Aldi » (les 60 derniers sont gardés). Rend l'écart appris. */
export function enregistrerRapports(base: Base, rapports: number[]): number {
  ecrireReglage(base, CLE_RAPPORTS, JSON.stringify([...lireRapports(base), ...rapports.map((r) => Math.round(r * 1000) / 1000)].slice(-60)))
  return ecartColruyt(base)
}

/** Les produits utilisables pour estimer un coût : ceux qui ont un prix. */
export function listerProduitsAvecPrix(base: Base): Produit[] {
  const magasin = lireMagasinChoisi(base)
  const [premiere, seconde, troisieme] = SOURCES[familleDe(magasin)]
  return (base.prepare(`
    select ${COLONNES_PRODUIT} from produits p ${JOINTURE_CORRECTIONS}
    where p.magasin in (?, ?, ?) and (p.prix is not null or p.prix_base is not null or c.prix_corrige is not null)
    order by p.magasin, p.nom
  `).all(premiere!, seconde!, troisieme!) as any[]).map((l) => versProduit(l, magasin, ecartDuMagasin(base, magasin)))
}

/**
 * Corrige le prix et/ou le poids d'une pièce d'un produit. Une valeur absente
 * (undefined) laisse la correction précédente ; null l'efface. Rend faux si le
 * produit n'existe pas.
 */
export function corrigerProduit(
  base: Base, magasin: string, produitId: string,
  valeurs: { prix?: number | null, poidsPieceG?: number | null }, maintenant: Date,
): boolean {
  if (!base.prepare('select 1 from produits where magasin = ? and id = ?').get(magasin, produitId)) return false
  const actuelle = base.prepare(
    'select prix_corrige, poids_piece_g from corrections where magasin = ? and produit_id = ?',
  ).get(magasin, produitId) as { prix_corrige: number | null, poids_piece_g: number | null } | undefined
  const prix = valeurs.prix === undefined ? actuelle?.prix_corrige ?? null : valeurs.prix
  const poids = valeurs.poidsPieceG === undefined ? actuelle?.poids_piece_g ?? null : valeurs.poidsPieceG
  if (prix === null && poids === null) {
    base.prepare('delete from corrections where magasin = ? and produit_id = ?').run(magasin, produitId)
    return true
  }
  base.prepare(`
    insert into corrections (magasin, produit_id, prix_corrige, poids_piece_g, corrige_le) values (?, ?, ?, ?, ?)
    on conflict(magasin, produit_id) do update set
      prix_corrige = excluded.prix_corrige, poids_piece_g = excluded.poids_piece_g, corrige_le = excluded.corrige_le
  `).run(magasin, produitId, prix, poids, maintenant.toISOString())
  return true
}

export interface ProduitEstime {
  id: string
  nom: string
  conditionnement: string
  /** Prix au kilo, ou prix de la pièce quand l'unité est « pièce ». */
  prix: number
  unite: 'kg' | 'pièce'
  poidsPieceG?: number
}

/**
 * Ajoute les prix estimés de départ. Un produit déjà présent n'est pas touché,
 * pour ne pas écraser un prix que tu aurais corrigé.
 */
export function semerEstimations(base: Base, produits: ProduitEstime[], maintenant: Date): number {
  const ajouter = base.prepare(`
    insert or ignore into produits (magasin, id, nom, conditionnement, prix, prix_base, unite_base, rayon, lu_le, poids_piece_g)
    values ('estimation', ?, ?, ?, ?, ?, ?, 'frais', ?, ?)
  `)
  let ajoutes = 0
  base.exec('begin')
  try {
    for (const p of produits) {
      const bilan = ajouter.run(p.id, p.nom, p.conditionnement, p.unite === 'pièce' ? p.prix : null,
        p.prix, p.unite, maintenant.toISOString(), p.poidsPieceG ?? null)
      ajoutes += Number(bilan.changes)
    }
    base.exec('commit')
  } catch (erreur) {
    base.exec('rollback')
    throw erreur
  }
  return ajoutes
}

export interface IngredientDistinct {
  nom: string
  utilisations: number
  /** Vrai si tu l'as toujours à la maison : il ne comptera pas dans le budget. */
  auPlacard: boolean
  /** Vrai si tu as choisi de t'en passer : ni acheté ni compté. */
  sansLui: boolean
  lien: Produit | null
}

/** Chaque ingrédient différent des recettes, avec son nombre d'utilisations, son produit s'il est relié, et s'il est au placard. */
export function listerIngredientsDistincts(base: Base): IngredientDistinct[] {
  const magasin = lireMagasinChoisi(base)
  const ecart = ecartDuMagasin(base, magasin)
  const lignes = base.prepare(`
    select i.nom as ingredient, count(*) as utilisations, pl.ingredient is not null as au_placard,
      sl.ingredient is not null as sans_lui, ${COLONNES_PRODUIT}
    from tous_ingredients i
    left join placard pl on pl.ingredient = i.nom
    left join sans_lui sl on sl.ingredient = i.nom
    left join liens l on l.ingredient = i.nom and l.famille = ?
    left join produits p on p.magasin = l.magasin and p.id = l.produit_id
    ${JOINTURE_CORRECTIONS}
    group by i.nom
    order by utilisations desc, i.nom
  `).all(familleDe(magasin)) as any[]
  return lignes.map((l) => ({
    nom: l.ingredient,
    utilisations: l.utilisations,
    auPlacard: Boolean(l.au_placard),
    sansLui: Boolean(l.sans_lui),
    lien: l.id ? versProduit(l, magasin, ecart) : null,
  }))
}

/** Range un ingrédient au placard. Rend faux si aucune recette ne l'utilise. */
export function mettreAuPlacard(base: Base, ingredient: string, maintenant: Date): boolean {
  if (!base.prepare('select 1 from tous_ingredients where nom = ?').get(ingredient)) return false
  base.prepare('insert or ignore into placard (ingredient, ajoute_le) values (?, ?)').run(ingredient, maintenant.toISOString())
  return true
}

export function sortirDuPlacard(base: Base, ingredient: string): void {
  base.prepare('delete from placard where ingredient = ?').run(ingredient)
}

/** « Je m'en passe » : l'ingrédient ne sera ni acheté ni compté. Rend faux si aucune recette ne l'utilise. */
export function sePasserDe(base: Base, ingredient: string, maintenant: Date): boolean {
  if (!base.prepare('select 1 from tous_ingredients where nom = ?').get(ingredient)) return false
  base.prepare('insert or ignore into sans_lui (ingredient, ajoute_le) values (?, ?)').run(ingredient, maintenant.toISOString())
  return true
}

export function nePlusSePasserDe(base: Base, ingredient: string): void {
  base.prepare('delete from sans_lui where ingredient = ?').run(ingredient)
}

/**
 * « Mettre un prix » : crée un produit à ton prix pour un ingrédient introuvable
 * (un paquet = ce dont la recette a besoin) et le relie à l'ingrédient.
 */
export function creerProduitPerso(base: Base, ingredient: string, prix: number, maintenant: Date): boolean {
  if (!base.prepare('select 1 from tous_ingredients where nom = ?').get(ingredient)) return false
  const id = `perso-${ingredient.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
  enregistrerProduits(base, 'perso', 'perso', [
    { id, nom: ingredient, marque: null, conditionnement: 'ton prix', prix, prixDeBase: null, uniteDeBase: null },
  ], maintenant)
  return validerLien(base, ingredient, 'perso', id, maintenant)
}

/**
 * Relie un ingrédient à un produit, pour la famille du magasin choisi. Rend
 * faux si l'un des deux n'existe pas, ou si le produit appartient à un autre
 * magasin que celui choisi (un produit Delhaize pour Colruyt, par exemple).
 */
export function validerLien(base: Base, ingredient: string, magasin: string, produitId: string, maintenant: Date): boolean {
  const famille = familleDe(lireMagasinChoisi(base))
  if (!SOURCES[famille].includes(magasin)) return false
  const existe = base.prepare(`
    select 1 where exists (select 1 from tous_ingredients where nom = ?)
      and exists (select 1 from produits where magasin = ? and id = ?)
  `).get(ingredient, magasin, produitId)
  if (!existe) return false
  base.prepare(`
    insert into liens (famille, ingredient, magasin, produit_id, valide_le) values (?, ?, ?, ?, ?)
    on conflict(famille, ingredient) do update set
      magasin = excluded.magasin, produit_id = excluded.produit_id, valide_le = excluded.valide_le
  `).run(famille, ingredient, magasin, produitId, maintenant.toISOString())
  return true
}

export function retirerLien(base: Base, ingredient: string): void {
  base.prepare('delete from liens where ingredient = ? and famille = ?').run(ingredient, familleDe(lireMagasinChoisi(base)))
}

/**
 * Range au placard, une seule fois (au premier lancement), les produits de base
 * que presque tout le monde a déjà : sel, poivre, huiles, eau, sucre, farine.
 * Seuls ceux que les recettes utilisent sont rangés. Tu peux les en sortir.
 */
export function semerPlacard(base: Base, noms: string[], maintenant: Date): number {
  if (lireReglage(base, 'placard.seme')) return 0
  let ranges = 0
  for (const nom of noms) if (mettreAuPlacard(base, nom, maintenant)) ranges++
  // On ne marque le placard comme semé qu'une fois des recettes connues, sinon rien n'aurait pu être rangé.
  if (base.prepare('select 1 from ingredients limit 1').get()) ecrireReglage(base, 'placard.seme', maintenant.toISOString())
  return ranges
}

/** Une ligne du garde-manger, pour l'écran ⚙. */
export interface LigneStock extends EntreeStock {
  /** Jusqu'à quand le reste est gardé. */
  expireLe: string
}

/** Le garde-manger tel qu'il est maintenant (ce qui a passé sa date est ignoré). */
export function listerStock(base: Base, maintenant: Date): LigneStock[] {
  const magasin = lireMagasinChoisi(base)
  const ecart = ecartDuMagasin(base, magasin)
  const lignes = base.prepare(`
    select s.quantite, s.unite as unite_stock, s.expire_le, ${COLONNES_PRODUIT}
    from stock s join produits p on p.magasin = s.magasin and p.id = s.produit_id
    ${JOINTURE_CORRECTIONS}
    where s.expire_le > ? and s.quantite > 0
    order by p.nom
  `).all(maintenant.toISOString()) as any[]
  return lignes.map((l) => ({
    produit: versProduit(l, magasin, ecart), quantite: l.quantite, unite: l.unite_stock as UniteBesoin, expireLe: l.expire_le,
  }))
}

export function lireStock(base: Base, maintenant: Date): Stock {
  return new Map(listerStock(base, maintenant).map((e) => [`${e.produit.magasin}|${e.produit.id}`, e]))
}

export function retirerDuStock(base: Base, magasin: string, produitId: string): void {
  base.prepare('delete from stock where magasin = ? and produit_id = ?').run(magasin, produitId)
}

/**
 * Après les courses : ce qui restera des produits qui se gardent va au
 * garde-manger (en remplaçant l'ancien reste, déjà compté dans le calcul) ; un
 * produit entièrement utilisé, ou frais, en sort. Rend le nombre de restes gardés.
 */
export function enregistrerCourses(base: Base, achats: ListeAchats, maintenant: Date): number {
  const ecrire = base.prepare(`
    insert into stock (magasin, produit_id, quantite, unite, mis_le, expire_le) values (?, ?, ?, ?, ?, ?)
    on conflict(magasin, produit_id) do update set
      quantite = excluded.quantite, unite = excluded.unite, mis_le = excluded.mis_le, expire_le = excluded.expire_le
  `)
  const effacer = base.prepare('delete from stock where magasin = ? and produit_id = ?')
  let gardes = 0
  base.exec('begin')
  try {
    for (const l of achats.lignes) {
      const semaines = semainesDeConservation(l.produit)
      if (semaines && l.resteApres > 1e-6) {
        const expire = new Date(maintenant.getTime() + semaines * 7 * 24 * 3600 * 1000)
        ecrire.run(l.produit.magasin, l.produit.id, l.resteApres, l.unite, maintenant.toISOString(), expire.toISOString())
        gardes++
      } else {
        effacer.run(l.produit.magasin, l.produit.id)
      }
    }
    base.exec('commit')
  } catch (erreur) {
    base.exec('rollback')
    throw erreur
  }
  return gardes
}

const CLE_A_ACHETER = 'achats.a_acheter'

/** Les condiments que tu as dit ne pas avoir (« magasin|id ») : achetés même pour une petite dose. */
export function lireAAcheter(base: Base): Set<string> {
  try {
    return new Set(JSON.parse(lireReglage(base, CLE_A_ACHETER) ?? '[]'))
  } catch {
    return new Set()
  }
}

export function marquerAAcheter(base: Base, cle: string, acheter: boolean): void {
  const cles = lireAAcheter(base)
  if (acheter) cles.add(cle)
  else cles.delete(cle)
  ecrireReglage(base, CLE_A_ACHETER, JSON.stringify([...cles]))
}

/** Enregistre le résultat de la relecture d'une recette : revisitée (avec son contenu) ou inchangée (null). */
export function enregistrerRevision(base: Base, recetteId: string, revision: Revision | null, maintenant: Date): void {
  base.prepare(`
    insert into revisions (recette_id, statut, ingredients, etapes, changements, faite_le) values (?, ?, ?, ?, ?, ?)
    on conflict(recette_id) do update set statut = excluded.statut, ingredients = excluded.ingredients,
      etapes = excluded.etapes, changements = excluded.changements, faite_le = excluded.faite_le
  `).run(recetteId, revision ? 'revisitee' : 'inchangee', JSON.stringify(revision?.ingredients ?? []),
    JSON.stringify(revision?.etapes ?? []), JSON.stringify(revision?.changements ?? []), maintenant.toISOString())
}

/** Les recettes revisitées, par identifiant. */
export function lireRevisions(base: Base): Map<string, Revision> {
  const lignes = base.prepare("select recette_id, ingredients, etapes, changements from revisions where statut = 'revisitee'").all() as any[]
  const revisions = new Map<string, Revision>()
  for (const l of lignes) {
    try {
      revisions.set(l.recette_id, { ingredients: JSON.parse(l.ingredients), etapes: JSON.parse(l.etapes), changements: JSON.parse(l.changements) })
    } catch {
      // revision illisible : on garde la recette d'origine
    }
  }
  return revisions
}

/** Les recettes déjà relues (revisitées ou jugées bonnes telles quelles). */
export function recettesRelues(base: Base): Set<string> {
  return new Set((base.prepare('select recette_id from revisions').all() as { recette_id: string }[]).map((l) => l.recette_id))
}

const CLE_INTROUVABLES = 'collectgo.introuvables'

/** Les ingrédients que l'agent n'a pas trouvés sur Collect&Go : à revisiter. */
export function lireIntrouvables(base: Base): string[] {
  try {
    return JSON.parse(lireReglage(base, CLE_INTROUVABLES) ?? '[]')
  } catch {
    return []
  }
}

export function noterIntrouvables(base: Base, ingredients: string[]): void {
  ecrireReglage(base, CLE_INTROUVABLES, JSON.stringify([...new Set([...lireIntrouvables(base), ...ingredients])].sort()))
}

/**
 * Retient un produit réellement mis au panier Collect&Go, avec son vrai prix, et le
 * relie aux ingrédients qu'il couvre. Rangé avec tes prix « perso » : l'écart
 * Colruyt/Aldi ne s'y applique pas. Rend le nombre d'ingrédients reliés.
 */
export function enregistrerProduitReel(
  base: Base, ingredients: string[], produit: { nom: string, contenu: string, prix: number, prixDeBase: number | null, uniteDeBase: string | null },
  maintenant: Date, poidsPieceG?: number | null,
): number {
  const id = `cg-${produit.nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
  enregistrerProduits(base, 'perso', 'collect-and-go', [{
    id, nom: produit.nom, marque: null, conditionnement: produit.contenu || 'prix réel', prix: produit.prix,
    prixDeBase: produit.prixDeBase, uniteDeBase: produit.uniteDeBase as any,
  }], maintenant)
  // Un produit au poids garde le poids d'une pièce de l'estimation qu'il remplace (une gousse d'ail pèse 5 g),
  // sinon « 4 gousses » seraient comptées comme 4 pièces de poids moyen.
  if (poidsPieceG && produit.uniteDeBase === 'kg') {
    const deja = base.prepare("select poids_piece_g from corrections where magasin = 'perso' and produit_id = ?").get(id) as { poids_piece_g: number | null } | undefined
    if (!deja?.poids_piece_g) corrigerProduit(base, 'perso', id, { poidsPieceG }, maintenant)
  }
  return ingredients.filter((ingredient) => validerLien(base, ingredient, 'perso', id, maintenant)).length
}
