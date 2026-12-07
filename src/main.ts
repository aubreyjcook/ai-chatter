import { streamChat, type ChatMessage } from '@/chat'
import { el } from '@/el'
import './style.css'

const mount = document.querySelector<HTMLDivElement>('#app')
if (!mount) {
  throw new Error('Missing #app')
}
const app: HTMLDivElement = mount

type State = {
  messages: ChatMessage[]
  draft: string
  pending: boolean
  error: string | null
}

const state: State = {
  messages: [],
  draft: '',
  pending: false,
  error: null,
}

async function send(): Promise<void> {
  const text = state.draft.trim()
  if (!text || state.pending) {
    return
  }
  state.draft = ''
  state.error = null
  state.messages.push({ role: 'user', content: text })
  const assistant: ChatMessage = { role: 'assistant', content: '' }
  state.messages.push(assistant)
  state.pending = true
  render()

  try {
    const history = state.messages.slice(0, -1)
    await streamChat(history, (delta) => {
      assistant.content += delta
      render()
    })
  } catch (error) {
    state.error = error instanceof Error ? error.message : 'Request failed'
    if (assistant.content === '') {
      state.messages.pop()
    }
  } finally {
    state.pending = false
    render()
    const composer = app.querySelector<HTMLTextAreaElement>('#chat-draft')
    composer?.focus()
  }
}

function render(): void {
  const thread = el('div', { class: 'chat__thread' })
  if (state.messages.length === 0) {
    thread.append(
      el('p', {
        class: 'chat__empty',
        text: 'Send a message to start chatting.',
      }),
    )
  } else {
    for (const message of state.messages) {
      const pendingEmpty =
        state.pending && message.role === 'assistant' && message.content === ''
      thread.append(
        el('div', {
          class: `chat__msg chat__msg--${message.role}`,
          text: pendingEmpty ? '…' : message.content,
        }),
      )
    }
  }

  const error = state.error
    ? el('p', { class: 'chat__error', text: state.error })
    : undefined

  const draft = el('textarea', { class: 'chat__draft', id: 'chat-draft' })
  draft.name = 'draft'
  draft.rows = 2
  draft.placeholder = 'Message'
  draft.value = state.draft
  draft.disabled = state.pending
  draft.setAttribute('aria-label', 'Message')
  draft.addEventListener('input', () => {
    state.draft = draft.value
  })
  draft.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void send()
    }
  })

  const submit = el('button', { class: 'chat__send', text: 'Send' })
  submit.type = 'submit'
  submit.disabled = state.pending

  const form = el('form', { class: 'chat__composer' }, draft, submit)
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    void send()
  })

  const footerChildren: (Node | string)[] = []
  if (error) {
    footerChildren.push(error)
  }
  footerChildren.push(form)

  app.replaceChildren(
    el(
      'div',
      { class: 'chat' },
      el('header', { class: 'chat__header' }, el('h1', { text: import.meta.env.VITE_APP_TITLE })),
      thread,
      el('div', { class: 'chat__footer' }, ...footerChildren),
    ),
  )

  thread.scrollTop = thread.scrollHeight
}

render()
