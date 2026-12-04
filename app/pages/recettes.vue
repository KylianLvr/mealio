<script setup lang="ts">
// Écran de la réserve de recettes, avec le coût estimé de chacune. Les
// réglages, le menu et la liste de courses viendront aux étapes suivantes.
type TypeRecette = 'rapide' | 'classique' | 'longue'

const TYPES: { cle: TypeRecette, nom: string, detail: string }[] = [
  { cle: 'rapide', nom: 'Rapides', detail: '20 min maximum' },
  { cle: 'classique', nom: 'Classiques', detail: '25 à 35 min' },
  { cle: 'longue', nom: 'Longues', detail: '40 min et plus' },
]

const personnes = ref(2)
const { data: recettes, refresh: relireRecettes } = await useFetch('/api/recettes', { query: { personnes } })

// L'état de l'actualisation est tenu par le cadre commun (app.vue) :
// pendant qu'elle avance, les nouvelles recettes apparaissent ici.
const { data: etat } = useNuxtData<{ enCours: boolean, faits: number, semaine: string | null }>('reserve')
watch(() => [etat.value?.enCours, etat.value?.faits], () => relireRecettes())

const typeChoisi = ref<TypeRecette | null>(null)
const visibles = computed(() => (recettes.value ?? []).filter((r) => !typeChoisi.value || r.type === typeChoisi.value))
const nombre = (type: TypeRecette) => (recettes.value ?? []).filter((r) => r.type === type).length

const euros = (montant: number) => `${montant.toFixed(2).replace('.', ',')} €`

const coutMoyen = computed(() => {
  const liste = recettes.value ?? []
  return liste.length ? liste.reduce((somme, r) => somme + r.cout.total, 0) / liste.length : 0
})

interface Ligne {
  brut: string
  statut: 'valide' | 'provisoire' | 'placard' | 'manquant'
  produit: { nom: string } | null
  cout: number | null
  fiabilite: 'ok' | 'approximatif' | null
}

const ouverte = ref<string | null>(null)
const lignes = ref<Ligne[]>([])

async function charger(id: string) {
  const detail = await $fetch<{ lignes: Ligne[] }>(`/api/recettes/${id}`, { query: { personnes: personnes.value } })
  lignes.value = detail.lignes
}

async function basculer(id: string) {
  if (ouverte.value === id) {
    ouverte.value = null
    return
  }
  await charger(id)
  ouverte.value = id
}

// Changer le nombre de personnes recalcule aussi le détail ouvert.
watch(personnes, () => { if (ouverte.value) charger(ouverte.value) })

const NOTES: Record<string, string> = { provisoire: 'à valider', placard: 'placard', manquant: 'sans prix' }
</script>

<template>
  <main>
    <h1>Recettes</h1>
    <p class="sous-titre">
      La réserve dans laquelle le site piochera ton menu de la semaine. Les coûts sont des estimations :
      ils deviennent fiables à mesure que tu valides les produits dans « Ingrédients ».
    </p>

    <div class="tuiles">
      <div class="verre tuile sombre">
        <div class="libelle">En réserve</div>
        <div class="valeur">{{ recettes?.length ?? 0 }}</div>
        <div class="note">Menu HelloFresh {{ etat?.semaine }}</div>
      </div>
      <div class="verre tuile">
        <div class="libelle">Coût moyen estimé</div>
        <div class="valeur">{{ euros(coutMoyen) }}</div>
        <div class="note">par recette, pour {{ personnes }} personne{{ personnes > 1 ? 's' : '' }}</div>
      </div>
      <div class="verre tuile">
        <div class="libelle">Rapides</div>
        <div class="valeur">{{ nombre('rapide') }}</div>
        <div class="note">20 min maximum</div>
      </div>
      <div class="verre tuile">
        <div class="libelle">Classiques et longues</div>
        <div class="valeur">{{ nombre('classique') + nombre('longue') }}</div>
        <div class="note">25 min et plus</div>
      </div>
    </div>

    <div class="barre">
      <div class="filtres">
        <button class="filtre" :class="{ on: typeChoisi === null }" @click="typeChoisi = null">
          Toutes
        </button>
        <button
          v-for="t in TYPES" :key="t.cle" class="filtre" :class="{ on: typeChoisi === t.cle }"
          @click="typeChoisi = t.cle"
        >
          {{ t.nom }}
        </button>
      </div>
      <div class="filtres personnes">
        <button class="filtre" :disabled="personnes <= 1" @click="personnes--">
          −
        </button>
        <span class="compte">{{ personnes }} personne{{ personnes > 1 ? 's' : '' }}</span>
        <button class="filtre" :disabled="personnes >= 12" @click="personnes++">
          +
        </button>
      </div>
    </div>

    <p v-if="!visibles.length" class="vide">
      {{ etat?.enCours ? 'Les recettes arrivent au fur et à mesure…' : 'Aucune recette pour ce filtre.' }}
    </p>

    <div v-for="r in visibles" :key="r.id" class="verre ligne" :class="{ ouverte: ouverte === r.id }">
      <button class="resume" @click="basculer(r.id)">
        <span class="minutes">{{ r.minutes ?? '?' }}<small>min</small></span>
        <span class="texte">
          <span class="nom">{{ r.nom }}</span>
          <span class="sous">{{ r.sousTitre }}</span>
        </span>
        <span class="etiquettes">
          <span v-for="e in r.etiquettes.slice(0, 2)" :key="e" class="etiquette">{{ e }}</span>
        </span>
        <span class="cout">
          <span class="prix">≈ {{ euros(r.cout.total) }}</span>
          <span class="gris">
            {{ r.cout.manquants ? `${r.cout.manquants} sans prix` : `${euros(r.cout.total / personnes)} / pers.` }}
          </span>
        </span>
      </button>
      <div v-if="ouverte === r.id" class="detail">
        <div class="titre">Pour {{ personnes }} personne{{ personnes > 1 ? 's' : '' }} · quantités HelloFresh pour {{ r.portions }}</div>
        <div v-for="l in lignes" :key="l.brut" class="ingredient">
          <span>{{ l.brut }}</span>
          <span class="gris produit">{{ l.produit?.nom ?? '' }}</span>
          <span v-if="NOTES[l.statut]" class="badge" :class="l.statut">{{ NOTES[l.statut] }}</span>
          <span v-else-if="l.fiabilite === 'approximatif'" class="badge">approximatif</span>
          <span class="montant">{{ l.cout === null ? '—' : euros(l.cout) }}</span>
        </div>
        <a :href="r.url" target="_blank" rel="noopener">Voir la recette sur HelloFresh ↗</a>
      </div>
    </div>
  </main>
</template>

<style scoped>
.barre { display: flex; justify-content: space-between; align-items: flex-start; }
.personnes .filtre { font-weight: 800; padding: 6px 12px; }
.personnes .filtre:disabled { opacity: .3; cursor: default; }
.compte { padding: 6px 10px; font-size: 13.5px; font-weight: 600; min-width: 104px; text-align: center; }
.ligne { margin-bottom: 8px; transition: transform .15s, background .15s; }
.ligne:hover { transform: translateY(-1px); background: rgba(255, 255, 255, .09); }
.ligne.ouverte { background: var(--sombre); border-color: rgba(255, 90, 54, .6); }
.resume { display: grid; grid-template-columns: 62px 1fr auto 120px; align-items: center; gap: 14px; width: 100%; padding: 12px 18px; background: none; border: 0; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.minutes { font-weight: 800; font-size: 20px; letter-spacing: -.5px; color: var(--accent); }
.minutes small { font-size: 11px; font-weight: 500; margin-left: 3px; color: var(--texte-pale); }
.texte { min-width: 0; }
.nom { display: block; font-weight: 600; font-size: 15.5px; }
.sous { display: block; color: var(--texte-doux); font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.etiquettes { display: flex; gap: 6px; }
.etiquette { background: rgba(255, 255, 255, .07); border-radius: 999px; padding: 3px 10px; font-size: 12px; color: var(--texte-doux); white-space: nowrap; }
.cout { text-align: right; }
.cout .prix { display: block; font-weight: 700; font-size: 16px; color: var(--prix); }
.detail { padding: 2px 18px 18px 94px; }
.titre { font-size: 11.5px; text-transform: uppercase; letter-spacing: 1.4px; color: var(--texte-pale); margin-bottom: 8px; }
.ingredient { display: grid; grid-template-columns: minmax(220px, 1.1fr) 1fr auto 70px; gap: 12px; align-items: baseline; padding: 4px 0; border-bottom: 1px solid rgba(255, 255, 255, .05); }
.produit { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.montant { text-align: right; font-weight: 600; }
.badge { font-size: 11.5px; color: var(--prix); border: 1px solid rgba(255, 176, 58, .4); border-radius: 999px; padding: 1px 8px; white-space: nowrap; }
.badge.placard { color: var(--ok); border-color: rgba(155, 231, 176, .4); }
.badge.manquant { color: #ff8a70; border-color: rgba(255, 138, 112, .45); }
a { display: inline-block; margin-top: 12px; color: var(--accent); font-weight: 600; text-decoration: none; }
</style>
