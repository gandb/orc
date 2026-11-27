const PREFIX = 'directory-conversation:'

export function directoryConversationId(directory: string): string {
  return PREFIX + encodeURIComponent(directory)
}

/** The host still has to validate and authorize the returned path. */
export function directoryFromConversationSelector(selector: string): string | null {
  const id = selector.startsWith('id:') ? selector.slice(3) : selector
  if (!id.startsWith(PREFIX) || id.length === PREFIX.length) {
    return null
  }
  try {
    const directory = decodeURIComponent(id.slice(PREFIX.length))
    return directoryConversationId(directory) === id ? directory : null
  } catch {
    return null
  }
}
