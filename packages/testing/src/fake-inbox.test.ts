import { describe, expect, test } from 'vitest'
import { createFakeInbox } from './index.js'

const mail = { from: 'news@shop.example', subject: 'Hello', text: 'Hello' }

describe('S04 the fake inbox', () => {
  test('lists what arrived after a position, and opens nothing by itself', async () => {
    const inbox = createFakeInbox()
    inbox.add(mail)
    const first = await inbox.listSince()
    if (first.status !== 'ok') throw new Error('lost')
    inbox.add(mail)
    const second = await inbox.listSince(first.position)
    expect(first.mails.map(({ id }) => id)).toEqual(['mail-1'])
    expect(second.status === 'ok' && second.mails.map(({ id }) => id)).toEqual(['mail-2'])
    expect(inbox.opened).toEqual([])
  })

  test('can forget its history, and then lists everything when asked without a position', async () => {
    const inbox = createFakeInbox()
    inbox.add(mail)
    inbox.loseHistory()
    expect(await inbox.listSince('1')).toEqual({ status: 'position-lost' })
    expect((await inbox.listSince()).status).toBe('ok')
  })

  test('can refuse access', async () => {
    const inbox = createFakeInbox()
    const id = inbox.add(mail)
    inbox.refuseAccess(new Error('no access'))
    await expect(inbox.listSince()).rejects.toThrow('no access')
    await expect(inbox.open(id)).rejects.toThrow('no access')
  })
})
