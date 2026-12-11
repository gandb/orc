export type HelpTopic = {
  name: string
  summary: string
  details: string[]
  examples: unknown[]
}

export function readHelpTopic(
  topics: readonly HelpTopic[],
  topic?: string
):
  | HelpTopic
  | { topics: Pick<HelpTopic, 'name' | 'summary'>[] }
  | { error: string; topics: string[] } {
  if (!topic?.trim()) {
    return { topics: topics.map(({ name, summary }) => ({ name, summary })) }
  }
  const name = topic
    .trim()
    .toLowerCase()
    .replace(/^todo[ .:/]+/, '')
    .replace(/[ _]+/g, '-')
  const found = topics.find((entry) => entry.name === name)
  return found ?? { error: `Unknown help topic: ${topic}`, topics: topics.map(({ name }) => name) }
}
