import { Skia, type SkImage } from '@shopify/react-native-skia'
import { Image } from 'react-native'
import { anatomy } from '@spore/shared/wild/anatomy'
import { assembly, type Assembly } from '@spore/shared/wild/plan'
import { requiredCutouts, type CutoutSizes } from '@spore/shared/wild/rig'
import { fieldCutouts } from './cutouts'

/**
 * Loads the bundled compact cutouts as Skia images, once each, shared by every creature on screen.
 * The species identity comes only from the mint, through the shared core.
 */
const images = new Map<string, Promise<SkImage>>()

function loadCutout(key: string): Promise<SkImage> {
  let task = images.get(key)
  if (!task) {
    const asset = fieldCutouts[key]
    if (asset === undefined) return Promise.reject(new Error(`Unknown cutout ${key}`))
    task = (async () => {
      const uri = Image.resolveAssetSource(asset)?.uri
      if (!uri) throw new Error(`Missing cutout asset ${key}`)
      const image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri))
      if (!image) throw new Error(`Could not decode cutout ${key}`)
      return image
    })()
    task.catch(() => images.delete(key))
    images.set(key, task)
  }
  return task
}

export type LoadedCreature = {
  mint: string
  rig: Assembly
  images: Record<string, SkImage>
  sizes: CutoutSizes
}

const creatures = new Map<string, Promise<LoadedCreature>>()

export function loadCreature(mint: string): Promise<LoadedCreature> {
  let task = creatures.get(mint)
  if (!task) {
    task = (async () => {
      const rig = assembly(anatomy(mint))
      const keys = requiredCutouts(rig)
      const loaded = await Promise.all(keys.map(async (key) => [key, await loadCutout(key)] as const))
      return {
        mint,
        rig,
        images: Object.fromEntries(loaded),
        sizes: Object.fromEntries(loaded.map(([key, image]) => [key, [image.width(), image.height()] as const])),
      }
    })()
    task.catch(() => creatures.delete(mint))
    creatures.set(mint, task)
  }
  return task
}
