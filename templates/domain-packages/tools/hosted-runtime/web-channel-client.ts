/** Route lifecycle independent of any specific transport or credential scheme. */
export interface WebChannelActionSurface {
  readonly routeId: string
  describe(): readonly unknown[]
  state(): Record<string, unknown>
  invoke(actionId: string, input?: unknown): Promise<unknown>
}

export interface WebChannelClient {
  readonly connected: boolean
  dispose(): void
  publishState(state: Record<string, unknown>): boolean
}

export interface ChannelAdapter {
  connect(surface: WebChannelActionSurface): WebChannelClient
}

export function connectWebChannel(surface: WebChannelActionSurface, adapter: ChannelAdapter): WebChannelClient {
  if (!surface.routeId || !adapter?.connect) throw Error('A route and platform transport are required')
  return adapter.connect(surface)
}
