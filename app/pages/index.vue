<script setup lang="ts">
// L'écran principal (maquette B) : réglages et placard à gauche, menu de la
// semaine au centre, liste de courses à droite, et l'export pour l'IA.
type TypeRecette = 'rapide' | 'classique' | 'longue'
type Magasin = 'colruyt' | 'aldi' | 'delhaize'

interface Reglages { budget: number, personnes: number, repas: number, types: TypeRecette[], magasin: Magasin }
interface Produit {
  magasin: string, id: string, nom: string, marque: string | null, conditionnement: string | null,
  prix: number | null, prixDeBase: number | null, uniteDeBase: string | null, poidsPieceG: number | null, prixCorrige: boolean
}
interface LigneAchat {
  cle: string, rayon: string, quantite: string, produit: Produit, ingredients: string[], recettes: string[],
  unite: string, paquets: number | null, cout: number, coutUtilise: number, fiabilite: string, provisoire: boolean
}
interface Vue {
  reglages: Reglages
  verrouillees: string[]
  coches: string[]
  menu: { id: string, nom: string, sousTitre: string | null, url: string, minutes: number | null, type: TypeRecette, cout: { total: number, manquants: number } }[]
  achats: { lignes: LigneAchat[], total: number, totalUtilise: number, manquants: { recette: string, ingredient: string }[], placard: string[] }
  partages: { produit: string, recettes: string[] }[]
  export: string
}

const TYPES: { cle: TypeRecette, nom: string }[] = [
  { cle: 'rapide', nom: 'Rapide' },
  { cle: 'classique', nom: 'Classique' },
  { cle: 'longue', nom: 'Longue' },
]
// Delhaize refuse les requêtes du serveur de Mealio (filtre volontaire, non contourné) :
// son choix reste visible mais désactivé tant que ses prix ne peuvent pas être lus.
const MAGASINS: { cle: Magasin, nom: string, desactive?: string }[] = [
  { cle: 'colruyt', nom: 'Colruyt' },
  { cle: 'aldi', nom: 'Aldi' },
  { cle: 'delhaize', nom: 'Delhaize', desactive: 'Delhaize refuse la lecture de ses prix par Mealio.' },
]
const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

const { data: vue } = await useFetch<Vue>('/api/semaine')
const occupe = ref(false)

/** Lance une action du serveur qui rend la vue à jour, en bloquant les boutons pendant ce temps. */
async function agir(chemin: string, options: { method: 'POST' | 'PUT', body?: object }) {
  occupe.value = true
  try {
    vue.value = await $fetch<Vue>(chemin, options)
  } finally {
    occupe.value = false
  }
}

// Les réglages se modifient dans une copie, enregistrée dès qu'elle change.
const reglages = reactive<Reglages>({ ...(vue.value?.reglages ?? { budget: 60, personnes: 2, repas: 5, types: [], magasin: 'colruyt' }) })
let minuteurReglages: ReturnType<typeof setTimeout> | undefined
watch(reglages, () => {
  clearTimeout(minuteurReglages)
  minuteurReglages = setTimeout(() => agir('/api/semaine/reglages', { method: 'PUT', body: { ...reglages } }), 400)
})

function basculerType(type: TypeRecette) {
  const actifs = reglages.types.length ? reglages.types : TYPES.map((t) => t.cle)
  const suivants = actifs.includes(type) ? actifs.filter((t) => t !== type) : [...actifs, type]
  // Décocher tout n'a pas de sens : on revient alors à « tous les types ».
  reglages.types = suivants.length === TYPES.length || suivants.length === 0 ? [] : suivants
}
const typeActif = (type: TypeRecette) => reglages.types.length === 0 || reglages.types.includes(type)

const composer = () => agir('/api/semaine/composer', { method: 'POST' })
const remplacer = (id: string) => agir('/api/semaine/remplacer', { method: 'POST', body: { id } })
const verrouiller = (id: string, verrou: boolean) => agir('/api/semaine/verrouiller', { method: 'POST', body: { id, verrou } })

async function cocher(cle: string, coche: boolean) {
  if (!vue.value) return
  vue.value.coches = coche ? [...vue.value.coches, cle] : vue.value.coches.filter((c) => c !== cle)
  await $fetch('/api/semaine/cocher', { method: 'POST', body: { cle, coche } })
}

const euros = (montant: number) => `${montant.toFixed(2).replace('.', ',')} €`
const total = computed(() => vue.value?.achats.total ?? 0)
const reste = computed(() => reglages.budget - total.value)
const jauge = computed(() => Math.min(100, (total.value / Math.max(1, reglages.budget)) * 100))
const nomMagasin = computed(() => MAGASINS.find((m) => m.cle === reglages.magasin)?.nom ?? '')
const rayons = computed(() => {
  const groupes = new Map<string, LigneAchat[]>()
  for (const ligne of vue.value?.achats.lignes ?? []) groupes.set(ligne.rayon, [...(groupes.get(ligne.rayon) ?? []), ligne])
  return [...groupes.entries()].sort(([a], [b]) => a.localeCompare(b))
})
const manquants = computed(() => [...new Set((vue.value?.achats.manquants ?? []).map((m) => m.ingredient))])

// Correction d'un prix ou d'un poids, directement depuis la liste.
const correction = reactive({ cle: null as string | null, prix: '', poids: '', erreur: '' })

function ouvrirCorrection(ligne: LigneAchat) {
  const p = ligne.produit
  Object.assign(correction, {
    cle: ligne.cle,
    prix: String((p.prixDeBase ?? p.prix ?? '')).replace('.', ','),
    poids: p.poidsPieceG ? String(p.poidsPieceG) : '',
    erreur: '',
  })
}

const unitePrix = (p: Produit) => (p.prixDeBase !== null && p.uniteDeBase ? `€ / ${p.uniteDeBase}` : '€ le paquet')

async function enregistrerCorrection(ligne: LigneAchat, effacer = false) {
  try {
    await $fetch('/api/produits/corriger', {
      method: 'POST',
      body: {
        magasin: ligne.produit.magasin, id: ligne.produit.id, ingredients: ligne.ingredients,
        prix: effacer ? null : correction.prix || null,
        poidsPieceG: effacer ? null : correction.poids || null,
      },
    })
    correction.cle = null
    vue.value = await $fetch<Vue>('/api/semaine')
  } catch {
    correction.erreur = 'Valeur invalide.'
  }
}

// Export pour l'IA qui remplit le panier.
const exportOuvert = ref(false)
const copie = ref(false)
async function copierExport() {
  if (!vue.value) return
  await navigator.clipboard.writeText(vue.value.export)
  copie.value = true
  setTimeout(() => (copie.value = false), 2500)
}
</script>

<template>
  <main class="semaine">
    <!-- Colonne de gauche : réglages et placard -->
    <aside class="verre colonne">
      <div class="titre">Réglages de la semaine</div>
      <label class="champ">
        <span>Budget max</span>
        <span class="saisie"><input v-model.number="reglages.budget" type="number" min="5" step="5"> €</span>
      </label>
      <div class="champ">
        <span>Personnes</span>
        <span class="compteur">
          <button :disabled="reglages.personnes <= 1" @click="reglages.personnes--">−</button>
          <b>{{ reglages.personnes }}</b>
          <button :disabled="reglages.personnes >= 12" @click="reglages.personnes++">+</button>
        </span>
      </div>
      <div class="champ">
        <span>Repas</span>
        <span class="compteur">
          <button :disabled="reglages.repas <= 1" @click="reglages.repas--">−</button>
          <b>{{ reglages.repas }}</b>
          <button :disabled="reglages.repas >= 14" @click="reglages.repas++">+</button>
        </span>
      </div>
      <div class="champ magasins">
        <button
          v-for="m in MAGASINS" :key="m.cle" :class="{ on: reglages.magasin === m.cle }" :disabled="Boolean(m.desactive)"
          :title="m.desactive" @click="reglages.magasin = m.cle"
        >
          {{ m.nom }}
        </button>
      </div>

      <div class="titre">Types de recettes</div>
      <div class="types">
        <button v-for="t in TYPES" :key="t.cle" class="type" :class="{ on: typeActif(t.cle) }" @click="basculerType(t.cle)">
          {{ t.nom }}
        </button>
      </div>

      <button class="btn large" :disabled="occupe" @click="composer">
        {{ vue?.menu.length ? 'Recomposer le menu' : 'Composer mon menu' }}
      </button>
      <p class="aide">Les recettes verrouillées 🔒 restent en place.</p>

      <div class="titre">Mon placard</div>
      <p v-if="vue?.achats.placard.length" class="placard">
        <span v-for="p in vue.achats.placard" :key="p">✓ {{ p }}</span>
      </p>
      <p v-else class="aide">
        Rien pour ce menu. Range au placard ce que tu as toujours depuis <NuxtLink to="/ingredients">Ingrédients</NuxtLink>.
      </p>
    </aside>

    <!-- Centre : le menu -->
    <section class="centre">
      <h1>Menu de la semaine</h1>
      <div class="budget">
        <div class="gros">{{ euros(total) }} <small>/ {{ euros(reglages.budget) }}</small></div>
        <div class="barre"><i :class="{ trop: reste < 0 }" :style="{ width: `${jauge}%` }" /></div>
        <span class="badge">{{ reglages.magasin === 'colruyt' ? 'prix estimés (base Aldi)' : `prix ${nomMagasin} lus` }}</span>
      </div>
      <p class="aide resume">
        <template v-if="reste >= 0">Il te reste <b>{{ euros(reste) }}</b>.</template>
        <template v-else><b class="alerte">Budget dépassé de {{ euros(-reste) }}</b> : recompose, ou monte le budget.</template>
        Paquets entiers comptés ; {{ euros(Math.max(0, total - (vue?.achats.totalUtilise ?? 0))) }} restera dans les paquets entamés.
      </p>

      <p v-if="!vue?.menu.length" class="vide">
        Règle ta semaine à gauche, puis « Composer mon menu ».
      </p>

      <div v-for="(r, i) in vue?.menu" :key="r.id" class="verre jour" :class="{ verrou: vue?.verrouillees.includes(r.id) }">
        <span class="nom-jour">{{ JOURS[i % 7] }}</span>
        <div class="texte">
          <a class="nom" :href="r.url" target="_blank" rel="noopener">{{ r.nom }}</a>
          <span class="sous">{{ r.sousTitre }}</span>
        </div>
        <span class="gris">{{ r.minutes ?? '?' }} min</span>
        <div class="droite">
          <span class="prix">≈ {{ euros(r.cout.total) }}</span>
          <span v-if="r.cout.manquants" class="gris">{{ r.cout.manquants }} sans prix</span>
        </div>
        <div class="actions">
          <button
            class="icone" :title="vue?.verrouillees.includes(r.id) ? 'Déverrouiller' : 'Verrouiller'" :disabled="occupe"
            @click="verrouiller(r.id, !vue?.verrouillees.includes(r.id))"
          >
            {{ vue?.verrouillees.includes(r.id) ? '🔒' : '🔓' }}
          </button>
          <button class="lien" :disabled="occupe || vue?.verrouillees.includes(r.id)" @click="remplacer(r.id)">
            Remplacer
          </button>
        </div>
      </div>

      <div v-if="vue?.partages.length" class="astuce">
        <b>Anti-gaspillage :</b>
        {{ vue.partages.slice(0, 5).map((p) => `${p.produit} (${p.recettes.length} recettes)`).join(' · ') }}
        servent à plusieurs repas : les paquets entamés sont réutilisés.
      </div>
      <div v-if="manquants.length" class="astuce rouge">
        <b>Sans prix, non comptés :</b> {{ manquants.join(', ') }}. Relie-les dans <NuxtLink to="/ingredients">Ingrédients</NuxtLink>.
      </div>
    </section>

    <!-- Colonne de droite : la liste de courses -->
    <aside class="verre colonne liste">
      <div class="entete">
        <div>
          <h2>Liste de courses</h2>
          <span class="gris">{{ vue?.achats.lignes.length ?? 0 }} produits · {{ nomMagasin }}</span>
        </div>
      </div>

      <template v-for="[rayon, lignes] in rayons" :key="rayon">
        <div class="titre">{{ rayon }}</div>
        <div v-for="l in lignes" :key="l.cle" class="article" :class="{ coche: vue?.coches.includes(l.cle) }">
          <input type="checkbox" :checked="vue?.coches.includes(l.cle)" @change="cocher(l.cle, ($event.target as HTMLInputElement).checked)">
          <div class="texte">
            <span class="nom-produit">{{ l.produit.nom }}</span>
            <span class="gris">{{ l.quantite }}<template v-if="l.provisoire"> · à valider</template></span>
          </div>
          <button class="cout" title="Corriger le prix" @click="correction.cle === l.cle ? (correction.cle = null) : ouvrirCorrection(l)">
            {{ euros(l.cout) }}<small v-if="l.produit.prixCorrige">✎</small>
          </button>
          <form v-if="correction.cle === l.cle" class="correction" @submit.prevent="enregistrerCorrection(l)">
            <label>Ton prix {{ nomMagasin }}
              <span class="saisie"><input v-model="correction.prix" inputmode="decimal" autofocus> {{ unitePrix(l.produit) }}</span>
            </label>
            <label v-if="l.produit.uniteDeBase === 'kg' && l.produit.magasin === 'estimation'">Poids d'une pièce
              <span class="saisie"><input v-model="correction.poids" inputmode="numeric"> g</span>
            </label>
            <span v-if="correction.erreur" class="alerte">{{ correction.erreur }}</span>
            <span class="boutons">
              <button class="btn petit" type="submit">Enregistrer</button>
              <button v-if="l.produit.prixCorrige" class="lien" type="button" @click="enregistrerCorrection(l, true)">Revenir au prix lu</button>
            </span>
          </form>
        </div>
      </template>
      <p v-if="!vue?.achats.lignes.length" class="aide">La liste apparaît quand le menu est composé.</p>

      <template v-if="vue?.achats.lignes.length">
        <button class="btn large" @click="copierExport">
          {{ copie ? 'Copié ✓' : reglages.magasin === 'aldi' ? 'Copier la liste' : 'Copier pour l\'IA qui remplit mon panier' }}
        </button>
        <button class="lien" @click="exportOuvert = !exportOuvert">
          {{ exportOuvert ? 'Masquer le texte' : 'Voir le texte' }}
        </button>
        <textarea v-if="exportOuvert" readonly :value="vue.export" />
      </template>
    </aside>
  </main>
</template>

<style scoped>
.semaine { display: grid; grid-template-columns: 270px 1fr 370px; gap: 18px; align-items: start; }
.colonne { padding: 18px; position: sticky; top: 16px; }
.titre { font-size: 11.5px; text-transform: uppercase; letter-spacing: 1.4px; color: var(--texte-pale); margin: 18px 0 8px; }
.colonne > .titre:first-child { margin-top: 0; }
.champ { display: flex; justify-content: space-between; align-items: center; background: rgba(0, 0, 0, .28); border: 1px solid var(--bord); border-radius: 12px; padding: 8px 12px; margin-bottom: 8px; }
.saisie { display: inline-flex; align-items: center; gap: 4px; font-weight: 700; }
.saisie input { width: 64px; background: transparent; border: 0; color: inherit; font: inherit; font-weight: 700; font-size: 16px; text-align: right; }
.saisie input:focus { outline: none; }
.compteur { display: inline-flex; align-items: center; gap: 10px; }
.compteur b { font-size: 16px; min-width: 18px; text-align: center; }
.compteur button { width: 26px; height: 26px; border-radius: 50%; border: 1px solid var(--bord); background: var(--verre); color: inherit; cursor: pointer; font-weight: 800; }
.compteur button:disabled { opacity: .3; cursor: default; }
.magasins { padding: 4px; gap: 4px; }
.magasins button { flex: 1; font-size: 13px; border: 0; border-radius: 9px; padding: 7px; background: transparent; color: var(--texte-doux); font: inherit; font-weight: 600; cursor: pointer; }
.magasins button.on { background: var(--accent); color: #111; font-weight: 800; }
.magasins button:disabled { opacity: .35; cursor: not-allowed; }
.types { display: flex; flex-wrap: wrap; gap: 6px; }
.type { padding: 6px 12px; border-radius: 999px; border: 1px solid var(--bord); background: transparent; color: var(--texte-doux); font: inherit; font-size: 13.5px; cursor: pointer; }
.type.on { background: var(--accent); border-color: var(--accent); color: #111; font-weight: 700; }
.btn.large { display: block; width: 100%; margin-top: 18px; padding: 12px; }
.btn.petit { padding: 6px 12px; font-size: 12.5px; }
.aide { color: var(--texte-pale); font-size: 12.5px; margin: 8px 0 0; }
.aide a, .astuce a { color: var(--accent); }
.placard { display: flex; flex-direction: column; gap: 3px; color: var(--texte-doux); font-size: 13.5px; margin: 0; }

.centre h1 { margin: 4px 0 10px; }
.budget { display: flex; align-items: center; gap: 16px; }
.gros { font-size: 38px; font-weight: 800; letter-spacing: -1.5px; white-space: nowrap; }
.gros small { font-size: 16px; color: var(--texte-pale); font-weight: 500; letter-spacing: 0; }
.barre { flex: 1; height: 8px; background: rgba(255, 255, 255, .08); border-radius: 99px; overflow: hidden; }
.barre i { display: block; height: 100%; background: linear-gradient(90deg, var(--accent), var(--prix)); border-radius: 99px; transition: width .3s; }
.barre i.trop { background: #ff4d4d; }
.badge { font-size: 12px; color: var(--prix); border: 1px solid rgba(255, 176, 58, .4); border-radius: 999px; padding: 2px 10px; white-space: nowrap; }
.resume { margin: 6px 0 16px; font-size: 13px; }
.resume b { color: var(--texte); }
.alerte { color: #ff8a70 !important; }
.jour { display: grid; grid-template-columns: 46px 1fr 60px 100px 130px; align-items: center; gap: 12px; padding: 13px 16px; margin-bottom: 9px; transition: transform .15s; }
.jour:hover { transform: translateY(-1px); }
.jour.verrou { border-color: rgba(255, 176, 58, .45); }
.nom-jour { font-weight: 800; color: var(--accent); font-size: 13px; letter-spacing: 1px; text-transform: uppercase; }
.texte { min-width: 0; }
.nom { display: block; font-weight: 650; font-size: 15px; color: inherit; text-decoration: none; }
.nom:hover { text-decoration: underline; text-underline-offset: 3px; }
.sous { display: block; color: var(--texte-pale); font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.droite { text-align: right; }
.prix { display: block; font-weight: 800; color: var(--prix); }
.actions { display: flex; justify-content: flex-end; align-items: center; gap: 4px; }
.icone { background: none; border: 0; cursor: pointer; font-size: 15px; padding: 4px; }
.lien { background: none; border: 0; color: var(--accent); font: inherit; font-weight: 600; font-size: 13px; cursor: pointer; padding: 4px 6px; }
.lien:disabled { opacity: .35; cursor: default; }
.astuce { border-left: 3px solid var(--prix); background: rgba(255, 176, 58, .07); padding: 11px 14px; border-radius: 0 10px 10px 0; color: #e9d7b0; font-size: 13.5px; margin-top: 14px; }
.astuce.rouge { border-left-color: #ff8a70; background: rgba(255, 138, 112, .07); color: #f3c6bb; }

.liste h2 { font-size: 17px; margin: 0; }
.article { display: grid; grid-template-columns: 18px 1fr auto; gap: 9px; align-items: start; padding: 5px 0; }
.article input[type="checkbox"] { margin-top: 3px; accent-color: var(--accent); }
.article.coche .texte { opacity: .4; text-decoration: line-through; }
.nom-produit { display: block; font-size: 14px; }
.article .gris { font-size: 12px; }
.cout { background: none; border: 0; color: inherit; font: inherit; font-weight: 600; cursor: pointer; padding: 0; white-space: nowrap; }
.cout:hover { color: var(--prix); }
.cout small { color: var(--prix); margin-left: 3px; }
.correction { grid-column: 2 / 4; display: flex; flex-direction: column; gap: 6px; background: rgba(0, 0, 0, .3); border: 1px solid var(--bord); border-radius: 12px; padding: 10px; font-size: 12.5px; color: var(--texte-doux); }
.correction label { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.correction .saisie input { width: 60px; font-size: 14px; border-bottom: 1px solid var(--bord); }
.boutons { display: flex; align-items: center; gap: 6px; }
textarea { width: 100%; height: 260px; margin-top: 8px; background: rgba(0, 0, 0, .35); color: var(--texte-doux); border: 1px solid var(--bord); border-radius: 12px; padding: 10px; font: 12px/1.5 ui-monospace, Menlo, monospace; resize: vertical; }
</style>
