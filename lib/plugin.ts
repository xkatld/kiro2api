import { KiroAuthPlugin } from "../vendor/kiro/index.mjs"
import type { Logger } from "./types.ts"
import type { Store } from "./store.ts"

export async function create_plugin({ store, log }: { store: Store; log: Logger }): Promise<any> {
  const client = {
    auth: {
      set: async ({ body }: { body: any }) => {
        store.save_auth(body)
      },
    },
    app: {
      log: async (entry: any) => {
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
