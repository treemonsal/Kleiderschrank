/*
 * Cuts a shop photo out on the device, without AI: such photos show one piece
 * on a single plain light colour. That colour is flooded from the edges, soft
 * shadows go with it, and the rim is separated so that no light fringe stays
 * on black. Any other photo returns nothing and keeps its way through the AI.
 */
import type { PhotoPixels } from './photo-color'

/** Up to this distance a pixel is the plain background itself. */
const FLAT = 3
/** Compression makes the background uneven up to here, mostly at the piece. */
const UNEVEN = 8
/** Below this distance most of the piece is nearly as light as the background. */
const PALE = 60
/** A shadow gets darker by no more than this from pixel to pixel. */
const SOFT_STEP = 12
type Colour = readonly [number, number, number]

/** The one light, neutral colour around the picture, and how even it is. */
function plainBackground({
  data,
  width,
  height,
}: PhotoPixels): { plain: Colour; flat: number } | undefined {
  const channels: number[][] = [[], [], []]
  const read = (x: number, y: number) => {
    for (let c = 0; c < 3; c++) channels[c].push(data[(y * width + x) * 4 + c])
  }
  for (let x = 0; x < width; x++) {
    read(x, 0)
    read(x, height - 1)
  }
  for (let y = 0; y < height; y++) {
    read(0, y)
    read(width - 1, y)
  }
  const [r, g, b] = channels.map(
    (values) => [...values].sort((p, q) => p - q)[values.length >> 1],
  )
  if (Math.min(r, g, b) < 200 || Math.max(r, g, b) - Math.min(r, g, b) > 10)
    return undefined
  const off = channels[0]
    .map((value, i) =>
      Math.max(
        Math.abs(value - r),
        Math.abs(channels[1][i] - g),
        Math.abs(channels[2][i] - b),
      ),
    )
    .sort((p, q) => p - q)
  // The piece may touch the edge, but most of the edge must be plain.
  const noise = off[Math.floor(off.length * 0.75)]
  if (noise > 4) return undefined
  return {
    plain: [r, g, b],
    flat: Math.min(UNEVEN, Math.max(FLAT, noise * 3)),
  }
}

/** Marks everything within `limit` that is connected to a seed, and lists it. */
function flood(
  distance: Uint8Array,
  width: number,
  height: number,
  limit: number,
  seeds: Iterable<number>,
  mark: Uint8Array,
): number[] {
  const found: number[] = []
  const visit = (i: number) => {
    if (mark[i] || distance[i] > limit) return
    mark[i] = 1
    found.push(i)
  }
  for (const seed of seeds) visit(seed)
  // The list grows while it is walked through.
  for (const i of found) {
    const x = i % width
    if (x > 0) visit(i - 1)
    if (x < width - 1) visit(i + 1)
    if (i >= width) visit(i - width)
    if (i < width * (height - 1)) visit(i + width)
  }
  return found
}

/**
 * Grows the background into its soft surroundings: noise and the shadow around
 * the piece. Both are a narrow seam. If the search runs deeper than allowed it
 * follows a white sleeve, a silver buckle or a pale print, and nothing grows.
 */
function grow(
  background: Uint8Array,
  distance: Uint8Array,
  width: number,
  height: number,
  limit: number,
  deepest = Math.max(width, height) * 0.05,
): Uint8Array {
  const mark = background.slice()
  const perStep: number[] = []
  let front: number[] = []
  for (let i = 0; i < mark.length; i++) if (mark[i]) front.push(i)
  while (front.length) {
    const next: number[] = []
    for (const i of front) {
      const visit = (j: number) => {
        if (
          mark[j] ||
          distance[j] > limit ||
          distance[j] - distance[i] > SOFT_STEP
        )
          return
        mark[j] = 1
        next.push(j)
      }
      const x = i % width
      if (x > 0) visit(i - 1)
      if (x < width - 1) visit(i + 1)
      if (i >= width) visit(i - width)
      if (i < width * (height - 1)) visit(i + width)
    }
    if (next.length) perStep.push(next.length)
    front = next
  }
  const found = perStep.reduce((sum, count) => sum + count, 0)
  let depth = 0
  for (let seen = 0; seen < found * 0.95; depth++) seen += perStep[depth]
  return depth <= deepest ? mark : background
}

function* border(width: number, height: number) {
  for (let x = 0; x < width; x++) {
    yield x
    yield (height - 1) * width + x
  }
  for (let y = 0; y < height; y++) {
    yield y * width
    yield y * width + width - 1
  }
}

/** Keeps the piece (or a pair of shoes), drops specks. False when scattered. */
function keepLargeParts(
  background: Uint8Array,
  width: number,
  height: number,
): boolean {
  const inverse = background.map((value) => value * 255)
  const seen = new Uint8Array(background.length)
  const parts: number[][] = []
  for (let i = 0; i < background.length; i++) {
    if (background[i] || seen[i]) continue
    parts.push(flood(inverse, width, height, 0, [i], seen))
  }
  const largest = parts.reduce((most, part) => Math.max(most, part.length), 0)
  let kept = 0
  let dropped = 0
  for (const part of parts)
    if (part.length >= largest * 0.05) kept += part.length
    else {
      dropped += part.length
      for (const i of part) background[i] = 1
    }
  return kept > 0 && dropped < kept * 0.05
}

export function cutPackshot(
  photo: PhotoPixels,
): (PhotoPixels & { data: Uint8ClampedArray<ArrayBuffer> }) | undefined {
  const { data, width, height } = photo
  const ground = plainBackground(photo)
  if (!ground) return undefined
  const { plain, flat } = ground
  const total = width * height
  const distance = new Uint8Array(total)
  for (let i = 0; i < total; i++)
    distance[i] = Math.max(
      Math.abs(data[i * 4] - plain[0]),
      Math.abs(data[i * 4 + 1] - plain[1]),
      Math.abs(data[i * 4 + 2] - plain[2]),
    )
  const tight = new Uint8Array(total)
  flood(distance, width, height, flat, border(width, height), tight)
  const contrasts = Array.from(distance.filter((_, i) => !tight[i])).sort(
    (p, q) => p - q,
  )
  if (!contrasts.length) return undefined
  const contrast = contrasts[contrasts.length >> 1]
  const pale = contrast < PALE
  // A dark piece cannot be mistaken for noise, so gaps may be deep there.
  const even = grow(
    tight,
    distance,
    width,
    height,
    UNEVEN,
    pale ? undefined : Infinity,
  )
  // The stronger the piece stands out, the more shadow may go.
  const background = grow(
    even,
    distance,
    width,
    height,
    Math.min(90, contrast * 0.4),
  )
  if (!keepLargeParts(background, width, height)) return undefined
  const piece = total - background.reduce((sum, value) => sum + value, 0)
  if (piece < total * 0.04 || piece > total * 0.9) return undefined
  if (pale && !clearRim(background, distance, width, height)) return undefined
  return { width, height, data: softRim(photo, background, plain) }
}

/**
 * An overexposed white piece melts into the background, and the cut then runs
 * across it. There is no edge in the photo there, so the rim tells.
 */
function clearRim(
  background: Uint8Array,
  distance: Uint8Array,
  width: number,
  height: number,
): boolean {
  let rim = 0
  let vague = 0
  for (let y = 3; y < height - 3; y++)
    for (let x = 3; x < width - 3; x++) {
      const i = y * width + x
      if (
        background[i] ||
        !(
          background[i - 1] ||
          background[i + 1] ||
          background[i - width] ||
          background[i + width]
        )
      )
        continue
      rim++
      let strongest = 0
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++)
          strongest = Math.max(strongest, distance[i + dy * width + dx])
      if (strongest < 12) vague++
    }
  return vague < rim * 0.1
}

/**
 * The rim is a mix of piece and background. Its colour is taken from further
 * inside, its opacity from how much of the background is still in it.
 */
function softRim(
  { data, width, height }: PhotoPixels,
  background: Uint8Array,
  plain: Colour,
): Uint8ClampedArray<ArrayBuffer> {
  const total = width * height
  const out = new Uint8ClampedArray(data)
  const depth = Math.max(2, Math.round(Math.max(width, height) / 350))
  const near = (i: number, visit: (j: number) => void) => {
    const x = i % width
    for (let dy = -width; dy <= width; dy += width)
      for (let dx = -1; dx <= 1; dx++)
        if ((dx || dy) && x + dx >= 0 && x + dx < width) {
          const j = i + dy + dx
          if (j >= 0 && j < total) visit(j)
        }
  }
  // Rings of the piece, counted from the background inwards.
  const ring = new Uint8Array(total)
  let current: number[] = []
  for (let i = 0; i < total; i++) {
    if (background[i]) {
      out[i * 4 + 3] = 0
      continue
    }
    let touches = false
    near(i, (j) => (touches ||= !!background[j]))
    if (touches) {
      ring[i] = 1
      current.push(i)
    }
  }
  const rings = [current]
  for (let level = 2; level <= depth; level++) {
    const next: number[] = []
    for (const i of current)
      near(i, (j) => {
        if (background[j] || ring[j]) return
        ring[j] = level
        next.push(j)
      })
    rings.push(next)
    current = next
  }
  // From the innermost ring outwards every pixel gets the inner colour.
  for (const pixels of rings.reverse())
    for (const i of pixels) {
      const inner = [0, 0, 0]
      let count = 0
      near(i, (j) => {
        if (background[j] || (ring[j] && ring[j] <= ring[i])) return
        for (let c = 0; c < 3; c++) inner[c] += out[j * 4 + c]
        count++
      })
      if (!count) {
        // A thin strap stays, a leftover speck of background goes.
        const contrast = Math.max(
          ...plain.map((value, c) => Math.abs(data[i * 4 + c] - value)),
        )
        out[i * 4 + 3] = Math.min(255, contrast * 2)
        continue
      }
      let mixed = 0
      let full = 0
      for (let c = 0; c < 3; c++) {
        inner[c] /= count
        const span = inner[c] - plain[c]
        mixed += (data[i * 4 + c] - plain[c]) * span
        full += span * span
      }
      // Too close to the background to tell apart: a plain soft step.
      const opacity =
        full < 45 * 45
          ? ring[i] === 1
            ? 0.6
            : 1
          : Math.min(1, Math.max(0, mixed / full))
      if (opacity < 0.97) for (let c = 0; c < 3; c++) out[i * 4 + c] = inner[c]
      out[i * 4 + 3] = Math.round(opacity * 255)
    }
  return out
}

/** The piece alone, trimmed and centred, or nothing for any other photo. */
export async function packshotCutout(
  photo: Blob,
  max = 1024,
): Promise<Blob | undefined> {
  try {
    const image = await createImageBitmap(photo)
    const scale = Math.min(1, max / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return undefined
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    image.close()
    const cut = cutPackshot(
      context.getImageData(0, 0, canvas.width, canvas.height),
    )
    if (!cut) return undefined
    context.putImageData(new ImageData(cut.data, cut.width, cut.height), 0, 0)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    )
    const { tidyCutout } = await import('./tidy-cutout')
    return blob ? await tidyCutout(blob, { turn: false }) : undefined
  } catch {
    // An unreadable image simply keeps its photo.
    return undefined
  }
}
