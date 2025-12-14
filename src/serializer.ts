import {AutoHandler, Constructor, DehydratedEnvelope, HydrationOptions} from './types'
import {coerce, isPlainObject} from "./tools"

export class Serializer {
    // map handlers by ids
    private byId = new Map<string, AutoHandler<any>>()
    // map handlers by constructors
    private byCtor = new WeakMap<Function, AutoHandler<any>>()

    private getByCtorName = (name: string) => {

        let handler: AutoHandler<any> | undefined

        const setHandler = (value: AutoHandler<any>) => {
            if(!handler) {
                if(value.ctor.name === name) handler = value
            }
        }

        this.byId.forEach(setHandler)

        return handler
    }

    constructor(constructors: Constructor[] = []) {
        for (const ctor of constructors) {
            const id = `ctorMap:${ctor.name}`
            const handler : AutoHandler<any> = {
                id,
                ctor
            }
            this.byId.set(id, handler)
            this.byCtor.set(ctor,handler)
        }
    }

    register<T>(handler: AutoHandler<T>) {
        this.byId.set(handler.id, handler)
        this.byCtor.set(handler.ctor, handler)
        return this
    }

    // built-ins (Date, URL, RegExp (with flags), Map, Set, Error, BigInt)
    // handled inline to avoid user footguns
    private dehydrateBuiltins(val: any): DehydratedEnvelope | undefined {
        if (val instanceof Date) {
            return { handlerId: "Date", data: val.toISOString() }
        }
        if (val instanceof URL) {
            return { handlerId: "URL", data: val.toString() }
        }
        if (val instanceof RegExp) {
            return { handlerId: "RegExp", data: { source: val.source, flags: val.flags } }
        }
        if (val instanceof Map) {
            const data = Array.from(val.entries()).map(([k, v]) => [this.dehydrateAny(k), this.dehydrateAny(v)])
            return { handlerId: "Map", data }
        }
        if (val instanceof Set) {
            const data = Array.from(val.values()).map(v => this.dehydrateAny(v))
            return { handlerId: "Set", data }
        }
        if (val instanceof Error) {
            return { handlerId: "Error", data: { name: val.name, message: val.message, stack: (val as any).stack } }
        }
        if (typeof val === "bigint") {
            return { handlerId: "BigInt", data: val.toString() }
        }
        return undefined
    }

    private hydrateBuiltins(env: DehydratedEnvelope): any | undefined {
        switch (env.handlerId) {
            case "Date":
                return new Date(env.data)
            case "URL":
                return new URL(env.data)
            case "RegExp":
                return new RegExp(env.data.source, env.data.flags)
            case "Map":
                return new Map(env.data.map(([k, v]: any[]) => [this.hydrateAny(k), this.hydrateAny(v)]))
            case "Set":
                return new Set(env.data.map((v: any) => this.hydrateAny(v)))
            case "Error":  {
                const e = new Error(env.data.message)
                e.name = env.data.name
                (e as any).stack = env.data.stack
                return e
            }
            case "BigInt":
                return BigInt(env.data)
            default:
                return undefined
        }
    }

    dehydrateAny = (val: any): any => {
        // primitives (except bigint which we special-case)
        if (val === null || typeof val !== "object") {
            if (typeof val === "bigint") return { handlerId: "BigInt", data: val.toString() } as DehydratedEnvelope
            return val
        }

        // built-ins
        const asBuiltin = this.dehydrateBuiltins(val)
        if (asBuiltin) return asBuiltin

        // registered class?
        const ctor = Object.getPrototypeOf(val)?.constructor
        const handler = ctor && this.byCtor.get(ctor)
        if (handler) {
            const keys = handler.keys ? handler.keys(val) : Object.keys(val)
            const data: Record<string, any> = {}
            for (const k of keys) data[k] = this.dehydrateAny(val[k])
            return { handlerId: handler.id, ctorName: handler.ctor.name, data } as DehydratedEnvelope
        }

        // arrays
        if (Array.isArray(val)) return val.map(this.dehydrateAny)

        // plain vs non-plain objects
        const dataObj: Record<string, any> = {}
        for (const k of Object.keys(val)) dataObj[k] = this.dehydrateAny(val[k])

        if (!isPlainObject(val) && ctor?.name) {
            return { ctorName: ctor.name, data: dataObj } as DehydratedEnvelope
        }
        return dataObj
    }

    hydrateAny = (val: any, opts: HydrationOptions = {}): any => {
        // primitives
        if (val === null || typeof val !== "object") return coerce(val, opts.coerceScalars)

        // arrays
        if (Array.isArray(val)) return val.map(v => this.hydrateAny(v, opts))

        // tagged envelope?
        const maybeEnv = val as Partial<DehydratedEnvelope>
        const isEnvelope = "data" in maybeEnv && ("handlerId" in maybeEnv || "ctorName" in maybeEnv)
        if (isEnvelope) {
            const env = val as DehydratedEnvelope

            // built-ins first
            if (env.handlerId) {
                const built = this.hydrateBuiltins(env)
                if (built !== undefined) return built
            }

            // hydrate payload first
            const payload = this.hydrateAny(env.data, opts)

            // known handler id?
            let chosen: AutoHandler<any> | undefined = env.handlerId ? this.byId.get(env.handlerId) : env.ctorName ? this.getByCtorName(env.ctorName) : undefined


            // ctorName path
            if (!chosen && env.ctorName && opts.ctorMap?.[env.ctorName]) {
                const ctor = opts.ctorMap[env.ctorName]
                chosen = this.byCtor.get(ctor) ?? { id: `ctorMap:${env.ctorName}`, ctor }
            }

            if (!chosen && env.ctorName && opts.allowGlobalLookup) {
                const ctor = (globalThis as any)[env.ctorName]
                if (typeof ctor === "function") chosen = { id: `global:${env.ctorName}`, ctor }
            }
            if (chosen) {
                return chosen.construct ? chosen.construct(payload)
                    : Object.assign(Object.create(chosen.ctor.prototype), payload)
            }
            return payload
        }

        // plain object: recurse
        const out: Record<string, any> = {}
        for (const k of Object.keys(val)) out[k] = this.hydrateAny(val[k], opts)
        return out
    }

    stringify(obj: any) {
        return JSON.stringify(this.dehydrateAny(obj))
    }
    parse<T = any>(text: string, opts?: HydrationOptions): T {
        return this.hydrateAny(JSON.parse(text), opts)
    }
}