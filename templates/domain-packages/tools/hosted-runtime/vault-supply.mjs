/** Standalone previews only accept values explicitly supplied by the caller. */
export function createVaultSupply({ resolveValue } = {}) {
  return {
    async requireEnvValue(name) {
      const value = await resolveValue?.(name)
      if (typeof value !== 'string' || !value.trim()) throw Error('Missing supplied configuration')
      return value
    },
  }
}
