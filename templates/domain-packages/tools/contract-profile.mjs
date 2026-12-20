// The template ships a public snapshot so that new projects can be created offline.
export const defaultProfile = '2.0'
export const v3Profile = '3.0'
export const productionRange = '>=2.0.0 <3.0.0'
export const v3Range = '>=3.0.0 <4.0.0'
const releases = [
  {
    version: '2.0.0',
    current: true,
    digest: 'sha256:6c4136b7982c71b2aceb00abe0b9f949c8da59ae07a88d3b50b9a71f4a11019a',
  },
  {
    version: '3.0.0',
    current: true,
    digest: 'sha256:e72bc88576ed0409160c689877bf060950ae6a9a4b0ae08c9cadd7208d3e3e0e',
  },
]

export function contractProfile(profile = defaultProfile, hasWeb = true) {
  if (profile === defaultProfile) return { profile, range: productionRange }
  if (profile !== v3Profile) throw new Error('--profile must be 2.0 or 3.0')
  if (!hasWeb) throw new Error('Profile 3.0 requires a Web workspace')
  return { profile, range: v3Range }
}

function stableVersion(version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Expected a stable release version')
  return version.split('.').map(Number)
}

function compare(left, right) {
  const a = stableVersion(left)
  const b = stableVersion(right)
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
}

// All generated ranges start at the first version of a single major.
export function specLock(range, records = releases) {
  if (range !== productionRange && range !== v3Range) throw new Error('Unsupported contract range')
  const major = range === productionRange ? 2 : 3
  const matches = records
    .filter((entry) => entry.current && stableVersion(entry.version)[0] === major)
    .sort((left, right) => compare(right.version, left.version))
  const selected = matches[0]
  if (
    !selected ||
    matches[1]?.version === selected.version ||
    !/^sha256:[a-f0-9]{64}$/.test(selected.digest)
  )
    throw new Error('Missing or ambiguous package spec release')
  return {
    id: 'domain-package-spec',
    version: selected.version,
    commit: null,
    digest: selected.digest,
  }
}
