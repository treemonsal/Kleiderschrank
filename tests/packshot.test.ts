import { describe, expect, it } from 'vitest'
import { cutPackshot, packshotPixels } from '../src/packshot'

type Colour = [number, number, number]
const SIZE = 200

/** A square picture painted pixel by pixel. */
function picture(paint: (x: number, y: number) => Colour) {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      data.set([...paint(x, y), 255], (y * SIZE + x) * 4)
  return { data, width: SIZE, height: SIZE }
}
const inside = (x: number, y: number) =>
  x >= 60 && x < 140 && y >= 40 && y < 160
const WHITE: Colour = [255, 255, 255]

/** Colour and opacity of one pixel of the result. */
const at = (cut: ReturnType<typeof cutPackshot>, x: number, y: number) => [
  ...cut!.data.slice((y * SIZE + x) * 4, (y * SIZE + x) * 4 + 4),
]

describe('Produktfotos ohne KI freistellen', () => {
  it('nimmt den weissen Hintergrund weg und lässt das Stück stehen', () => {
    const cut = cutPackshot(
      picture((x, y) => (inside(x, y) ? [30, 40, 90] : WHITE)),
    )
    expect(at(cut, 5, 5)[3]).toBe(0)
    expect(at(cut, 100, 100)).toEqual([30, 40, 90, 255])
  })

  it('stellt ein weisses Stück auf hellem Grau frei', () => {
    const cut = cutPackshot(
      picture((x, y) => (inside(x, y) ? WHITE : [240, 240, 240])),
    )
    expect(at(cut, 5, 5)[3]).toBe(0)
    expect(at(cut, 100, 100)).toEqual([255, 255, 255, 255])
  })

  it('entfernt den weichen Schatten und hinterlässt keinen hellen Saum', () => {
    const cut = cutPackshot(
      picture((x, y) => {
        if (inside(x, y)) return [25, 25, 30]
        const gap = Math.max(60 - x, x - 139, 40 - y, y - 159)
        const grey = Math.min(255, 175 + gap * 9)
        return [grey, grey, grey]
      }),
    )
    for (let x = 0; x < SIZE; x++) {
      const [red, , , opacity] = at(cut, x, 100)
      expect((red * opacity) / 255, `Spalte ${x}`).toBeLessThan(60)
    }
    expect(at(cut, 100, 100)[3]).toBe(255)
  })

  it('frisst eine silberne Schnalle am Rand nicht an', () => {
    // Silver runs in soft steps from the background deep into the belt.
    const cut = cutPackshot(
      picture((x, y) => {
        if (!inside(x, y)) return [214, 214, 214]
        if (y >= 80 && y < 120 && x < 110) {
          const silver = 212 - (x - 60)
          return [silver, silver, silver]
        }
        return [28, 28, 30]
      }),
    )
    expect(at(cut, 80, 100)[3]).toBe(255)
  })

  it('frisst ein fast weisses Stück auf Weiss nicht an', () => {
    // A bright sleeve (5 from white) inside a clear outline, open at one side.
    const cut = cutPackshot(
      picture((x, y) => {
        if (!inside(x, y)) return WHITE
        if (x >= 70 && y >= 90 && y < 110) return [250, 250, 250]
        return [232, 232, 232]
      }),
    )
    expect(at(cut, 100, 100)[3]).toBe(255)
  })

  it('lässt ein überbelichtetes Stück lieber, wie es ist', () => {
    // From grey to pure white: half of the piece has no edge any more.
    expect(
      cutPackshot(
        picture((x, y) => {
          if (!inside(x, y)) return WHITE
          const white = Math.min(255, 235 + (x - 60) / 2)
          return [white, white, white]
        }),
      ),
    ).toBeUndefined()
  })

  it('entfernt Rauschen auch in einer tiefen Lücke eines dunklen Stücks', () => {
    // The gap between sleeve and body, a little darker than the background.
    const cut = cutPackshot(
      picture((x, y) => {
        if (!inside(x, y)) return WHITE
        return x >= 90 && x < 96 && y >= 60 ? [249, 249, 249] : [40, 60, 110]
      }),
    )
    expect(at(cut, 93, 80)[3]).toBe(0)
    expect(at(cut, 80, 80)[3]).toBe(255)
  })

  it('behält beide Schuhe eines Paars', () => {
    const cut = cutPackshot(
      picture((x, y) =>
        y > 80 && y < 130 && ((x > 20 && x < 90) || (x > 110 && x < 180))
          ? [90, 60, 40]
          : WHITE,
      ),
    )
    expect(at(cut, 50, 100)[3]).toBe(255)
    expect(at(cut, 150, 100)[3]).toBe(255)
    expect(at(cut, 100, 100)[3]).toBe(0)
  })

  it('lässt alles andere der KI: Zimmer, dunkler Grund, leeres Bild', () => {
    const room = picture((x, y) =>
      inside(x, y) ? [30, 40, 90] : [120 + (x % 90), 110 + (y % 70), 100],
    )
    const night = picture((x, y) =>
      inside(x, y) ? [200, 40, 40] : [12, 12, 12],
    )
    const wall = picture((x, y) =>
      inside(x, y) ? [30, 40, 90] : [250, 225, 205],
    )
    for (const photo of [room, night, wall, picture(() => WHITE)])
      expect(cutPackshot(photo)).toBeUndefined()
  })

  it('setzt das Stück mit etwas Luft in die Mitte eines Quadrats', () => {
    // 80 x 120 in the picture: 120 * 1.12, rounded up, is the side.
    const piece = packshotPixels(
      picture((x, y) => (inside(x, y) ? [30, 40, 90] : WHITE)),
    )!
    expect([piece.width, piece.height]).toEqual([135, 135])
    const opacity = (x: number, y: number) =>
      piece.data[(y * piece.width + x) * 4 + 3]
    expect([opacity(27, 67), opacity(28, 67)]).toEqual([0, 255])
    expect([opacity(107, 67), opacity(108, 67)]).toEqual([255, 0])
    expect([opacity(67, 7), opacity(67, 8)]).toEqual([0, 255])
    expect([opacity(67, 127), opacity(67, 128)]).toEqual([255, 0])
    expect(packshotPixels(picture(() => WHITE))).toBeUndefined()
  })
})
