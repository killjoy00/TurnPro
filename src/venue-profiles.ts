import type { Sport, Team } from './league.ts'

interface VenueProfile {
  names: Record<Sport, string>
  shell: string
  terrace: string
  rail: string
  light: string
  crowd: readonly string[]
  paint: readonly [string, string]
  canopy: 'lightbox' | 'truss' | 'glass' | 'timber'
}

export const VENUES = {
  Comets: {
    names: { basketball: 'Comets Fieldhouse', soccer: 'Comets Park', hockey: 'Comets Ice Arena', football: 'Comets Stadium' },
    shell: '#14263c', terrace: '#273f58', rail: '#396d81', light: '#9cdfe1',
    crowd: ['#6e91a6', '#3d6b83', '#a19593', '#55778d', '#4d8290'],
    paint: ['#234650', '#3c737e'], canopy: 'lightbox',
  },
  Forge: {
    names: { basketball: 'Ironworks Court', soccer: 'Furnace Ground', hockey: 'Foundry Rink', football: 'Ironworks Stadium' },
    shell: '#2a1c28', terrace: '#4c333c', rail: '#955a46', light: '#ffc68d',
    crowd: ['#b87968', '#715a59', '#a66561', '#845349', '#c18b69'],
    paint: ['#572d43', '#8d4e54'], canopy: 'truss',
  },
  Breakers: {
    names: { basketball: 'Tide Hall', soccer: 'Breakwater Park', hockey: 'Harbor Ice', football: 'Pier Stadium' },
    shell: '#13293d', terrace: '#274c65', rail: '#3d8196', light: '#a8edf0',
    crowd: ['#77a5bd', '#456d9b', '#6690a3', '#a0b1b8', '#549699'],
    paint: ['#25416a', '#3c7099'], canopy: 'glass',
  },
  Rovers: {
    names: { basketball: 'Trailhead Court', soccer: 'Timberline Park', hockey: 'Pine Rink', football: 'Ridge Stadium' },
    shell: '#242d25', terrace: '#404b3e', rail: '#7a7950', light: '#f3dca6',
    crowd: ['#9b9a65', '#a68d6e', '#63826b', '#7e8758', '#b4a17b'],
    paint: ['#39472e', '#657451'], canopy: 'timber',
  },
} as const satisfies Record<Team, VenueProfile>

export function isVenueHost(value: string): value is Team {
  return Object.hasOwn(VENUES, value)
}


// Shared by the cached venue illustration and its live spectator overlay.
export const VENUE_STANDS: Record<Sport,{sides:number;ends:number;setback:number}> = {
  basketball:{sides:13,ends:13,setback:4.2},
  soccer:{sides:14,ends:14,setback:4},
  hockey:{sides:13,ends:15,setback:5.5},
  football:{sides:15,ends:16,setback:5},
}
