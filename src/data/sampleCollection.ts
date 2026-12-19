import type { DatabaseSnapshot } from './useDatabaseSnapshot'
import type { Fragrance, SimilarityObservation, SourceCapture } from '../domain/types'

// Illustrative relationships only. The sample never enters the local database.
const bottles = [
  ['Diptyque', 'Philosykos'],
  ['D.S. & Durga', 'Debaser'],
  ['Byredo', 'Bal d’Afrique'],
  ['Le Labo', 'Thé Noir 29'],
  ['Maison Margiela', 'Jazz Club'],
  ['Tom Ford', 'Tobacco Vanille'],
  ['L’Artisan Parfumeur', 'Premier Figuier'],
  ['Hermès', 'Un Jardin en Méditerranée'],
  ['Acqua di Parma', 'Fico di Amalfi'],
  ['Chanel', 'Paris–Riviera'],
  ['Guerlain', 'Vetiver'],
  ['Diptyque', 'Tam Dao'],
  ['Maison Margiela', 'By the Fireplace'],
  ['Guerlain', 'Spiritueuse Double Vanille'],
  ['Dior', 'Tobacolor'],
]
const fragrances: Fragrance[] = bottles.map(([brand, name], index) => ({
  id: `sample-${index}`, brand, name, owned: index < 6, sourceUrls: {},
  normalizedBrand: brand.toLowerCase(), normalizedName: name.toLowerCase(), normalizedVariant: '',
  createdAt: '', updatedAt: '',
}))

const captures: SourceCapture[] = []
const observations: SimilarityObservation[] = []
const lists = [
  [[1, 6, 7], [6, 8]],
  [[0, 8], [3, 6]],
  [[9, 10], [7, 9, 11]],
  [[2, 10, 11], [4, 11]],
  [[5, 12, 14], [12]],
  [[4, 13, 14], [13]],
]

lists.forEach((sources, index) => {
  const fromFragranceId = fragrances[index].id
  sources.forEach((targets, sourceIndex) => {
    const source = sourceIndex ? 'parfumo' : 'fragrantica'
    const captureId = `${fromFragranceId}-${source}`
    captures.push({ id: captureId, rootFragranceId: fromFragranceId, source, capturedAt: '' })
    targets.forEach((target) => observations.push({
      id: `${captureId}-${target}`, captureId, fromFragranceId, toFragranceId: fragrances[target].id, source,
    }))
  })
})

export const sampleCollection: DatabaseSnapshot = { fragrances, captures, observations, loading: false }
