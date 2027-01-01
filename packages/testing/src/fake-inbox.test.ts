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
    const again = await inbox.listSince()
    if (again.status !== 'ok') throw new Error('lost')
    expect(again.mails).toHaveLength(1)
    // The new position works, and gives only what came after it.
    expect(await inbox.listSince(again.position)).toMatchObject({ status: 'ok', mails: [] })
    inbox.add(mail)
    expect(await inbox.listSince(again.position)).toMatchObject({ mails: [{ id: 'mail-2' }] })
  })

  test('can refuse access', async () => {
    const inbox = createFakeInbox()
    const id = inbox.add(mail)
    inbox.refuseAccess(new Error('no access'))
    await expect(inbox.listSince()).rejects.toThrow('no access')
    await expect(inbox.open(id)).rejects.toThrow('no access')
  })
})
