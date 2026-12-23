import { useEffect, useState, type ReactNode } from 'react'
import type { Garment } from './model'
import type { PhotoState } from './photo-plan'
import { useViewState } from './view-memory'
import { Wardrobe } from './Wardrobe'
import type { WearStats } from './wear-stats'

/** The profile: who, how much, and every piece; like Fits, our own data. */
export function Profile({
  items,
  photos,
  wear,
  name,
  picture,
  looks,
  wornDays,
  onOpen,
  onAdd,
  onEditName,
  onStyle,
  saved,
}: {
  items: Garment[]
  photos: Map<string, PhotoState>
  wear: Map<string, WearStats>
  name: string
  /** Own picture or the Google one; initials without. */
  picture?: string
  looks: number
  wornDays: number
  onOpen: (id: string) => void
  onAdd: () => void
  onEditName: () => void
  onStyle: () => void
  saved: ReactNode
}) {
  const [tab, setTab] = useViewState<'clothes' | 'looks'>(
    'profile.tab',
    'clothes',
  )
  const pieces = items.filter((item) => !item.archivedAt).length
  const [brokenPicture, setBrokenPicture] = useState(false)
  useEffect(() => setBrokenPicture(false), [picture])
  const initials =
    name
      .split(/\s+|\./)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'M'
  return (
    <div className="view profile-view">
      <section className="profile-head" aria-label="Profil">
        <span className="profile-avatar" aria-hidden="true">
          {picture && !brokenPicture ? (
            <img
              src={picture}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setBrokenPicture(true)}
            />
          ) : (
            initials
          )}
        </span>
        {/* Numbers only once they say something: no row of zeros. */}
        {pieces + looks + wornDays > 0 && (
          <dl className="profile-stats">
            {(
              [
                ['Stücke', pieces],
                ['Outfits', looks],
                ['Getragen', wornDays],
              ] as const
            )
              .filter(([, value]) => value > 0)
              .map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
          </dl>
        )}
      </section>
      <div className="profile-actions">
        <button className="button secondary" onClick={onEditName}>
          Profil bearbeiten
        </button>
        <button className="button secondary" onClick={onStyle}>
          Stilprofil
        </button>
      </div>
      <div
        className="profile-tabs outfit-tabs"
        role="group"
        aria-label="Profilbereich"
      >
        <button
          className={tab === 'clothes' ? 'active' : ''}
          aria-pressed={tab === 'clothes'}
          onClick={() => setTab('clothes')}
        >
          Kleidung
        </button>
        <button
          className={tab === 'looks' ? 'active' : ''}
          aria-pressed={tab === 'looks'}
          onClick={() => setTab('looks')}
        >
          Outfits
        </button>
      </div>
      {tab === 'clothes' ? (
        <Wardrobe
          items={items}
          photos={photos}
          wear={wear}
          onAdd={onAdd}
          onOpen={onOpen}
        />
      ) : (
        saved
      )}
    </div>
  )
}
