/**
 * Minimal server-side AppSync GraphQL helper.
 * NEVER import this in client components — the API key must stay server-side.
 */

interface GraphQLResponse<T> {
  data?: T
  errors?: Array<{ message: string }>
}

export async function gql<T = unknown>(
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const url = process.env.APPSYNC_URL
  const apiKey = process.env.APPSYNC_API_KEY

  if (!url || !apiKey) {
    throw new Error('AppSync env vars APPSYNC_URL / APPSYNC_API_KEY are not set')
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
    },
    body: JSON.stringify({ query, variables }),
    // No caching by default — callers set their own cache strategy
    cache: 'no-store',
  })

  if (!res.ok) {
    throw new Error(`AppSync HTTP error: ${res.status} ${res.statusText}`)
  }

  const json = (await res.json()) as GraphQLResponse<T>

  if (json.errors?.length) {
    throw new Error(
      `AppSync GraphQL errors: ${json.errors.map((e) => e.message).join('; ')}`
    )
  }

  if (json.data === undefined) {
    throw new Error('AppSync returned no data and no errors')
  }

  return json.data
}
