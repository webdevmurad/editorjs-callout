import assert from 'node:assert/strict'
import test from 'node:test'
import { waitForNpm } from '../scripts/wait-for-npm.mjs'

const version = '1.0.1'
const name = 'editorjs-callout'
const integrity = 'expected-hash'
const published = hash => Response.json({ name, versions: { [version]: { version, dist: { integrity: hash } } } })
const available = () => published(integrity)
const previous = () => Response.json({ name, versions: { '1.0.0': { version: '1.0.0' } } })

function simulate(respond) {
    let time = 0
    const requests = []
    const logs = []
    const advance = ms => { time += ms }
    const run = () => waitForNpm(version, integrity, {
        now: () => time,
        delay: advance,
        log: line => logs.push(line),
        request(url, options) {
            assert.equal(url, 'https://registry.npmjs.org/editorjs-callout')
            assert.equal(options.cache, 'no-store')
            assert(options.signal instanceof AbortSignal)
            requests.push(time)
            return respond(time, advance)
        },
    })
    return { run, requests, logs, elapsed: () => time }
}

test('proceeds immediately when the exact npm version and integrity match', async () => {
    const clock = simulate(available)
    await clock.run()
    assert.deepEqual(clock.requests, [0])
    assert.equal(clock.elapsed(), 0)
    assert.match(clock.logs[0], /editorjs-callout@1\.0\.1.*attempt 1.*0\.0s.*available/)
})

test('waits for the exact version when npm takes over a minute to list it', async () => {
    const clock = simulate(time => time < 126_000 ? previous() : available())
    await clock.run()
    assert.equal(clock.elapsed(), 130_000)
    assert.equal(clock.requests.length, 27)
    assert.match(clock.logs.at(-1), /attempt 27.*130\.0s.*available/)
})

test('retries temporary registry and network failures before verification', async () => {
    const responses = [
        () => new Response(null, { status: 404 }),
        () => new Response(null, { status: 429 }),
        () => new Response(null, { status: 503 }),
        () => { throw new DOMException('Request timed out', 'TimeoutError') },
        () => { throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } }) },
        available,
    ]
    const clock = simulate(() => responses.shift()())
    await clock.run()
    assert.equal(clock.requests.length, 6)
    assert.equal(clock.elapsed(), 25_000)
})

test('counts request time and caps the final delay at five minutes', async () => {
    const clock = simulate((time, advance) => {
        advance(3000)
        return previous()
    })
    await assert.rejects(clock.run(), /editorjs-callout@1\.0\.1.*attempts.*300\.0s.*Re-run.*verify-npm/)
    assert.equal(clock.elapsed(), 300_000)
    assert(clock.requests.every(time => time < 300_000))
})

test('does not accept a response that arrives at the deadline', async () => {
    const clock = simulate((time, advance) => {
        if (time < 295_000) return previous()
        advance(5000)
        return available()
    })
    await assert.rejects(clock.run(), /Timed out/)
    assert.equal(clock.elapsed(), 300_000)
})

test('fails immediately on permanent errors or a different release archive', async () => {
    for (const [respond, reason] of [
        [() => new Response(null, { status: 403 }), /HTTP 403/],
        [() => new Response('invalid JSON'), SyntaxError],
        [() => published('wrong-hash'), /differs/],
    ]) {
        const clock = simulate(respond)
        await assert.rejects(clock.run(), reason)
        assert.deepEqual(clock.requests, [0])
        assert.equal(clock.elapsed(), 0)
    }
})
