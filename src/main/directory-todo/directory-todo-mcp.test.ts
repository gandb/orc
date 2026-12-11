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
  const helpClient = new Client({ name: 'help-test', version: '1.0.0' })
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL(await server.urlForDirectory(directory)))
    )
    const tools = await client.listTools()
    expect(tools.tools.map((tool) => tool.name).sort()).toEqual(['list', 'mutate'])
    await helpClient.connect(
      new StreamableHTTPClientTransport(new URL(`${await server.urlForDirectory(directory)}/help`))
    )
    expect((await helpClient.listTools()).tools.map((tool) => tool.name)).toEqual(['help'])
    const catalog = await helpClient.callTool({ name: 'help', arguments: {} })
    expect(catalog.structuredContent).toMatchObject({
      topics: expect.arrayContaining([
        { name: 'update-tree', summary: 'Replace the whole Todo tree atomically.' }
      ])
    })
    const documentation = await helpClient.callTool({
      name: 'help',
      arguments: { topic: 'Update Tree' }
    })
    expect(documentation.isError).toBeUndefined()
    expect(documentation.structuredContent).toMatchObject({
      name: 'update-tree',
      examples: expect.any(Array)
    })
    expect(JSON.stringify(documentation.content)).toContain('expectedTasks')
    const unknown = await helpClient.callTool({
      name: 'help',
      arguments: { topic: 'missing-tool' }
    })
    expect(unknown.isError).toBe(true)
    expect(JSON.stringify(unknown.content)).toContain('Unknown help topic')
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
    const snapshot = todo.list(directory)
    const replacement = {
      action: 'update-tree',
      expectedTasks: snapshot,
      tasks: [
        { id: second.id, content: 'Reordered', status: 'completed', depth: 0 },
        { content: 'New child', status: 'completed', depth: 1 }
      ]
    }
    const replaced = await client.callTool({
      name: 'mutate',
      arguments: { operation: replacement }
    })
    expect(replaced.isError).toBeUndefined()
    expect(todo.list(directory)).toMatchObject([
      { id: second.id, number: '1', content: 'Reordered', status: 'completed' },
      { number: '1.1', content: 'New child', status: 'completed' }
    ])
    const stale = await client.callTool({ name: 'mutate', arguments: { operation: replacement } })
    expect(stale.isError).toBe(true)
    expect(JSON.stringify(stale.content)).toContain('Todo changed')
    await expect(server.urlForDirectory(otherDirectory)).rejects.toThrow('Untrusted folder')
    trusted = false
    expect((await client.callTool({ name: 'list' })).isError).toBe(true)
    expect((await helpClient.callTool({ name: 'help', arguments: {} })).isError).toBe(true)
  } finally {
    await helpClient.close()
    await client.close()
    server.close()
    await rm(profile, { recursive: true, force: true })
  }
})
