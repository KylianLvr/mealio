<script setup lang="ts">
// La fiche d'une recette, façon site de box repas : grande photo avec le titre,
// chiffres clés, ingrédients en photos (quantités pour ton nombre de personnes,
// prix estimé), ustensiles, étapes en photos, nutrition et allergènes.
interface Ligne {
  brut: string, nom: string, quantite: number | null, unite: string | null,
  statut: 'valide' | 'provisoire' | 'placard' | 'manquant', cout: number | null
}
interface Fiche {
  id: string, nom: string, sousTitre: string | null, image: string | null, minutes: number | null,
  source: string, note: number | null, avis: number | null
  revisitee: boolean, aUneRevision: boolean, changements: { avant: string, apres: string, raison: string }[]
  personnes: number, total: number, manquants: number, lignes: Ligne[]
  details: {
    etapes?: { numero: number, consignes: string[], photos: string[] }[]
    ingredients?: { nom: string, photo: string | null }[]
    nutrition?: { nom: string, valeur: number, unite: string }[]
    allergenes?: string[]
    ustensiles?: string[]
    difficulte?: number | null
  } | null
}

const props = defineProps<{ id: string, personnes: number, action?: string }>()
const emit = defineEmits<{ fermer: [], action: [] }>()

const fiche = ref<Fiche | null>(null)
const erreur = ref(false)
// Une recette revisitée s'ouvre dans sa version revisitée ; on peut revoir l'originale.
const originale = ref(false)
watch(() => [props.id, props.personnes, originale.value], async () => {
  try {
    fiche.value = await $fetch<Fiche>(`/api/recettes/${encodeURIComponent(props.id)}`, {
      query: { personnes: props.personnes, ...(originale.value ? { originale: 1 } : {}) },
    })
  } catch {
    erreur.value = true
  }
}, { immediate: true })

const details = computed(() => fiche.value?.details ?? {})
const photoIngredient = computed(() => new Map((details.value.ingredients ?? []).map((i) => [i.nom, i.photo])))
const aAcheter = computed(() => (fiche.value?.lignes ?? []).filter((l) => l.statut !== 'placard'))
const auPlacard = computed(() => (fiche.value?.lignes ?? []).filter((l) => l.statut === 'placard'))
const valeur = (nom: string) => details.value.nutrition?.find((n) => n.nom === nom)
const DIFFICULTES: Record<number, string> = { 1: 'Facile', 2: 'Moyen', 3: 'Difficile' }

const surEchap = (evenement: KeyboardEvent) => { if (evenement.key === 'Escape') emit('fermer') }
onMounted(() => window.addEventListener('keydown', surEchap))
onBeforeUnmount(() => window.removeEventListener('keydown', surEchap))
</script>

<template>
  <div class="voile" @click.self="emit('fermer')">
    <article class="fiche">
      <button class="croix" title="Fermer" @click="emit('fermer')">×</button>
      <p v-if="erreur" class="vide">Impossible d'ouvrir cette recette.</p>
      <p v-else-if="!fiche" class="vide">Chargement…</p>

      <template v-else>
        <header class="couverture">
          <img v-if="photo(fiche.image, 900)" :src="photo(fiche.image, 900)!" :alt="fiche.nom">
          <div class="titre">
            <h2>{{ fiche.nom }}</h2>
            <p>{{ fiche.sousTitre }}</p>
          </div>
        </header>

        <div class="contenu">
          <section v-if="fiche.aUneRevision" class="revisite">
            <template v-if="fiche.revisitee">
              <h3>✎ Recette revisitée <small>avec des ingrédients courants</small></h3>
              <ul>
                <li v-for="c in fiche.changements" :key="c.avant">
                  <s>{{ c.avant }}</s> → <b>{{ c.apres || 'retiré' }}</b><span v-if="c.raison" class="raison"> · {{ c.raison }}</span>
                </li>
              </ul>
              <button class="lien" @click="originale = true">Voir la recette d'origine</button>
            </template>
            <template v-else>
              <h3>Recette d'origine</h3>
              <button class="lien" @click="originale = false">← Revenir à la version revisitée</button>
            </template>
          </section>
          <div class="chiffres">
            <div><small>Temps total</small><b>⏱ {{ fiche.minutes ?? '?' }} min</b></div>
            <div v-if="valeur('Calories')"><small>Calories</small><b>🔥 {{ Math.round(valeur('Calories')!.valeur) }} kcal</b></div>
            <div v-if="valeur('Protéines')"><small>Protéines</small><b>💪 {{ valeur('Protéines')!.valeur }} g</b></div>
            <div v-if="details.difficulte"><small>Difficulté</small><b>{{ DIFFICULTES[details.difficulte] ?? '' }}</b></div>
            <div v-if="fiche.source !== 'hellofresh'"><small>Recette {{ SITES[fiche.source] ?? fiche.source }}</small><b>{{ fiche.note ? `★ ${String(fiche.note).replace('.', ',')}` : '—' }}<small v-if="fiche.avis"> ({{ fiche.avis }} avis)</small></b></div>
            <div class="prix"><small>Prix estimé</small><b>≈ {{ euros(fiche.total) }}</b></div>
          </div>

          <section>
            <h3>Ingrédients <small>pour {{ fiche.personnes }} personne{{ fiche.personnes > 1 ? 's' : '' }}</small></h3>
            <ul class="ingredients">
              <li v-for="l in aAcheter" :key="l.brut">
                <span class="icone">
                  <img v-if="photo(photoIngredient.get(l.nom), 96)" :src="photo(photoIngredient.get(l.nom), 96)!" :alt="l.nom" loading="lazy">
                </span>
                <span class="texte">
                  <b>{{ l.nom }}</b>
                  <small>{{ quantiteLisible(l.quantite, l.unite) }}</small>
                </span>
                <span class="cout">{{ l.cout === null ? '' : l.cout > 0 ? euros(l.cout) : '' }}</span>
              </li>
            </ul>
            <template v-if="auPlacard.length">
              <h4>Déjà dans ton placard</h4>
              <ul class="ingredients">
                <li v-for="l in auPlacard" :key="l.brut">
                  <span class="icone">
                    <img v-if="photo(photoIngredient.get(l.nom), 96)" :src="photo(photoIngredient.get(l.nom), 96)!" :alt="l.nom" loading="lazy">
                  </span>
                  <span class="texte"><b>{{ l.nom }}</b><small>{{ quantiteLisible(l.quantite, l.unite) }}</small></span>
                </li>
              </ul>
            </template>
          </section>

          <section v-if="details.ustensiles?.length">
            <h3>Ustensiles</h3>
            <p class="liste">{{ details.ustensiles.join(' · ') }}</p>
          </section>

          <section v-if="details.etapes?.length">
            <h3>Préparation</h3>
            <div class="etapes">
              <div v-for="e in details.etapes" :key="e.numero" class="etape">
                <div class="photo-etape">
                  <img v-if="e.photos[0]" :src="photo(e.photos[0], 560)!" :alt="`Étape ${e.numero}`" loading="lazy">
                  <span class="numero">{{ e.numero }}</span>
                </div>
                <ul>
                  <li v-for="(c, i) in e.consignes" :key="i">{{ c }}</li>
                </ul>
              </div>
            </div>
          </section>
          <p v-else class="gris">Les étapes de cette recette n'ont pas encore été lues ; elles apparaîtront après la prochaine mise à jour.</p>

          <section v-if="details.nutrition?.length">
            <h3>Valeurs nutritionnelles <small>par portion</small></h3>
            <table>
              <tr v-for="n in details.nutrition" :key="n.nom">
                <td>{{ n.nom }}</td>
                <td>{{ n.valeur }} {{ n.unite }}</td>
              </tr>
            </table>
          </section>

          <section v-if="details.allergenes?.length">
            <h3>Allergènes</h3>
            <p class="liste"><b>{{ details.allergenes.join(' · ') }}</b></p>
          </section>
        </div>
        <footer v-if="action" class="pied-action">
          <button class="btn" @click="emit('action')">+ {{ action }}</button>
        </footer>
      </template>
    </article>
  </div>
</template>

<style scoped>
.voile { position: fixed; inset: 0; z-index: 60; background: rgba(29, 42, 31, .4); backdrop-filter: blur(5px); display: flex; justify-content: center; padding: 24px; overflow-y: auto; }
.fiche { position: relative; width: 760px; max-width: 100%; height: fit-content; background: var(--fond); border-radius: 22px; overflow: hidden; box-shadow: 0 30px 90px rgba(0, 0, 0, .3); animation: entree .2s ease-out; }
@keyframes entree { from { transform: translateY(16px); opacity: 0; } }
.croix { position: absolute; top: 16px; right: 16px; z-index: 2; width: 44px; height: 44px; border-radius: 50%; border: 0; background: rgba(255, 255, 255, .94); font-size: 26px; line-height: 1; cursor: pointer; box-shadow: var(--ombre); }
.couverture { position: relative; aspect-ratio: 4 / 3; background: var(--vert-clair); }
.couverture img { width: 100%; height: 100%; object-fit: cover; display: block; }
.titre { position: absolute; inset: auto 0 0 0; padding: 70px 26px 22px; background: linear-gradient(transparent, rgba(0, 0, 0, .65)); color: #fff; }
.titre h2 { margin: 0; font-size: 32px; font-weight: 900; letter-spacing: -.8px; line-height: 1.1; }
.titre p { margin: 6px 0 0; font-size: 16px; opacity: .92; }
.contenu { padding: 20px 26px 30px; }
.chiffres { display: flex; flex-wrap: wrap; gap: 10px 28px; padding-bottom: 18px; border-bottom: 1px solid var(--bord); }
.chiffres div { display: flex; flex-direction: column; }
.chiffres small { font-size: 12px; font-weight: 700; color: var(--texte-doux); }
.chiffres b { font-size: 16px; }
.chiffres .prix b { color: var(--orange); }
section { padding: 20px 0 4px; }
h3 { margin: 0 0 12px; font-size: 21px; font-weight: 800; letter-spacing: -.3px; }
h3 small { font-size: 14px; font-weight: 500; color: var(--texte-doux); margin-left: 6px; }
h4 { margin: 18px 0 10px; font-size: 16px; font-weight: 800; }
.ingredients { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 12px 24px; }
.ingredients li { display: flex; align-items: center; gap: 12px; }
.icone { flex: 0 0 48px; height: 48px; border-radius: 50%; background: #fff; display: grid; place-items: center; overflow: hidden; box-shadow: inset 0 0 0 1px var(--bord); }
.icone img { width: 40px; height: 40px; object-fit: contain; }
.texte { display: flex; flex-direction: column; flex: 1; min-width: 0; }
.texte b { font-size: 15px; line-height: 1.25; }
.texte small { color: var(--texte-doux); font-size: 13.5px; }
.cout { color: var(--orange); font-weight: 700; font-size: 13.5px; }
.liste { margin: 0; color: var(--texte); }
.etapes { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; }
.photo-etape { position: relative; aspect-ratio: 3 / 2; border-radius: 12px; overflow: hidden; background: var(--vert-clair); }
.photo-etape img { width: 100%; height: 100%; object-fit: cover; display: block; }
.numero { position: absolute; top: 10px; left: 10px; width: 30px; height: 30px; border-radius: 50%; background: #fff; display: grid; place-items: center; font-weight: 900; }
.etape ul { margin: 10px 0 0; padding-left: 18px; font-size: 14.5px; line-height: 1.5; }
.etape li { margin-bottom: 4px; }
table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 12px; overflow: hidden; }
td { padding: 9px 14px; border-bottom: 1px solid var(--bord); font-size: 14.5px; }
td:last-child { text-align: right; font-weight: 600; }
tr:last-child td { border-bottom: 0; }
.pied-action { position: sticky; bottom: 0; padding: 14px 26px; background: rgba(246, 244, 238, .9); backdrop-filter: blur(12px); border-top: 1px solid var(--bord); display: flex; justify-content: flex-end; }
.revisite { background: var(--vert-clair); border-radius: 14px; padding: 14px 18px; margin-bottom: 18px; }
.revisite h3 { margin: 0 0 8px; }
.revisite ul { margin: 0 0 8px; padding-left: 18px; }
.revisite li { margin: 3px 0; }
.revisite s { color: var(--texte-doux); }
.revisite .raison { color: var(--texte-doux); font-size: 13.5px; }
</style>
