// The template ships a public snapshot so that new projects can be created offline.
export const defaultProfile = '2.0'
export const candidateProfile = '3.0'
export const candidateVersion = '3.0.0-rc.2'
export const productionRange = '>=2.0.0 <3.0.0'
export const candidateRange = `>=${candidateVersion} <4.0.0`
const releases = [
  {
    version: '2.0.0',
    current: true,
    digest: 'sha256:6c4136b7982c71b2aceb00abe0b9f949c8da59ae07a88d3b50b9a71f4a11019a',
  },
]
const candidate = {
  version: candidateVersion,
  digest: 'sha256:8f131b832388fe511e820b64e41b182da79ad2bf1c7421ed8ec52ccc727951b8',
}

export function contractProfile(profile = defaultProfile, hasWeb = true) {
  if (profile === defaultProfile) return { profile, range: productionRange }
  if (profile !== candidateProfile) throw new Error('--profile must be 2.0 or 3.0')
  if (!hasWeb) throw new Error('Profile 3.0 requires a Web workspace')
  return { profile, range: candidateRange }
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
  if (range !== productionRange && range !== candidateRange)
    throw new Error('Unsupported contract range')
  const major = range === productionRange ? 2 : 3
  const matches = records
    .filter((entry) => entry.current && stableVersion(entry.version)[0] === major)
    .sort((left, right) => compare(right.version, left.version))
  const selected = matches[0] ?? (range === candidateRange ? candidate : undefined)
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
