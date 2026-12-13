// Public values only. client_secret lives in the Cloudflare Worker, never here.
export const CONFIG = {
  clientId: 'Iv23livjxSjb3DKgOuU7', // GitHub App "Client ID" (Iv23...)
  workerUrl: 'https://agent-hub-auth.kientrung281005.workers.dev', // e.g. https://agent-hub-auth.<you>.workers.dev
  games: [
    // reviewBranch: the fixed branch every agent run is merged into (Sect-Master agent.yml); Review opens it.
    { repo: 'trungkien2810/Sect-Master', review: 'review.html', reviewBranch: 'agent-review' },
  ],
  // Model pickers read <game repo>/.agent/models.json (the same file the runner's model-pick reads), so
  // adding a model is one line in the game repo. This fallback is only for when that file cannot be
  // fetched (old repo, offline) - DSH/Codex keep working with their known defaults.
  modelsFallback: {
    dsh: {
      default: 'deepseek-v4.1-flash',
      models: [
        { id: 'deepseek-v4.1-flash', label: 'V4.1 Flash', note: 'Nhanh, rẻ · mặc định', vision: true },
        { id: 'deepseek-v4-pro', label: 'V4 Pro', note: 'Suy nghĩ sâu hơn, chậm hơn · không đọc ảnh', vision: false },
      ],
    },
    codex: {
      default: 'gpt-6.3-astra',
      models: [
        { id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra', note: 'Mạnh nhất · mặc định', vision: true },
        { id: 'gpt-6-luna', label: 'GPT-6 Luna', note: 'Nhẹ hơn, việc ngắn', vision: true },
      ],
    },
  },
}
