export const isPlainObject = (x: any) => {
    if (x === null || typeof x !== "object") return false
    const proto = Object.getPrototypeOf(x)
    return proto === Object.prototype || proto === null
}

export const coerce = (x: any, on?: boolean) => {
    if (!on || typeof x !== "string") return x
    const s = x.trim()
    if (s === "true") return true
    if (s === "false") return false
    if (s === "null") return null
    if (s === "undefined") return undefined
    if (isNumber(s)) {
        const n = Number(s)
        if (Number.isFinite(n)) return n
    }
    return x
}

const isNumber = (s: string) => /^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s)