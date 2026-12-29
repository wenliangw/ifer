function dataValueOf(line: string): string | undefined {
  if (!line.startsWith('data:')) {
    return undefined
  }
  const value = line.slice(5)
  if (value.startsWith(' ')) {
    return value.slice(1)
  }
  return value
}

/**
 * Reads an SSE byte stream and yields the joined `data` payload of each event. Other SSE
 * fields and comment lines are ignored.
 */
export async function* readSse(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<string, void, void> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let dataLines: string[] = []
  try {
    while (true) {
      const read = await reader.read()
      if (read.done) {
        break
      }
      buffer += decoder.decode(read.value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const raw of lines) {
        const line = raw.replace(/\r$/, '')
        if (line === '') {
          if (dataLines.length > 0) {
            const data = dataLines.join('\n')
            dataLines = []
            yield data
          }
          continue
        }
        if (line.startsWith(':')) {
          continue
        }
        const value = dataValueOf(line)
        if (value !== undefined) {
          dataLines.push(value)
        }
      }
    }
    buffer += decoder.decode()
    if (buffer !== '') {
      const value = dataValueOf(buffer.replace(/\r$/, ''))
      if (value !== undefined) {
        dataLines.push(value)
      }
    }
    if (dataLines.length > 0) {
      yield dataLines.join('\n')
    }
  } finally {
    reader.releaseLock()
  }
}
