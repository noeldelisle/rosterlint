/**
 * Contracts reserved for v0.2. Nothing calls `beforeDispatch` or `beforeOutput` yet; the types are
 * exported so harness authors can see where the runtime checks will attach.
 */
export interface DispatchContext {
  agentId: string;
  routineId?: string;
  task?: string;
}

export interface OutputContext {
  agentId: string;
  target: string;
}

export interface HookResult {
  allowed: boolean;
  reason?: string;
}

/** @experimental Not called in v0.1. */
export interface RuntimeHooks {
  beforeDispatch?(context: DispatchContext): HookResult | Promise<HookResult>;
  beforeOutput?(context: OutputContext): HookResult | Promise<HookResult>;
}
