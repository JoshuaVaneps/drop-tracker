import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { HomePage } from './HomePage.js'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('FE-02 the home page', () => {
  test('asks its own origin and shows the answer', async () => {
    const fetch = vi.fn(() => Promise.resolve(Response.json({ service: 'api', database: 'up' })))
    vi.stubGlobal('fetch', fetch)
    render(<HomePage />)
    expect(await screen.findByText('API: up. Database: up')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith('/api/v1/status', expect.anything())
  })

  test.each([
    ['cannot be reached', () => Promise.reject(new Error('offline'))],
    ['answers with something else', () => Promise.resolve(Response.json({ hello: 'world' }))],
  ])('says so when the API %s', async (_, answer) => {
    vi.stubGlobal('fetch', vi.fn(answer))
    render(<HomePage />)
    expect(await screen.findByText('API: unreachable')).toBeInTheDocument()
  })
})
