import type { ReactNode } from 'react'
import { gearFor, type Gear } from './knopf'
import type { WeatherDay } from './weather'

/**
 * Knopf, a coat button on a thread of wool. He wears what the forecast asks
 * for. Drawn on a 96 grid, moved in knopf.css, still with reduced motion.
 */
export type KnopfMood = 'calm' | 'happy' | 'sleep' | 'sad' | 'work'

const DARK = '#1d0f0b'

function Eyes({ mood }: { mood: KnopfMood }) {
  if (mood === 'happy' || mood === 'sleep')
    return (
      <path
        className="kn-line"
        d={
          mood === 'happy'
            ? 'M36 59.5q4-5.5 8 0M52 59.5q4-5.5 8 0'
            : 'M36 58q4 3.5 8 0M52 58q4 3.5 8 0'
        }
      />
    )
  const y = mood === 'work' ? 60.5 : 58
  return (
    <g className="kn-eyes">
      {[40, 56].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx="4" ry="5.2" fill={DARK} />
          <circle cx={x + 1.2} cy={y - 2.2} r="1.4" fill="#fff" />
        </g>
      ))}
      {mood === 'sad' && (
        <path className="kn-line" d="M35 51.5l7-3.2M61 51.5l-7-3.2" />
      )}
    </g>
  )
}

const hand = (x: number, y: number, fill = '#c9583c') => (
  <ellipse cx={x} cy={y} rx="6" ry="5" fill={fill} />
)

export function Knopf({
  weather,
  gear = gearFor(weather),
  mood = 'calm',
  size = 72,
}: {
  weather?: WeatherDay
  gear?: Gear[]
  mood?: KnopfMood
  size?: number
}) {
  const has = (item: Gear) => gear.includes(item)
  const hat = has('Mütze') || has('Sonnenhut')
  const glove = has('Handschuhe')
  const palm = glove ? '#9fc4a3' : '#c9583c'
  const umbrella = has('Schirm')
  const mouth: Record<KnopfMood, ReactNode> = {
    calm: <path className="kn-line" d="M44.4 66.5q3.6 3.1 7.2 0" />,
    happy: <path d="M43.5 65.5h9q-.5 6.5-4.5 6.5t-4.5-6.5z" fill={DARK} />,
    sleep: <path className="kn-line" d="M46 67h4" />,
    sad: <path className="kn-line" d="M44 69.5q4-4 8 0" />,
    work: <path className="kn-line" d="M45 67.5q3 1.8 6 0" />,
  }
  return (
    <svg
      className={`knopf kn-${mood}`}
      viewBox="0 0 96 96"
      width={size}
      height={size}
      aria-hidden="true"
    >
      <g className="kn-body">
        <ellipse cx="37" cy="89" rx="7.5" ry="4.2" fill="#c9583c" />
        <ellipse cx="59" cy="89" rx="7.5" ry="4.2" fill="#c9583c" />
        {!hat && !umbrella && (
          <path
            className="kn-thread"
            d="M47 34C44 24 50 17 57 17C64 17 65 26 58 27C50 28 47 16 53 9C56 5.5 60 4.5 64 5"
          />
        )}
        <g className="kn-left">{hand(18.5, 65, palm)}</g>
        <circle cx="48" cy="60" r="29" fill="#f0805f" />
        <path
          d="M77 58A29 29 0 0 1 22 72.5C40 84 70 80 77 58Z"
          fill="#dd6a49"
        />
        <circle cx="48" cy="60" r="21.5" fill="#f79a7c" />
        <path
          d="M69.5 60A21.5 21.5 0 0 1 28.5 69C42 78 64 75 69.5 60Z"
          fill="#f0805f"
          opacity=".55"
        />
        {!hat && (
          <path
            d="M24.5 51C27.5 44 33 39 39.5 36.8"
            fill="none"
            stroke="#ffd0bf"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        )}
        <ellipse cx="33" cy="66.5" rx="3.8" ry="2.5" fill="#ffd0bf" />
        <ellipse cx="63" cy="66.5" rx="3.8" ry="2.5" fill="#ffd0bf" />
        {has('Sonnenbrille') ? (
          <g>
            <path
              d="M27.5 54.5h41"
              stroke="#17181b"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M31 54h14.5v4.5a7.25 7.25 0 0 1-14.5 0zM50.5 54H65v4.5a7.25 7.25 0 0 1-14.5 0z"
              fill="#17181b"
            />
            <path
              d="M34.5 57.5l3-2M54 57.5l3-2"
              stroke="#8a8f98"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </g>
        ) : (
          <Eyes mood={mood} />
        )}
        {mouth[mood]}
        {has('Schal') && (
          <g className="kn-scarf">
            <path
              className="kn-tail"
              d="M62 80l9.5-2.5 3.5 13.5-9 2.5z"
              fill="#7fa886"
            />
            <path
              d="M21.5 70.5C34 82 62 82 74.5 70.5L77 77.5C63 91 33 91 19 77.5Z"
              fill="#9fc4a3"
            />
            <path
              d="M31 78.5l-2.5 6M43.5 81l-1 6.5M56 80.5l1.5 6.5"
              stroke="#7fa886"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        )}
        {has('Mütze') && (
          <g>
            <circle cx="48" cy="17" r="6" fill="#e9efe9" />
            <path d="M24.5 44C24 14 72 14 71.5 44Z" fill="#9fc4a3" />
            <path
              d="M39 24.5l-2 13M48 22.5v15M57 24.5l2 13"
              stroke="#7fa886"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <rect
              x="21"
              y="38"
              width="54"
              height="10.5"
              rx="5.25"
              fill="#e9efe9"
            />
          </g>
        )}
        {has('Sonnenhut') && (
          <g>
            <path d="M31 42C31 22 65 22 65 42Z" fill="#ead9ac" />
            <path d="M31 36.5h34V42H31z" fill="#7fa886" />
            <ellipse cx="48" cy="43" rx="34" ry="5.8" fill="#ead9ac" />
          </g>
        )}
        {umbrella ? (
          <g className="kn-umbrella">
            <path
              d="M80 68V20"
              stroke="#e9efe9"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path
              d="M80 72q0 5.5-4.5 5.5"
              fill="none"
              stroke="#e9efe9"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path
              d="M34 28C38 2 86 -6 95 24Q88 19 80 23.5Q71 18.5 62.5 24.5Q54 20.5 47 26.5Q40 23.5 34 28Z"
              fill="#e9efe9"
            />
            <path
              d="M62.5 24.5Q61 12 70 5.5Q79 12 80 23.5Q71 18.5 62.5 24.5Z"
              fill="#9fc4a3"
            />
            {hand(80, 64, palm)}
          </g>
        ) : (
          <g className="kn-right">{hand(77.5, 65, palm)}</g>
        )}
      </g>
      {mood === 'sleep' && (
        <path className="kn-z" d="M82 30h6l-6 6h6M88 16h7l-7 7h7" />
      )}
      {mood === 'sad' && (
        <path
          d="M33 63.5c1.6 2.3 2.4 3.2 2.4 4.6a2.4 2.4 0 0 1-4.8 0c0-1.4.8-2.3 2.4-4.6z"
          fill="#a9d3ea"
        />
      )}
    </svg>
  )
}
