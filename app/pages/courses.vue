<script setup lang="ts">
// Étape 3 : la liste de courses. Par rayon, à cocher ; un clic sur un produit
// permet d'en choisir un autre (retenu pour les semaines suivantes) ou de dire
// qu'on l'a déjà ; un clic sur un prix permet de le corriger. En haut, le texte
// à copier pour l'IA qui remplit le panier.
interface Produit {
  magasin: string, id: string, nom: string, marque?: string | null, conditionnement?: string | null,
  prix: number | null, prixDeBase: number | null, uniteDeBase: string | null, poidsPieceG: number | null, prixCorrige: boolean
  remplacant?: boolean
}
interface Ligne {
  cle: string, rayon: string, quantite: string, produit: Produit, ingredients: string[], cout: number, provisoire: boolean, remplacant: boolean
  paquets: number | null, depuisStock: number, chezToi: boolean, aAcheter: boolean, aCongeler: boolean, minimum?: boolean
}
interface Vue {
  reglages: { budget: number, magasin: string }
  valide: boolean
  coches: string[]
  achats: { lignes: Ligne[], total: number, manquants: { ingredient: string }[], placard: string[], sans: string[] }
  export: string
  possible: { notes: boolean, aside: boolean }
  colruyt: { ecart: number, paniers: number }
  coursesFaites: string | null
}

const MAGASINS: Record<string, string> = { colruyt: 'Colruyt', aldi: 'Aldi' }
const { data: vue, refresh } = await useFetch<Vue>('/api/semaine', { key: 'courses' })
watch(useState('mealio-version'), () => refresh())

// Ce qui vient entièrement du garde-manger n'est pas à acheter : bloc à part.
const aAcheter = computed(() => (vue.value?.achats.lignes ?? []).filter((l) => l.cout > 0 || l.paquets !== 0))
const dejaChezToi = computed(() => (vue.value?.achats.lignes ?? []).filter((l) => !(l.cout > 0 || l.paquets !== 0) && !l.chezToi))
const sansDouteChezToi = computed(() => (vue.value?.achats.lignes ?? []).filter((l) => l.chezToi))
async function marquerAAcheter(cle: string, acheter: boolean) {
  await $fetch('/api/chez-toi', { method: 'POST', body: { cle, acheter } })
  await refresh()
}
const rayons = computed(() => {
  const groupes = new Map<string, Ligne[]>()
  for (const l of aAcheter.value) groupes.set(l.rayon, [...(groupes.get(l.rayon) ?? []), l])
  return [...groupes.entries()].sort(([a], [b]) => a.localeCompare(b))
})
const restants = computed(() => aAcheter.value.filter((l) => !vue.value?.coches.includes(l.cle)).length)

// Après les courses : les restes qui se gardent vont au garde-manger.
const finCourses = ref(false)
async function coursesFaites() {
  if (!window.confirm('Tu as fait tes courses ? Les restes des produits qui se gardent (sauces, épices, riz, pâtes, conserves…) iront dans ton garde-manger pour les semaines suivantes.')) return
  finCourses.value = true
  try {
    const { gardes } = await $fetch<{ gardes: number }>('/api/semaine/courses-faites', { method: 'POST' })
    await refresh()
    afficher(`✓ ${gardes} reste${gardes > 1 ? 's' : ''} rangé${gardes > 1 ? 's' : ''} au garde-manger : Mealio les utilisera d'abord la semaine prochaine.`)
  } catch (e: any) {
    afficher(e?.data?.message ?? 'Impossible pour le moment.', true)
  } finally {
    finCourses.value = false
  }
}
const version = useState('mealio-version', () => 0)
async function commencerNouvelleSemaine() {
  await $fetch('/api/semaine/nouvelle', { method: 'POST' })
  version.value++
  await navigateTo('/')
}
const dateCourses = computed(() => vue.value?.coursesFaites
  ? new Date(vue.value.coursesFaites).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' })
  : '')
const manquants = computed(() => [...new Set((vue.value?.achats.manquants ?? []).map((m) => m.ingredient))])
const nomMagasin = computed(() => MAGASINS[vue.value?.reglages.magasin ?? ''] ?? '')

async function cocher(cle: string, coche: boolean) {
  if (!vue.value) return
  vue.value.coches = coche ? [...vue.value.coches, cle] : vue.value.coches.filter((c) => c !== cle)
  await $fetch('/api/semaine/cocher', { method: 'POST', body: { cle, coche } })
}

// Un seul panneau ouvert à la fois : choix du produit ou correction du prix.
const correction = reactive({ cle: null as string | null, prix: '', poids: '', erreur: '' })
function ouvrirCorrection(l: Ligne) {
  choixProduit.cle = null
  const p = l.produit
  Object.assign(correction, { cle: l.cle, prix: String(p.prixDeBase ?? p.prix ?? '').replace('.', ','), poids: p.poidsPieceG ? String(p.poidsPieceG) : '', erreur: '' })
}

// Choisir un autre produit pour un ingrédient (ou pour un ingrédient resté sans prix).
const choixProduit = reactive({ cle: null as string | null, ingredients: [] as string[], recherche: '', resultats: [] as Produit[] })
async function chercher(texte: string, ingredient?: string) {
  if (ingredient) {
    choixProduit.resultats = await $fetch<Produit[]>('/api/produits', { query: { ingredient } })
    return
  }
  choixProduit.resultats = texte.trim().length < 2 ? [] : await $fetch<Produit[]>('/api/produits', { query: { q: texte } })
}
async function ouvrirChoix(cle: string, ingredients: string[]) {
  correction.cle = null
  if (choixProduit.cle === cle) {
    choixProduit.cle = null
    return
  }
  Object.assign(choixProduit, { cle, ingredients, recherche: '', resultats: [] })
  await chercher('', ingredients[0])
}
let minuteurRecherche: ReturnType<typeof setTimeout> | undefined
watch(() => choixProduit.recherche, (texte) => {
  clearTimeout(minuteurRecherche)
  minuteurRecherche = setTimeout(() => (texte ? chercher(texte) : chercher('', choixProduit.ingredients[0])), 300)
})
async function choisirProduit(p: Produit) {
  for (const ingredient of choixProduit.ingredients) {
    await $fetch('/api/liens', { method: 'POST', body: { ingredient, magasin: p.magasin, produitId: p.id } })
  }
  choixProduit.cle = null
  await refresh()
}
async function dejaALaMaison() {
  for (const ingredient of choixProduit.ingredients) {
    await $fetch('/api/placard', { method: 'POST', body: { ingredient } })
  }
  choixProduit.cle = null
  await refresh()
}
// Ingrédients sans produit : les remplaçants sont proposés d'office, sans rien taper.
const remplacantsManquants = ref<Record<string, Produit[]>>({})
watch(manquants, async (liste) => {
  const resultats = await Promise.all(liste.map((ingredient) => $fetch<Produit[]>('/api/produits', { query: { ingredient } })))
  remplacantsManquants.value = Object.fromEntries(liste.map((ingredient, i) => [ingredient, resultats[i] ?? []]))
}, { immediate: true })

async function choisirPour(ingredient: string, p: Produit) {
  await $fetch('/api/liens', { method: 'POST', body: { ingredient, magasin: p.magasin, produitId: p.id } })
  await refresh()
}
async function mePasserDe(ingredient: string) {
  await $fetch('/api/sans', { method: 'POST', body: { ingredient } })
  await refresh()
}
async function nePlusMePasserDe(ingredient: string) {
  await $fetch('/api/sans', { method: 'DELETE', query: { ingredient } })
  await refresh()
}
const prixSaisi = reactive<Record<string, string>>({})
const erreurPrix = ref<string | null>(null)
async function mettreUnPrix(ingredient: string) {
  try {
    await $fetch('/api/produits/perso', { method: 'POST', body: { ingredient, prix: prixSaisi[ingredient] } })
    erreurPrix.value = null
    await refresh()
  } catch {
    erreurPrix.value = ingredient
  }
}

const detailProduit = (p: Produit) => [p.marque, p.conditionnement].filter(Boolean).join(' · ')
const prixProduit = (p: Produit) => (p.prix !== null ? euros(p.prix) : p.prixDeBase !== null ? `${euros(p.prixDeBase)}/${p.uniteDeBase}` : '')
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

// Après une commande Colruyt : le total réel des produits fait apprendre l'écart de prix.
const totalReel = ref('')
const ecartTexte = computed(() => {
  const e = vue.value?.colruyt.ecart ?? 1
  return `${e >= 1 ? '+' : ''}${Math.round((e - 1) * 100)} %`
})
// Après la commande : la réponse de l'agent contient le vrai prix de chaque produit.
async function enregistrerRecap(aside: boolean) {
  try {
    const r = await $fetch<{ prix: number, introuvables: string[], total: number | null }>(
      '/api/colruyt/recap', { method: 'POST', body: aside ? { aside: true } : { texte: totalReel.value } })
    totalReel.value = ''
    await refresh()
    afficher(`✓ ${r.prix} prix réel${r.prix > 1 ? 's' : ''} retenu${r.prix > 1 ? 's' : ''}`
      + (r.introuvables.length ? `, ${r.introuvables.length} introuvable${r.introuvables.length > 1 ? 's' : ''} noté${r.introuvables.length > 1 ? 's' : ''} (${r.introuvables.join(', ')})` : '')
      + (r.total !== null ? `, total réel ${euros(r.total)}.` : '.'))
  } catch (e: any) {
    afficher(e?.data?.message ?? 'Récapitulatif illisible.', true)
  }
}

// Envoyer dans Notes, ou confier les courses à l'agent Aside.
const message = ref<{ texte: string, erreur: boolean } | null>(null)
function afficher(texte: string, erreur = false) {
  message.value = { texte, erreur }
  setTimeout(() => { if (message.value?.texte === texte) message.value = null }, 6000)
}
const envoiNotes = ref(false)
async function envoyerDansNotes() {
  envoiNotes.value = true
  try {
    await $fetch('/api/notes', { method: 'POST' })
    afficher('✓ Liste ajoutée dans Notes (et sur ton téléphone si Notes est synchronisé avec iCloud).')
  } catch (e: any) {
    afficher(e?.data?.message ?? 'Impossible d\'envoyer la liste dans Notes.', true)
  } finally {
    envoiNotes.value = false
  }
}
async function faireAvecAside() {
  const ok = window.confirm(`Aside va ouvrir ${nomMagasin.value} dans son navigateur et remplir ton panier avec cette liste.\n\nIl ne validera pas la commande et ne paiera pas : tu vérifies et tu paies toi-même.\n\nLancer Aside ?`)
  if (!ok) return
  try {
    await $fetch('/api/aside', { method: 'POST' })
    afficher('✓ Aside est lancé : suis ses progrès dans son navigateur.')
  } catch (e: any) {
    afficher(e?.data?.message ?? 'Impossible de lancer Aside.', true)
  }
}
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
      <div v-if="vue?.valide && vue?.achats.lignes.length" class="envois">
        <button v-if="vue.possible.aside && vue.reglages.magasin !== 'aldi'" class="btn" @click="faireAvecAside">
          🛒 Faire mes courses avec Aside
        </button>
        <button v-if="vue.possible.notes" class="btn clair" :disabled="envoiNotes" @click="envoyerDansNotes">
          {{ envoiNotes ? 'Envoi…' : '📝 Envoyer dans Notes' }}
        </button>
        <button class="btn clair" @click="copier">
          {{ copie ? 'Copié ✓' : vue.reglages.magasin === 'aldi' ? 'Copier la liste' : 'Copier pour l\'IA' }}
        </button>
      </div>
    </div>
    <p v-if="message" class="message" :class="{ erreur: message.erreur }">{{ message.texte }}</p>

    <div v-if="vue?.coursesFaites" class="faites verre">
      <span>✓ Courses faites {{ dateCourses }} : les restes qui se gardent sont au garde-manger.</span>
      <button class="btn" @click="commencerNouvelleSemaine">Commencer une nouvelle semaine →</button>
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
            <button class="nom" type="button" title="Choisir un autre produit" @click.prevent="ouvrirChoix(l.cle, l.ingredients)">
              {{ l.produit.nom }}<span v-if="l.provisoire" class="a-verifier" title="Choisi par le site : clique pour vérifier">•</span>
            </button>
            <span class="gris">
              {{ l.quantite }}
              <template v-if="l.remplacant"> · <b class="remplace">remplace</b> {{ l.ingredients.join(', ') }}</template>
              <template v-else-if="l.ingredients[0] !== l.produit.nom"> · pour {{ l.ingredients.join(', ') }}</template>
              <template v-if="l.aCongeler"> · <b class="congeler">❄ congèle le reste</b></template>
              <template v-if="l.minimum"> · <span title="Prix estimé : ce produit frais se vend au paquet, pas à la part">achat minimum estimé</span></template>
              <button v-if="l.aAcheter" class="lien" title="Ne plus l'acheter pour une petite dose" @click.prevent="marquerAAcheter(l.cle, false)"> · j'en ai finalement</button>
            </span>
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
        <div v-if="choixProduit.cle === l.cle" class="choix">
          <div class="propositions">
            <button
              v-for="p in choixProduit.resultats.filter((x) => x.id !== l.produit.id).slice(0, 4)" :key="p.magasin + p.id"
              class="produit" @click="choisirProduit(p)"
            >
              <b>{{ p.nom }}</b><small>{{ p.remplacant ? 'remplaçant · ' : '' }}{{ detailProduit(p) }}</small><span class="prix">{{ prixProduit(p) }}</span>
            </button>
          </div>
          <input v-model="choixProduit.recherche" placeholder="Chercher un autre produit…">
          <span class="boutons">
            <button v-if="l.provisoire" class="lien" @click="choisirProduit(l.produit)">✓ Garder « {{ l.produit.nom }} »</button>
            <button class="lien" @click="dejaALaMaison">Je l'ai déjà à la maison</button>
          </span>
        </div>
      </div>
    </section>

    <section v-if="vue?.valide && sansDouteChezToi.length" class="rayon verre stock">
      <h2>Vérifie ton placard</h2>
      <p class="gris">Une petite dose de condiment : tu en as sans doute déjà, ce n'est pas compté.</p>
      <div v-for="l in sansDouteChezToi" :key="l.cle" class="article">
        <span class="texte"><span class="nom-stock">{{ l.produit.nom }}</span><span class="gris">pour {{ l.ingredients.join(', ') }}</span></span>
        <button class="lien" @click="marquerAAcheter(l.cle, true)">Je n'en ai pas → l'acheter</button>
      </div>
    </section>

    <section v-if="vue?.valide && dejaChezToi.length" class="rayon verre stock">
      <h2>Déjà chez toi · garde-manger</h2>
      <div v-for="l in dejaChezToi" :key="l.cle" class="article">
        <span class="texte"><span class="nom-stock">{{ l.produit.nom }}</span><span class="gris">reste des semaines passées · pour {{ l.ingredients.join(', ') }}</span></span>
        <span class="gris">0 €</span>
      </div>
    </section>

    <div v-if="vue?.valide && aAcheter.length && !vue.coursesFaites" class="fin">
      <button class="btn" :disabled="finCourses" @click="coursesFaites">✓ J'ai fait mes courses</button>
      <span class="gris">Les restes de sauces, épices, riz, pâtes, conserves… iront au garde-manger pour la semaine suivante.</span>
    </div>

    <p v-if="vue?.valide && vue?.achats.placard.length" class="note">Déjà au placard : {{ vue.achats.placard.join(', ') }}.</p>
    <p v-if="vue?.valide && vue?.achats.sans.length" class="note">
      Tu t'en passes :
      <span v-for="(s, i) in vue.achats.sans" :key="s">{{ i ? ', ' : '' }}{{ s }} <button class="lien annuler" title="Ne plus s'en passer" @click="nePlusMePasserDe(s)">↺</button></span>
    </p>
    <section v-if="vue?.valide && manquants.length" class="rayon verre">
      <h2>Introuvables au magasin</h2>
      <div v-for="m in manquants" :key="m" class="introuvable">
        <b>{{ m }}</b>
        <div v-if="remplacantsManquants[m]?.length" class="propositions">
          <span class="gris">Remplacer par :</span>
          <button v-for="p in remplacantsManquants[m]!.slice(0, 3)" :key="p.magasin + p.id" class="produit" @click="choisirPour(m, p)">
            <b>{{ p.nom }}</b><small>{{ detailProduit(p) }}</small><span class="prix">{{ prixProduit(p) }}</span>
          </button>
        </div>
        <span v-else class="gris">Aucun remplaçant trouvé.</span>
        <div class="boutons">
          <button class="lien" @click="mePasserDe(m)">Je m'en passe</button>
          <form class="prix-perso" @submit.prevent="mettreUnPrix(m)">
            <span class="gris">ou mettre un prix :</span>
            <input v-model="prixSaisi[m]" inputmode="decimal" placeholder="1,50"> €
            <button class="lien" type="submit">OK</button>
            <span v-if="erreurPrix === m" class="erreur">prix invalide</span>
          </form>
          <button class="lien discret" @click="ouvrirChoix(`manquant|${m}`, [m])">Chercher autre chose</button>
        </div>
        <div v-if="choixProduit.cle === `manquant|${m}`" class="choix">
          <input v-model="choixProduit.recherche" placeholder="Chercher un produit…">
          <div class="propositions">
            <button v-for="p in choixProduit.resultats.slice(0, 5)" :key="p.magasin + p.id" class="produit" @click="choisirProduit(p)">
              <b>{{ p.nom }}</b><small>{{ detailProduit(p) }}</small><span class="prix">{{ prixProduit(p) }}</span>
            </button>
          </div>
        </div>
      </div>
    </section>

    <section v-if="vue?.valide && vue.reglages.magasin === 'colruyt'" class="colruyt verre">
      <p>
        <b>Prix Colruyt</b> estimés d'après Aldi<template v-if="vue.colruyt.paniers >= 8">, corrigés de {{ ecartTexte }} d'après
          {{ vue.colruyt.paniers }} produit{{ vue.colruyt.paniers > 1 ? 's' : '' }} comparé{{ vue.colruyt.paniers > 1 ? 's' : '' }} dans tes paniers</template>.
        Commande en ligne : frais Collect&amp;Go en plus (environ 12,95 € : 5,95 € de service et 7,00 € de livraison), hors budget.
      </p>
      <div class="reel recap">
        <span>Quand l'agent a fini, Mealio retient les <b>vrais prix</b> de ton panier pour les semaines suivantes :</span>
        <button v-if="vue.possible.aside" class="btn petit" type="button" @click="enregistrerRecap(true)">Lire la réponse d'Aside</button>
        <textarea v-model="totalReel" rows="2" placeholder="…ou colle ici la réponse de l'agent (les lignes « MEALIO;… »)" />
        <button class="btn petit clair" type="button" :disabled="!totalReel" @click="enregistrerRecap(false)">Enregistrer</button>
      </div>
    </section>

    <template v-if="vue?.valide && vue?.achats.lignes.length">
      <button class="lien" @click="texteVisible = !texteVisible">{{ texteVisible ? 'Masquer le texte copié' : 'Voir le texte copié' }}</button>
      <textarea v-if="texteVisible" readonly :value="vue.export" />
    </template>
  </main>
</template>

<style scoped>
.etroit { max-width: 820px; }
.entete { display: flex; flex-direction: column; gap: 4px; margin-bottom: 16px; }
.entete .sous-titre { margin-bottom: 8px; }
.total { color: var(--orange); }
.faites { display: flex; justify-content: space-between; align-items: center; gap: 14px; padding: 12px 16px; margin-bottom: 14px; font-weight: 600; color: var(--vert-fonce); }
.stock { opacity: .85; }
.nom-stock { font-weight: 600; }
.fin { display: flex; align-items: center; gap: 14px; margin: 18px 0; flex-wrap: wrap; }
.fin .gris { max-width: 420px; }
.colruyt { padding: 14px 18px; margin: 14px 0; font-size: 14px; color: var(--texte-doux); }
.colruyt p { margin: 0 0 10px; }
.reel { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.reel input { width: 80px; padding: 6px 10px; border-radius: 8px; border: 1.5px solid var(--bord); font: inherit; }
.envois { display: flex; flex-wrap: wrap; gap: 8px; }
.message { background: var(--vert-clair); color: var(--vert-fonce); border-radius: 12px; padding: 10px 14px; font-weight: 600; margin: 0 0 12px; }
.message.erreur { background: var(--rouge-clair); color: var(--rouge); }
.rayon { padding: 14px 20px; margin-bottom: 14px; }
h2 { margin: 0 0 6px; font-size: 13px; text-transform: uppercase; letter-spacing: 1.2px; color: var(--texte-pale); }
.article { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 6px 12px; padding: 7px 0; border-bottom: 1px solid var(--bord); }
.article:last-child { border-bottom: 0; }
.case { display: flex; align-items: center; gap: 12px; cursor: pointer; }
.case input { width: 20px; height: 20px; accent-color: var(--vert); }
.texte { display: flex; flex-direction: column; }
.nom { font-weight: 600; font: inherit; font-weight: 600; border: 0; background: none; padding: 0; text-align: left; cursor: pointer; color: inherit; }
.nom:hover { color: var(--vert-fonce); text-decoration: underline; text-underline-offset: 3px; }
.a-verifier { color: var(--orange); margin-left: 5px; }
.choix { grid-column: 1 / 3; display: flex; flex-direction: column; gap: 10px; background: var(--vert-clair); border-radius: 12px; padding: 12px 14px; }
.propositions { display: flex; flex-wrap: wrap; gap: 8px; }
.produit { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; background: var(--carte); border: 1.5px solid transparent; border-radius: 12px; padding: 8px 12px; font: inherit; font-size: 14px; cursor: pointer; text-align: left; }
.produit:hover { border-color: var(--vert); }
.produit small { color: var(--texte-doux); font-size: 12px; }
.produit .prix { color: var(--orange); font-weight: 700; font-size: 13px; }
.remplace { color: var(--orange); font-weight: 700; }
.introuvable { display: flex; flex-direction: column; gap: 8px; padding: 12px 0; border-bottom: 1px solid var(--bord); }
.introuvable:last-child { border-bottom: 0; }
.introuvable .propositions { align-items: center; }
.introuvable .boutons { flex-wrap: wrap; gap: 14px; }
.prix-perso { display: inline-flex; align-items: center; gap: 6px; }
.prix-perso input { width: 64px; padding: 5px 8px; border-radius: 8px; border: 1.5px solid var(--bord); font: inherit; }
.discret { color: var(--texte-doux); font-weight: 600; }
.annuler { font-size: 13px; padding: 0 2px; }
.choix input { padding: 9px 14px; border-radius: 999px; border: 1.5px solid var(--bord); font: inherit; background: var(--carte); }
.choix input:focus { outline: none; border-color: var(--vert); }
.article.coche .texte { opacity: .4; text-decoration: line-through; }
.cout { border: 0; background: none; font: inherit; font-weight: 700; cursor: pointer; color: var(--texte); }
.cout:hover { color: var(--orange); }
.cout small { color: var(--orange); }
.correction { grid-column: 1 / 3; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; background: var(--vert-clair); border-radius: 12px; padding: 10px 14px; font-size: 14px; }
.correction input { width: 64px; padding: 4px 8px; border-radius: 8px; border: 1px solid var(--bord); font: inherit; }
.boutons { display: flex; align-items: center; gap: 10px; }
.btn.petit { padding: 7px 14px; font-size: 13.5px; }
.erreur { color: var(--rouge); }
.note { color: var(--texte-doux); font-size: 14px; margin: 6px 0; }
textarea { width: 100%; height: 280px; margin-top: 8px; border-radius: 12px; border: 1px solid var(--bord); padding: 12px; font: 12.5px/1.5 ui-monospace, Menlo, monospace; color: var(--texte-doux); background: var(--carte); }
.congeler { color: var(--bleu); font-weight: 700; }
.recap { flex-wrap: wrap; }
.recap textarea { flex: 1 1 100%; min-height: 54px; }
</style>
