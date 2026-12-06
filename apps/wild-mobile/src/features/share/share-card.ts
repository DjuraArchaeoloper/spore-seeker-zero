import { ImageFormat, PaintStyle, Skia, type SkTypeface } from '@shopify/react-native-skia'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { Image } from 'react-native'
import { drawArt } from '@/features/creatures/creature-canvas'
import type { LoadedCreature } from '@/features/creatures/loader'
import type { HabitatId, Rarity } from '@/features/game/api'
import { look, symbolOf } from '@/features/look/tokens'

const FONTS = {
  display: require('../../../assets/fonts/Baloo2_800ExtraBold.ttf'),
  text: require('../../../assets/fonts/Nunito_800ExtraBold.ttf'),
}

const faces = new Map<string, Promise<SkTypeface | null>>()
function typeface(key: keyof typeof FONTS) {
  let task = faces.get(key)
  if (!task) {
    task = (async () => {
      const uri = Image.resolveAssetSource(FONTS[key])?.uri
      return uri ? Skia.Typeface.MakeFreeTypeFaceFromData(await Skia.Data.fromURI(uri)) : null
    })()
    faces.set(key, task)
  }
  return task
}

export type ShareCard = {
  creature: LoadedCreature; name: string; symbol: string; rarity: Rarity; habitat: HabitatId; worldFirst: boolean
}

const W = 1080
const H = 1350

/**
 * Draws the share card entirely in Skia (an offscreen raster surface: no view capture), saves the PNG to the app
 * cache and opens the Android share sheet. Shows identity and the album only: no prices or market numbers.
 */
export async function renderShareCard(card: ShareCard) {
  const [display, text] = await Promise.all([typeface('display'), typeface('text')])
  const surface = Skia.Surface.Make(W, H)
  if (!surface || !display || !text) throw new Error('Could not draw the card on this phone.')
  const canvas = surface.getCanvas()
  const paint = Skia.Paint()
  const color = (value: string) => { paint.setColor(Skia.Color(value)); return paint }
  const habitat = look.habitats[card.habitat]
  const rarity = look.rarity[card.rarity]

  canvas.drawColor(Skia.Color(look.paper))
  canvas.drawRect(Skia.XYWHRect(0, 0, W, 420), color(habitat.color))
  canvas.drawCircle(W * 0.84, 140, 110, color('#FFE45C'))
  // The card body: a white sticker sheet with an ink outline and hard shadow.
  const sheet = Skia.RRectXY(Skia.XYWHRect(70, 150, W - 140, H - 300), 56, 56)
  canvas.save()
  canvas.translate(0, 16)
  canvas.drawRRect(sheet, color(look.ink))
  canvas.restore()
  canvas.drawRRect(sheet, color('#FFFFFF'))
  const stroke = Skia.Paint()
  stroke.setStyle(PaintStyle.Stroke)
  stroke.setStrokeWidth(8)
  stroke.setColor(Skia.Color(look.ink))
  canvas.drawRRect(sheet, stroke)
  // The creature as a die-cut holo sticker on its habitat colour.
  const art = 620
  const square = Skia.RRectXY(Skia.XYWHRect((W - art) / 2, 210, art, art), 44, 44)
  canvas.drawRRect(square, color(habitat.color))
  canvas.save()
  canvas.translate((W - art * 1.1) / 2, 210 - art * 0.05)
  const sheen = rarity.sheen.length ? rarity.sheen : ['#FFFFFF', '#DDF4FF', '#FFE6F6', '#FFFFFF']
  drawArt(canvas, card.creature, art * 1.1, 0.6, 'sticker', sheen, look.ink, false, 1)
  canvas.restore()

  const center = (value: string, font: ReturnType<typeof Skia.Font>, y: number, ink: string) => {
    const width = font.measureText(value).width
    canvas.drawText(value, (W - width) / 2, y, color(ink), font)
  }
  const fit = (value: string, face: SkTypeface, size: number, max: number) => {
    let font = Skia.Font(face, size)
    while (font.measureText(value).width > max && size > 28) font = Skia.Font(face, (size -= 4))
    return font
  }
  const headline = card.worldFirst ? `World first: ${symbolOf(card.symbol)}!` : `I caught ${symbolOf(card.symbol)}!`
  center(headline, fit(headline, display, 92, W - 220), 960, look.ink)
  center(card.name, fit(card.name, text, 46, W - 240), 1030, look.muted)
  const chip = `${card.rarity.toUpperCase()}  ·  ${habitat.label.toUpperCase()}`
  const chipFont = Skia.Font(text, 34)
  const chipWidth = chipFont.measureText(chip).width + 64
  const chipRect = Skia.RRectXY(Skia.XYWHRect((W - chipWidth) / 2, 1068, chipWidth, 64), 32, 32)
  canvas.drawRRect(chipRect, color(rarity.fill))
  stroke.setStrokeWidth(5)
  canvas.drawRRect(chipRect, stroke)
  center(chip, chipFont, 1112, rarity.ink)

  center('SPØR WILD  ·  every token is a creature', Skia.Font(display, 42), H - 84, look.ink)
  const notice = "Collecting doesn't buy or own the token. Rarity: data provided by CoinGecko."
  center(notice, fit(notice, text, 24, W - 120), H - 40, look.muted)

  const bytes = surface.makeImageSnapshot().encodeToBytes(ImageFormat.PNG, 100)
  const file = new File(Paths.cache, `spor-wild-${card.creature.mint.slice(0, 8)}.png`)
  if (file.exists) file.delete()
  file.create()
  file.write(bytes)
  return file.uri
}

export async function shareCard(card: ShareCard) {
  const uri = await renderShareCard(card)
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this phone.')
  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `Share ${symbolOf(card.symbol)}` })
}
