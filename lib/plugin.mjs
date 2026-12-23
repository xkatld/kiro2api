import { KiroAuthPlugin } from "../vendor/kiro/index.mjs"

export async function create_plugin({ store, log }) {
  const client = {
    auth: {
      set: async ({ body }) => {
        store.save_auth(body)
      },
    },
    app: {
      log: async (entry) => {
        const body = entry?.body ?? entry ?? {}
        if (body.message) log.error(body.message)
      },
    },
  }
  const magpie = {
    option: () => false,
  }
  return KiroAuthPlugin({ client, magpie })
}
