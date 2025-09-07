export type Constructor<T = any> = new (...args: any[]) => T

export type AutoHandler<T> = {
    /** stable id, versioned like "Student@1" */
    id: string
    /** the class constructor */
    ctor: Constructor<T>
    /** which own keys to persist (default: Object.keys(instance)) */
    keys?: (instance: T) => string[]
    /** custom builder (default: blank instance + Object.assign) */
    construct?: (plain: Record<string, any>) => T
}

export type DehydratedEnvelope = {
    /** when we know the handler */
    handlerId?: string
    /** when we don't, keep the constructor's name as a hint */
    ctorName?: string
    /** recursively dehydrated payload */
    data: any
}

export type HydrationOptions = {
    /** deterministic mapping: ctor name -> ctor */
    ctorMap?: Record<string, Constructor>
    /** turn "true","42" etc. back into booleans/numbers/null; default false */
    coerceScalars?: boolean
    /** last-ditch global lookup; default false */
    allowGlobalLookup?: boolean
}