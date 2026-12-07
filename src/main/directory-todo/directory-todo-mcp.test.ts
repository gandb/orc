import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { expect, it } from 'vitest'
import { createDirectoryTodoMcp } from './directory-todo-mcp'
import { createDirectoryTodoStore } from './directory-todo-store'

it('lets a Codex MCP client update the app Todo for its folder and reports blockers', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'orc-todo-mcp-'))
  const directory = join(profile, 'project')
  const otherDirectory = join(profile, 'other')
  const todo = createDirectoryTodoStore(profile)
  let trusted = true
  const server = createDirectoryTodoMcp(todo, async (path) => {
    if (!trusted || path !== directory) {
      throw new Error('Untrusted folder')
    }
    return path
  })
  const client = new Client({ name: 'codex-test', version: '1.0.0' })
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL(await server.urlForDirectory(directory)))
    )
    const tools = await client.listTools()
    expect(tools.tools.map((tool) => tool.name).sort()).toEqual(['list', 'mutate'])
    const [first, second] = await todo
      .mutate(directory, { action: 'add', content: 'First task' })
      .then(() => todo.mutate(directory, { action: 'add', content: 'Explorer' }))
    await todo.mutate(otherDirectory, { action: 'add', content: 'Other directory' })
    const status = (id: number) =>
      client.callTool({
        name: 'mutate',
        arguments: { operation: { action: 'status', id, status: 'completed' } }
      })
    const blocked = await status(second.id)
    expect(blocked.isError).toBe(true)
    expect(JSON.stringify(blocked.content)).toContain('still pending')
    expect((await status(first.id)).isError).toBeUndefined()
    expect((await status(second.id)).isError).toBeUndefined()
    const result = await client.callTool({ name: 'list' })
    expect(result.structuredContent).toEqual({
      tasks: [
        { id: first.id, number: '1', content: 'First task', status: 'completed' },
        { id: second.id, number: '2', content: 'Explorer', status: 'completed' }
      ]
    })
    expect(todo.list(directory)[1].status).toBe('completed')
    expect(todo.list(otherDirectory)[0].status).toBe('pending')
    await expect(server.urlForDirectory(otherDirectory)).rejects.toThrow('Untrusted folder')
    trusted = false
    expect((await client.callTool({ name: 'list' })).isError).toBe(true)
  } finally {
    await client.close()
    server.close()
    await rm(profile, { recursive: true, force: true })
  }
})
