import { randomUUID } from 'node:crypto'
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { SESSION_CODE } from '../../constants/index.ts'
import type {
  Session,
  SessionEvent,
  SessionEventInput,
  SessionResult,
  SessionStore,
  SessionStoreOptions,
} from '../../types/index.ts'
import {
  buildSessionFailureResult,
  buildSessionSuccessResult,
  messageOf,
} from '../../utils/index.ts'
import { messagesFromEvents, stepsFromEvents } from './project.ts'
import { isSessionId, parseSessionEventLine } from './validate.ts'

function makeEvent(sessionId: string, seq: number, input: SessionEventInput): SessionEvent {
  return {
    sessionId,
    eventId: `evt_${sessionId}_${seq}`,
    seq,
    timestamp: new Date().toISOString(),
    type: input.type,
    data: input.data,
  } as SessionEvent
}

function makeSession(id: string, file: string, events: SessionEvent[]): Session {
  const list = [...events]
  let tail: Promise<void> = Promise.resolve()

  const appendEvent = async (
    input: SessionEventInput,
  ): Promise<SessionResult<SessionEvent>> => {
    const seq = list.length + 1
    let line: string
    try {
      line = JSON.stringify(makeEvent(id, seq, input))
    } catch (error) {
      return buildSessionFailureResult(SESSION_CODE.WRITE_FAILED, messageOf(error))
    }
    try {
      await appendFile(file, `${line}\n`, { encoding: 'utf8', mode: 0o600 })
    } catch (error) {
      return buildSessionFailureResult(SESSION_CODE.WRITE_FAILED, messageOf(error))
    }
    const stored = JSON.parse(line) as SessionEvent
    list.push(stored)
    return buildSessionSuccessResult(stored)
  }

  return {
    id,
    events: () => list.slice(),
    messages: () => messagesFromEvents(list),
    steps: () => stepsFromEvents(list),
    append: (input) => {
      const next = tail.then(() => appendEvent(input))
      tail = next.then(
        () => undefined,
        () => undefined,
      )
      return next
    },
  }
}

/** Creates a file-backed session store. */
export function createFileSessionStore(options: SessionStoreOptions): SessionStore {
  if (!isAbsolute(options.root)) {
    throw new TypeError('session store root must be an absolute path')
  }
  const root = options.root
  const fileOf = (id: string): string => join(root, `${id}.jsonl`)

  return {
    create: async () => {
      const id = `session-${randomUUID()}`
      const file = fileOf(id)
      const event = makeEvent(id, 1, { type: 'session/started', data: { version: 1 } })
      try {
        await mkdir(root, { recursive: true, mode: 0o700 })
        await writeFile(file, `${JSON.stringify(event)}\n`, {
          encoding: 'utf8',
          flag: 'wx',
          mode: 0o600,
        })
      } catch (error) {
        return buildSessionFailureResult(SESSION_CODE.WRITE_FAILED, messageOf(error))
      }
      return buildSessionSuccessResult(makeSession(id, file, [event]))
    },

    open: async (id) => {
      if (!isSessionId(id)) {
        return buildSessionFailureResult(SESSION_CODE.INVALID_ID, `invalid session id: ${id}`)
      }
      let text: string
      try {
        text = await readFile(fileOf(id), 'utf8')
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          return buildSessionFailureResult(SESSION_CODE.NOT_FOUND, `session ${id} was not found`)
        }
        return buildSessionFailureResult(SESSION_CODE.READ_FAILED, messageOf(error))
      }
      const lines = text.endsWith('\n') ? text.slice(0, -1).split('\n') : text.split('\n')
      if (text.length === 0 || lines.length === 0 || lines[0] === '') {
        return buildSessionFailureResult(SESSION_CODE.CORRUPT, 'session file is empty')
      }
      const events: SessionEvent[] = []
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index]
        if (line === undefined) {
          return buildSessionFailureResult(SESSION_CODE.CORRUPT, 'session file is malformed')
        }
        const event = parseSessionEventLine(line, id, index + 1)
        if (event === undefined) {
          return buildSessionFailureResult(
            SESSION_CODE.CORRUPT,
            `invalid session event at line ${index + 1}`,
          )
        }
        events.push(event)
      }
      if (events[0]?.type !== 'session/started') {
        return buildSessionFailureResult(SESSION_CODE.CORRUPT, 'session file has no start event')
      }
      return buildSessionSuccessResult(makeSession(id, fileOf(id), events))
    },
  }
}
