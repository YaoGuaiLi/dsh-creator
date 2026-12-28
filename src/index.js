import { CreatorService } from './service.js'
import { registerTools } from './tools.js'
import { mountRoutes } from './routes.js'

export const name = 'dsh-creator'

/**
 * DeepSeek Harness native Host entry for Creator.
 * All application operations live on CreatorService and are shared by:
 *   - DSH agent tools (ctx.tools)
 *   - the native React workbench (via authenticated /dsh-creator HTTP routes)
 */
export function apply(ctx, config = {}) {
  const service = new CreatorService(ctx, config || {})

  ctx.effect?.(() => () => service.close())

  if (typeof ctx.inject === 'function') {
    ctx.inject(['tools'], (scope) => registerTools(scope, service))
    ctx.inject(['webServer'], (scope) => mountRoutes(scope, service))
  } else {
    registerTools(ctx, service)
    mountRoutes(ctx, service)
  }

  ctx.provide?.('creatorService', service)
}
