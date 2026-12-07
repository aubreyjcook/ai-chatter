export type ChatRole = 'system' | 'user' | 'assistant'

export type ChatMessage = {
  role: ChatRole
  content: string
}

function extractDelta(parsed: unknown): string {
  if (typeof parsed !== 'object' || parsed === null) {
    return ''
  }
  if (!('choices' in parsed)) {
    return ''
  }
  const { choices } = parsed as { choices: unknown }
  if (!Array.isArray(choices) || choices.length === 0) {
    return ''
  }
  const first = choices[0]
  if (typeof first !== 'object' || first === null || !('delta' in first)) {
    return ''
  }
  const { delta } = first as { delta: unknown }
  if (typeof delta !== 'object' || delta === null || !('content' in delta)) {
    return ''
  }
  const { content } = delta as { content: unknown }
  return typeof content === 'string' ? content : ''
}

async function readError(response: Response): Promise<string> {
  try {
    const data: unknown = await response.json()
    if (typeof data === 'object' && data !== null && 'error' in data) {
      const { error } = data as { error: unknown }
      if (typeof error === 'string' && error.length > 0) {
        return error
      }
    }
  } catch {
    // Fall through to status text.
  }
  return response.statusText || `Request failed (${String(response.status)})`
}

export async function streamChat(
  messages: readonly ChatMessage[],
  onDelta: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
    signal,
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  if (!response.body) {
    throw new Error('Empty response')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) {
        continue
      }
      const data = trimmed.slice('data:'.length).trim()
      if (data === '[DONE]') {
        return
      }
      let parsed: unknown
      try {
        parsed = JSON.parse(data) as unknown
      } catch {
        continue
      }
      const delta = extractDelta(parsed)
      if (delta) {
        onDelta(delta)
      }
    }
  }
}
