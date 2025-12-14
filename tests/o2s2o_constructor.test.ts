import {describe, it, expect} from 'vitest'
import Serializer, {AutoHandler} from "../dist/esm/index"


class User {
    name: string
    loginHistory = new LoginHistory()

    constructor(name: string) {
        this.name = name
    }

    greet() {
        const lastLoggedIn = this.loginHistory.lastLogin
        const lastLoginInfo = lastLoggedIn ? `welcome back, your last login info: ${lastLoggedIn.showInfo}` : 'this is your first visit, hope you enjoy it.'
        return `Hello ${this.name}, ${lastLoginInfo}`
    }
    onLogin = (userAgent: string, ip: string) => this.loginHistory.setRecord(userAgent, ip)
}

class LoginHistory {
    login_records : MetaData[]

    constructor() {
        this.login_records = []
    }

    get recordCounts() {
        return this.login_records.length
    }

    get lastLogin() {
        return this.recordCounts > 0 ? this.login_records[this.recordCounts - 1] : null
    }

    setRecord = (userAgent: string, ip: string) => {
        this.login_records.push(new MetaData(userAgent, ip))
    }
}

class MetaData {
    userAgent: string
    ip: string
    time: Date

    constructor(userAgent: string, ip: string) {
        this.userAgent = userAgent
        this.ip = ip
        this.time = new Date()
    }

    get showInfo() {
        return `You last logged in at ${this.time} ip: ${this.ip} and device: ${this.userAgent}`
    }
}

describe('o2s2o', () => {
    const S = new Serializer([User, LoginHistory, MetaData])
    const user = new User('Alireza')
    let stringifiedUser = ''
    let hydratedUser: User

    it('recursive hydration and dehydration', () => {
        stringifiedUser = S.stringify(user)
        hydratedUser = S.parse(stringifiedUser)
        expect(hydratedUser instanceof User).toBe(true)
        expect(hydratedUser.greet()).toBe(`Hello Alireza, this is your first visit, hope you enjoy it.`)
        expect(hydratedUser.loginHistory.recordCounts).toBe(0)
    })

    it('add sub item', () => {
        const ip = '127.0.0.1'
        const agent = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'

        user.onLogin(agent, ip)
        stringifiedUser = S.stringify(user)
        hydratedUser = S.parse(stringifiedUser)
        expect(hydratedUser.loginHistory.recordCounts).toBe(1)
        expect(hydratedUser.loginHistory.lastLogin === null).toBe(false)
        expect(hydratedUser.loginHistory.lastLogin?.ip).toBe('127.0.0.1')
        expect(hydratedUser.greet().includes('ip'))
    })

    it('do not dehydrate or hydrate user login records', () => {
        const handler: AutoHandler<User> = {
            id: '@user',
            ctor: User,
            keys: (_: User) => ['name'],
            construct: (plain) => {return new User(plain.name)}
        }
        S.register(handler) // should override the first initiated handler
        stringifiedUser = S.stringify(user)
        expect(stringifiedUser.includes('ctorMap:User')).toBe(false) // handlerId should be `@user`
        expect(stringifiedUser.includes('loginHistory')).toBe(false) // loginHistory should not be listed anymore
        hydratedUser = S.parse(stringifiedUser)
        expect(hydratedUser.loginHistory.recordCounts).toBe(0)
    })
})
