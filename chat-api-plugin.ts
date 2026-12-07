import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect, Plugin } from 'vite'

export type ChatApiEnv = {
  apiKey: string
  baseUrl: string
  model: string
}

type ChatRole = 'system' | 'user' | 'assistant'

type ChatMessage = {
  role: ChatRole
  content: string
}

const BODY_LIMIT = 1_000_000

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(payload))
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > BODY_LIMIT) {
        reject(new Error('payload too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', reject)
  })
}

function parseMessages(body: unknown): ChatMessage[] | undefined {
  if (typeof body !== 'object' || body === null || !('messages' in body)) {
    return undefined
  }
  const { messages } = body as { messages: unknown }
  if (!Array.isArray(messages) || messages.length === 0) {
    return undefined
  }
  const parsed: ChatMessage[] = []
  for (const item of messages) {
    if (typeof item !== 'object' || item === null) {
      return undefined
    }
    const { role, content } = item as { role: unknown; content: unknown }
    if (role !== 'system' && role !== 'user' && role !== 'assistant') {
      return undefined
    }
    if (typeof content !== 'string') {
      return undefined
    }
    parsed.push({ role, content })
  }
  return parsed
}

async function handleChat(
  req: IncomingMessage,
  res: ServerResponse,
  next: Connect.NextFunction,
  env: ChatApiEnv,
): Promise<void> {
  const path = req.url?.split('?')[0]
  if (path !== '/api/chat') {
    next()
    return
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }
  if (!env.apiKey) {
    sendJson(res, 500, { error: 'OPENAI_API_KEY is not set' })
    return
  }

  let raw: string
  try {
    raw = await readBody(req)
  } catch {
    sendJson(res, 413, { error: 'Request body too large' })
    return
  }

  let json: unknown
  try {
    json = JSON.parse(raw) as unknown
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON' })
    return
  }

  const messages = parseMessages(json)
  if (!messages) {
    sendJson(res, 400, { error: 'Expected { messages: { role, content }[] }' })
    return
  }

  const baseUrl = env.baseUrl.replace(/\/$/, '')
  const abort = new AbortController()
  req.on('close', () => {
    abort.abort()
  })

  let upstream: Response
  try {
    upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: env.model,
        messages,
        stream: true,
      }),
      signal: abort.signal,
    })
  } catch (error) {
    if (abort.signal.aborted) {
      return
    }
    const message = error instanceof Error ? error.message : 'Upstream request failed'
    sendJson(res, 502, { error: message })
    return
  }

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text()
    sendJson(res, upstream.status, {
      error: detail || upstream.statusText || 'Upstream error',
    })
    return
  }

  res.statusCode = 200
  res.setHeader(
    'Content-Type',
    upstream.headers.get('content-type') ?? 'text/event-stream',
  )
  res.setHeader('Cache-Control', 'no-cache')

  const reader = upstream.body.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      res.write(value)
    }
    res.end()
  } catch {
    res.destroy()
  }
}

export function chatApiPlugin(env: ChatApiEnv): Plugin {
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    void handleChat(req, res, next, env)
  }
  return {
    name: 'chat-api',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}
