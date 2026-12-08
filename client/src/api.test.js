import { describe, it, expect, vi, beforeEach } from 'vitest'
import axios from 'axios'
import { api } from './api'

vi.mock('axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
    patch: vi.fn()
  }
}))

const BASE = 'http://localhost:8001/api'

beforeEach(() => {
  vi.resetAllMocks()
  for (const method of ['get', 'post', 'delete', 'patch']) {
    axios[method].mockResolvedValue({ data: { ok: method } })
  }
})

describe('filtered GET endpoints', () => {
  describe('getInventory (warehouse, category)', () => {
    it('calls the endpoint with an empty query when no filters are given', async () => {
      await api.getInventory()
      expect(axios.get).toHaveBeenCalledWith(`${BASE}/inventory?`)
    })

    it('omits filters set to "all"', async () => {
      await api.getInventory({ warehouse: 'all', category: 'all' })
      expect(axios.get).toHaveBeenCalledWith(`${BASE}/inventory?`)
    })

    it('sends warehouse and category when set', async () => {
      await api.getInventory({ warehouse: 'Tokyo', category: 'Power Supplies' })
      expect(axios.get).toHaveBeenCalledWith(`${BASE}/inventory?warehouse=Tokyo&category=Power+Supplies`)
    })

    it('ignores filters the endpoint does not support', async () => {
      // Inventory has no time dimension, so month/status must not leak into the query
      await api.getInventory({ month: '2025-01', status: 'Pending' })
      expect(axios.get).toHaveBeenCalledWith(`${BASE}/inventory?`)
    })
  })

  describe.each([
    ['getOrders', '/orders'],
    ['getDashboardSummary', '/dashboard/summary']
  ])('%s (all four filters)', (method, path) => {
    it('sends every active filter', async () => {
      await api[method]({ warehouse: 'London', category: 'Sensors', status: 'Pending', month: '2025-03' })
      expect(axios.get).toHaveBeenCalledWith(
        `${BASE}${path}?warehouse=London&category=Sensors&status=Pending&month=2025-03`
      )
    })

    it('omits "all" and empty filters', async () => {
      await api[method]({ warehouse: 'all', category: '', status: undefined, month: 'all' })
      expect(axios.get).toHaveBeenCalledWith(`${BASE}${path}?`)
    })

    it('defaults to no filters', async () => {
      await api[method]()
      expect(axios.get).toHaveBeenCalledWith(`${BASE}${path}?`)
    })

    it('URL-encodes values', async () => {
      await api[method]({ category: 'Nuts & Bolts' })
      expect(axios.get).toHaveBeenCalledWith(`${BASE}${path}?category=Nuts+%26+Bolts`)
    })
  })
})

describe('simple GET endpoints', () => {
  it.each([
    ['getInventoryItem', ['SKU-1'], '/inventory/SKU-1'],
    ['getOrder', ['ORD-9'], '/orders/ORD-9'],
    ['getDemandForecasts', [], '/demand'],
    ['getBacklog', [], '/backlog'],
    ['getSpendingSummary', [], '/spending/summary'],
    ['getMonthlySpending', [], '/spending/monthly'],
    ['getCategorySpending', [], '/spending/categories'],
    ['getTransactions', [], '/spending/transactions'],
    ['getTasks', [], '/tasks'],
    ['getPurchaseOrderByBacklogItem', ['BL-3'], '/purchase-orders/BL-3']
  ])('%s requests %s', async (method, args, path) => {
    const result = await api[method](...args)
    expect(axios.get).toHaveBeenCalledTimes(1)
    expect(axios.get).toHaveBeenCalledWith(`${BASE}${path}`)
    expect(result).toEqual({ ok: 'get' })
  })
})

describe('mutating endpoints', () => {
  it('createTask POSTs the task data', async () => {
    const task = { title: 'Reorder', done: false }
    const result = await api.createTask(task)
    expect(axios.post).toHaveBeenCalledWith(`${BASE}/tasks`, task)
    expect(result).toEqual({ ok: 'post' })
  })

  it('deleteTask DELETEs by id', async () => {
    const result = await api.deleteTask(7)
    expect(axios.delete).toHaveBeenCalledWith(`${BASE}/tasks/7`)
    expect(result).toEqual({ ok: 'delete' })
  })

  it('toggleTask PATCHes by id without a body', async () => {
    const result = await api.toggleTask(7)
    expect(axios.patch).toHaveBeenCalledWith(`${BASE}/tasks/7`)
    expect(result).toEqual({ ok: 'patch' })
  })

  it('createPurchaseOrder POSTs the purchase order data', async () => {
    const po = { backlog_item_id: 'BL-3', quantity: 10 }
    const result = await api.createPurchaseOrder(po)
    expect(axios.post).toHaveBeenCalledWith(`${BASE}/purchase-orders`, po)
    expect(result).toEqual({ ok: 'post' })
  })
})

describe('error handling', () => {
  it('propagates request failures to the caller', async () => {
    axios.get.mockRejectedValue(new Error('Network Error'))
    await expect(api.getInventory()).rejects.toThrow('Network Error')
  })

  it('propagates failures from mutating requests', async () => {
    axios.post.mockRejectedValue(new Error('400'))
    await expect(api.createTask({})).rejects.toThrow('400')
  })
})
