/**
 * Reads an answer and never holds more than `maximum` bytes. Longer ones are
 * an error, or cut off when only their beginning matters.
 */
export async function readBody(
  response: Response,
  maximum: number,
  tooLong: 'reject' | 'cut' = 'reject',
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = response.body?.getReader()
  if (!reader) throw new Error('Der KI-Dienst hat keine Antwort gesendet.')
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (size <= maximum) {
      const part = await reader.read()
      if (part.done) break
      chunks.push(part.value)
      size += part.value.length
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  if (size > maximum && tooLong === 'reject')
    throw new Error('Die KI-Antwort ist zu gross.')
  const data = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    data.set(chunk, offset)
    offset += chunk.length
  }
  return data.subarray(0, maximum)
}

export const readText = async (...body: Parameters<typeof readBody>) =>
  new TextDecoder().decode(await readBody(...body))
