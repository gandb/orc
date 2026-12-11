import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { readHelpTopic, type HelpTopic } from '../../shared/help-plugin/help-topics'

export function createHelpPluginMcp(
  topics: readonly HelpTopic[],
  authorize: () => Promise<unknown>
) {
  const server = new McpServer({ name: 'orc-help', version: '1.0.0' })
  server.registerTool(
    'help',
    {
      title: 'Orc tool help',
      description:
        'Read tool documentation. Pass a topic, such as update-tree, or omit it to list topics.',
      inputSchema: { topic: z.string().optional() }
    },
    async ({ topic }) => {
      await authorize()
      const result = readHelpTopic(topics, topic)
      return {
        ...('error' in result ? { isError: true } : {}),
        content: [{ type: 'text' as const, text: JSON.stringify(result) }],
        structuredContent: result
      }
    }
  )
  return server
}
