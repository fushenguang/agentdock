// The App discovery cards display the description from the published package index.
export const previewPrefix = '预览版 / Preview · '

export function releaseStage(version) {
  return String(version).startsWith('0.') ? 'preview' : 'stable'
}

export function publicDescription(version, description) {
  const text = description.startsWith(previewPrefix)
    ? description.slice(previewPrefix.length)
    : description
  return releaseStage(version) === 'preview' ? previewPrefix + text : text
}
