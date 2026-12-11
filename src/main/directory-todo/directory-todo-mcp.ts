import { randomBytes } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import {
  directoryTodoMutation,
  type SavedDirectoryTodoTask
} from '../../shared/workspace/directory-todo'
import { DirectoryTodoBlockedError } from './directory-todo-order'
import type { createDirectoryTodoStore } from './directory-todo-store'
import { createHelpPluginMcp } from '../help-plugin/help-plugin-mcp'
import { directoryTodoHelpTopics } from '../../shared/workspace/directory-todo-help'

function todoResult(tasks: SavedDirectoryTodoTask[]) {
  const result = { tasks }
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(result) }],
    structuredContent: result
  }
}

export function createDirectoryTodoMcp(
  todo: ReturnType<typeof createDirectoryTodoStore>,
  authorize: (directory: string) => Promise<string>
) {
  const directories = new Map<string, string>()
  const routes = new Map<string, string>()
  let starting: Promise<string> | undefined

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const address = listener.address()
    const helpRequest = request.url?.endsWith('/help') === true
    const directory = directories.get(helpRequest ? request.url!.slice(0, -5) : (request.url ?? ''))
    if (
      typeof address !== 'object' ||
      !address ||
      request.headers.host !== `127.0.0.1:${address.port}` ||
      request.headers.origin !== undefined ||
      !directory
    ) {
      response.writeHead(404).end()
      return
    }

    const server = helpRequest
      ? createHelpPluginMcp(directoryTodoHelpTopics, () => authorize(directory))
      : new McpServer(
          { name: 'orc-todo', version: '1.0.0' },
          {
            instructions:
              'Manage this folder Todo. List first and use stable IDs. Consult orc_help.help for documentation.'
          }
        )
    if (!helpRequest) {
      server.registerTool(
        'list',
        {
          title: 'List Orc Todo tasks',
          description: 'List the tasks in this Orc conversation folder.'
        },
        async () => todoResult(todo.list(await authorize(directory)))
      )
      server.registerTool(
        'mutate',
        {
          title: 'Update Orc Todo tasks',
          description:
            'Add, rename, remove, import, change status, or replace this folder Todo tree. Consult orc_help.help for details.',
          inputSchema: { operation: directoryTodoMutation }
        },
        async ({ operation }) => {
          try {
            return todoResult(await todo.mutate(await authorize(directory), operation))
          } catch (error) {
            const message =
              error instanceof DirectoryTodoBlockedError
                ? error.message
                : 'Unable to update the Todo for this folder.'
            return { isError: true, content: [{ type: 'text', text: message }] }
          }
        }
      )
    }

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    })
    response.once('close', () => void server.close())
    await server.connect(transport)
    await transport.handleRequest(request, response)
  }

  const listener = createServer((request, response) => {
    void handle(request, response).catch(() => {
      if (!response.headersSent) {
        response.writeHead(500)
      }
      response.end()
    })
  })

  function start(): Promise<string> {
    return new Promise((resolve, reject) => {
      listener.once('error', reject)
      listener.listen(0, '127.0.0.1', () => {
        listener.removeListener('error', reject)
        listener.unref()
        const address = listener.address()
        if (typeof address !== 'object' || !address) {
          reject(new Error('Could not start the Orc Todo server'))
          return
        }
        resolve(`http://127.0.0.1:${address.port}`)
      })
    })
  }

  return {
    async urlForDirectory(directory: string): Promise<string> {
      const root = await authorize(directory)
      const origin = await (starting ??= start().catch((error: unknown) => {
        starting = undefined
        throw error
      }))
      let route = routes.get(root)
      if (!route) {
        route = `/todo/${randomBytes(32).toString('hex')}`
        routes.set(root, route)
        directories.set(route, root)
      }
      return origin + route
    },
    close(): void {
      listener.close()
      listener.closeAllConnections()
    }
  }
}
