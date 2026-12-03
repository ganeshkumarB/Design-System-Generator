/**
 * Read-only access to PUBLIC GitHub repositories, straight from the browser:
 * two calls to GitHub's REST API (repository, file tree) and then the raw file
 * contents. No token is ever requested, stored or sent, which is also why
 * private repositories are out of reach here; those go through the local
 * scanner, which runs on the user's machine with their own checkout.
 */

export interface GithubRef { owner: string; name: string; ref?: string }

const SLUG = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/

/** Accepts `owner/repo`, `owner/repo#branch` and github.com URLs (optionally `/tree/<branch>`) */
export function parseGithubInput(input: string): GithubRef | null {
  let text = input.trim()
  if (!text) return null
  let ref: string | undefined
  const url = text.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+)(?:\/tree\/([^\s#?]+))?\/?(?:[#?].*)?$/i)
  if (url) {
    text = `${url[1]}/${url[2].replace(/\.git$/i, '')}`
    ref = url[3] ? decodeURIComponent(url[3]) : undefined
  } else {
    const hash = text.indexOf('#')
    if (hash >= 0) { ref = text.slice(hash + 1).trim() || undefined; text = text.slice(0, hash).trim() }
    text = text.replace(/\.git$/i, '')
  }
  if (!SLUG.test(text)) return null
  if (ref !== undefined && (!/^[\w./-]{1,200}$/.test(ref) || ref.includes('..'))) return null
  const [owner, name] = text.split('/')
  return { owner, name, ref }
}

export class GithubError extends Error {}

async function api<T>(path: string, signal?: AbortSignal): Promise<T> {
  let res: Response
  try {
    res = await fetch(`https://api.github.com${path}`, { headers: { Accept: 'application/vnd.github+json' }, signal })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new GithubError('GitHub could not be reached. Check the connection and try again.')
  }
  if (res.status === 404) throw new GithubError('Repository or branch not found. If the repository is private, use the local scanner: this app never asks for GitHub credentials.')
  if (res.status === 403 || res.status === 429) {
    const reset = Number(res.headers.get('x-ratelimit-reset'))
    const when = reset ? ` Try again after ${new Date(reset * 1000).toLocaleTimeString()}.` : ''
    throw new GithubError(`GitHub's limit for anonymous requests was reached.${when} A ZIP upload or the local scanner is not affected.`)
  }
  if (!res.ok) throw new GithubError(`GitHub answered with an error (${res.status}).`)
  return res.json() as Promise<T>
}

export interface GithubTree { sha: string; ref: string; files: Array<{ path: string; size: number }>; truncated: boolean }

export async function fetchTree(repo: GithubRef, signal?: AbortSignal): Promise<GithubTree> {
  const slug = `${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`
  const ref = repo.ref ?? (await api<{ default_branch: string }>(`/repos/${slug}`, signal)).default_branch
  const commit = await api<{ sha: string }>(`/repos/${slug}/commits/${encodeURIComponent(ref)}`, signal)
  const tree = await api<{ tree: Array<{ path: string; type: string; size?: number }>; truncated: boolean }>(`/repos/${slug}/git/trees/${commit.sha}?recursive=1`, signal)
  return { sha: commit.sha, ref, truncated: tree.truncated, files: tree.tree.filter((t) => t.type === 'blob').map((t) => ({ path: t.path, size: t.size ?? 0 })) }
}

export async function fetchRaw(repo: GithubRef, sha: string, path: string, signal?: AbortSignal): Promise<string> {
  const url = `https://raw.githubusercontent.com/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/${sha}/${path.split('/').map(encodeURIComponent).join('/')}`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new GithubError(`Could not download ${path} (${res.status}).`)
  return res.text()
}

export const githubBlobUrl = (repo: { owner: string; name: string; ref: string; sha?: string }, file: string, line?: number) =>
  `https://github.com/${repo.owner}/${repo.name}/blob/${repo.sha ?? repo.ref}/${file.split('/').map(encodeURIComponent).join('/')}${line ? `#L${line}` : ''}`
