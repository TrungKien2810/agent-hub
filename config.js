// Public values only. client_secret lives in the Cloudflare Worker, never here.
export const CONFIG = {
  clientId: '',   // GitHub App "Client ID" (Iv23...)
  workerUrl: '',  // e.g. https://agent-hub-auth.<you>.workers.dev
  games: [
    { repo: 'trungkien2810/Sect-Master', review: 'review.html' },
  ],
}
