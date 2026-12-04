<script setup lang="ts">
// La liste de courses de la semaine : par rayon, à cocher, prix corrigeable
// d'un clic, et le texte à copier pour l'IA qui remplit le panier.
interface Produit {
  magasin: string, id: string, nom: string, prix: number | null, prixDeBase: number | null, uniteDeBase: string | null,
  poidsPieceG: number | null, prixCorrige: boolean
}
interface Ligne { cle: string, rayon: string, quantite: string, produit: Produit, ingredients: string[], cout: number, provisoire: boolean }
interface Vue {
  reglages: { budget: number, magasin: string }
  valide: boolean
  coches: string[]
  achats: { lignes: Ligne[], total: number, manquants: { ingredient: string }[], placard: string[] }
  export: string
}

const MAGASINS: Record<string, string> = { colruyt: 'Colruyt', aldi: 'Aldi' }
const { data: vue, refresh } = await useFetch<Vue>('/api/semaine', { key: 'courses' })
watch(useState('mealio-version'), () => refresh())

const rayons = computed(() => {
  const groupes = new Map<string, Ligne[]>()
  for (const l of vue.value?.achats.lignes ?? []) groupes.set(l.rayon, [...(groupes.get(l.rayon) ?? []), l])
  return [...groupes.entries()].sort(([a], [b]) => a.localeCompare(b))
})
const restants = computed(() => (vue.value?.achats.lignes ?? []).filter((l) => !vue.value?.coches.includes(l.cle)).length)
const manquants = computed(() => [...new Set((vue.value?.achats.manquants ?? []).map((m) => m.ingredient))])
const nomMagasin = computed(() => MAGASINS[vue.value?.reglages.magasin ?? ''] ?? '')

async function cocher(cle: string, coche: boolean) {
  if (!vue.value) return
  vue.value.coches = coche ? [...vue.value.coches, cle] : vue.value.coches.filter((c) => c !== cle)
  await $fetch('/api/semaine/cocher', { method: 'POST', body: { cle, coche } })
}

// Correction d'un prix (ou du poids d'une pièce), directement dans la liste.
const correction = reactive({ cle: null as string | null, prix: '', poids: '', erreur: '' })
function ouvrirCorrection(l: Ligne) {
  const p = l.produit
  Object.assign(correction, { cle: l.cle, prix: String(p.prixDeBase ?? p.prix ?? '').replace('.', ','), poids: p.poidsPieceG ? String(p.poidsPieceG) : '', erreur: '' })
}
const unitePrix = (p: Produit) => (p.prixDeBase !== null && p.uniteDeBase ? `€ / ${p.uniteDeBase}` : '€ le paquet')
async function enregistrerCorrection(l: Ligne, effacer = false) {
  try {
    await $fetch('/api/produits/corriger', {
      method: 'POST',
      body: {
        magasin: l.produit.magasin, id: l.produit.id, ingredients: l.ingredients,
        prix: effacer ? null : correction.prix || null, poidsPieceG: effacer ? null : correction.poids || null,
      },
    })
    correction.cle = null
    await refresh()
  } catch {
    correction.erreur = 'Valeur invalide.'
  }
}

const copie = ref(false)
async function copier() {
  if (!vue.value) return
  await navigator.clipboard.writeText(vue.value.export)
  copie.value = true
  setTimeout(() => (copie.value = false), 2500)
}
const texteVisible = ref(false)
</script>

<template>
  <main class="etroit">
    <div class="entete">
      <div>
        <h1>Liste de courses</h1>
        <p class="sous-titre">
          {{ nomMagasin }} · {{ restants }} produit{{ restants > 1 ? 's' : '' }} à prendre ·
          <b class="total">{{ euros(vue?.achats.total ?? 0) }}</b>
        </p>
      </div>
      <button v-if="vue?.valide && vue?.achats.lignes.length" class="btn" @click="copier">
        {{ copie ? 'Copié ✓' : vue?.reglages.magasin === 'aldi' ? 'Copier la liste' : 'Copier pour l\'IA' }}
      </button>
    </div>

    <p v-if="!vue?.valide" class="vide">
      Valide d'abord ta sélection de recettes : la liste sera calculée à ce moment-là.
      <NuxtLink to="/selection" class="lien">Ma sélection</NuxtLink>
    </p>
    <p v-else-if="!vue?.achats.lignes.length" class="vide">Rien à acheter pour cette sélection.</p>

    <section v-for="[rayon, lignes] in (vue?.valide ? rayons : [])" :key="rayon" class="rayon verre">
      <h2>{{ rayon }}</h2>
      <div v-for="l in lignes" :key="l.cle" class="article" :class="{ coche: vue?.coches.includes(l.cle) }">
        <label class="case">
          <input type="checkbox" :checked="vue?.coches.includes(l.cle)" @change="cocher(l.cle, ($event.target as HTMLInputElement).checked)">
          <span class="texte">
            <span class="nom">{{ l.produit.nom }}</span>
            <span class="gris">{{ l.quantite }}</span>
          </span>
        </label>
        <button class="cout" title="Corriger le prix" @click="correction.cle === l.cle ? (correction.cle = null) : ouvrirCorrection(l)">
          {{ euros(l.cout) }}<small v-if="l.produit.prixCorrige"> ✎</small>
        </button>
        <form v-if="correction.cle === l.cle" class="correction" @submit.prevent="enregistrerCorrection(l)">
          <label>Ton prix {{ nomMagasin }} <input v-model="correction.prix" inputmode="decimal" autofocus> {{ unitePrix(l.produit) }}</label>
          <label v-if="l.produit.magasin === 'estimation'">Poids d'une pièce <input v-model="correction.poids" inputmode="numeric"> g</label>
          <span v-if="correction.erreur" class="erreur">{{ correction.erreur }}</span>
          <span class="boutons">
            <button class="btn petit" type="submit">Enregistrer</button>
            <button v-if="l.produit.prixCorrige" class="lien" type="button" @click="enregistrerCorrection(l, true)">Revenir au prix lu</button>
          </span>
        </form>
      </div>
    </section>

    <p v-if="vue?.valide && vue?.achats.placard.length" class="note">Déjà au placard : {{ vue.achats.placard.join(', ') }}.</p>
    <p v-if="vue?.valide && manquants.length" class="note">Sans prix, à trouver en plus : {{ manquants.join(', ') }}.</p>

    <template v-if="vue?.valide && vue?.achats.lignes.length">
      <button class="lien" @click="texteVisible = !texteVisible">{{ texteVisible ? 'Masquer le texte copié' : 'Voir le texte copié' }}</button>
      <textarea v-if="texteVisible" readonly :value="vue.export" />
    </template>
  </main>
</template>

<style scoped>
.etroit { max-width: 760px; }
.entete { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 10px; }
.total { color: var(--orange); }
.rayon { padding: 14px 20px; margin-bottom: 14px; }
h2 { margin: 0 0 6px; font-size: 13px; text-transform: uppercase; letter-spacing: 1.2px; color: var(--texte-pale); }
.article { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 6px 12px; padding: 7px 0; border-bottom: 1px solid var(--bord); }
.article:last-child { border-bottom: 0; }
.case { display: flex; align-items: center; gap: 12px; cursor: pointer; }
.case input { width: 20px; height: 20px; accent-color: var(--vert); }
.texte { display: flex; flex-direction: column; }
.nom { font-weight: 600; }
.article.coche .texte { opacity: .4; text-decoration: line-through; }
.cout { border: 0; background: none; font: inherit; font-weight: 700; cursor: pointer; color: var(--texte); }
.cout:hover { color: var(--orange); }
.cout small { color: var(--orange); }
.correction { grid-column: 1 / 3; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; background: var(--vert-clair); border-radius: 12px; padding: 10px 14px; font-size: 14px; }
.correction input { width: 64px; padding: 4px 8px; border-radius: 8px; border: 1px solid var(--bord); font: inherit; }
.boutons { display: flex; align-items: center; gap: 10px; }
.btn.petit { padding: 7px 14px; font-size: 13.5px; }
.erreur { color: #c8412b; }
.note { color: var(--texte-doux); font-size: 14px; margin: 6px 0; }
textarea { width: 100%; height: 280px; margin-top: 8px; border-radius: 12px; border: 1px solid var(--bord); padding: 12px; font: 12.5px/1.5 ui-monospace, Menlo, monospace; color: var(--texte-doux); background: #fff; }
</style>
