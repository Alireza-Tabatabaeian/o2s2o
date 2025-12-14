import {describe, it, expect, beforeAll} from 'vitest'

const isPrebuild = process.env.VITEST_ENV_PREBUILD !== undefined


import Serializer from "../src"


class Point {
    constructor(public x: number, public y: number) {
    }

    len() {
        return Math.hypot(this.x, this.y)
    }
}

class Student {
    name: string
    scores: number[] = []
    constructor(name: string,scores: number[]) {
        this.name = name
        this.scores = scores
    }

    avg() {
        return this.scores.reduce((a, b) => a + b, 0) / this.scores.length
    }
}

describe('o2s2o', () => {
    console.log(Serializer)
    const S = new (Serializer as any)()
    S.register({id: 'Point@1', ctor: Point})
    S.register({
        id: 'Student@1',
        ctor: Student,
        keys: (s: Student) => ['name', 'scores'],
        construct: (p: any) => new Student(p.name, p.scores)
    })

    it('round-trips custom classes', () => {
        const state = {p: new Point(3, 4), s: new Student('Ali', [18, 19, 20])}
        const json = S.stringify(state)
        const back = S.parse(json, {ctorMap: {Point, Student}})
        expect(back.p).toBeInstanceOf(Point)
        expect(back.p.len()).toBe(5)
        expect(back.s).toBeInstanceOf(Student)
        expect(Math.round(back.s.avg() * 100) / 100).toBe(19)
    })

    it('handles built-ins', () => {
        const rx = /foo\d+/gi
        const when = new Date('2024-01-02T03:04:05Z')
        const bag = new Map<any, any>([[new Point(1, 2), new Set([1, 2, 3])]])
        const obj = {rx, when, bag}
        const json = S.stringify(obj)
        const back = S.parse(json, {ctorMap: {Point}})
        expect(back.rx).toBeInstanceOf(RegExp)
        expect(back.rx.flags.includes('g')).toBe(true)
        expect(back.rx.test('foo7')).toBe(true)
        expect(back.when).toBeInstanceOf(Date)
        expect(back.bag).toBeInstanceOf(Map)
        let k: any, v: any
        [[k, v]] = Array.from(back.bag.entries())
        expect(k).toBeInstanceOf(Point)
        expect(v).toBeInstanceOf(Set)
    })

    it('hydrates unknown classes using ctorMap', () => {
        // dehydrate without registering Student (simulate older payload)
        const S2 = new (Serializer as any)()
        const payload = S2.stringify({s: new Student('A', [10])})
        const back = S2.parse(payload, {ctorMap: {Student}})
        expect(back.s).toBeInstanceOf(Student)
    })

    it('coerces scalars when asked', () => {
        // simulate non-JSON sources (strings)
        const S3 = new (Serializer as any)()
        const obj = {a: 'true', b: '42', c: 'null', d: '1e3', e: 'nope'}
        const json = JSON.stringify(obj)
        console.log(json)
        const back = S3.parse(json, {coerceScalars: true})
        expect(back.a).toBe(true)
        expect(back.b).toBe(42)
        expect(back.c).toBe(null)
        expect(back.d).toBe(1000)
        expect(back.e).toBe('nope')
    })
})
