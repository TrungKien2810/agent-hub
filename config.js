// Public values only. client_secret lives in the Cloudflare Worker, never here.
export const CONFIG = {
  clientId: 'Iv23livjxSjb3DKgOuU7', // GitHub App "Client ID" (Iv23...)
  workerUrl: 'https://agent-hub-auth.kientrung281005.workers.dev', // e.g. https://agent-hub-auth.<you>.workers.dev
  games: [
    // reviewBranch: the fixed branch every agent run is merged into (Sect-Master agent.yml); Review opens it.
    { repo: 'trungkien2810/Sect-Master', review: 'review.html', reviewBranch: 'agent-review' },
  ],
}
