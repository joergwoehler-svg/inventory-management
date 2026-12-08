import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'
import Reports from './Reports.vue'
import { api } from '../api'
import { useFilters } from '../composables/useFilters'
import { useI18n } from '../composables/useI18n'

vi.mock('../api', () => ({ api: { getQuarterlyReports: vi.fn(), getMonthlyTrends: vi.fn() } }))

const quarterly = [
  { quarter: 'Q1 2025', total_orders: 40, total_revenue: 100000, avg_order_value: 2500, fulfillment_rate: 95 },
  { quarter: 'Q2 2025', total_orders: 50, total_revenue: 250000.5, avg_order_value: 5000.01, fulfillment_rate: 80 },
  { quarter: 'Q3 2025', total_orders: 30, total_revenue: 90000, avg_order_value: 3000, fulfillment_rate: 60 }
]

const monthly = [
  { month: '2025-01', revenue: 1000, order_count: 10 },
  { month: '2025-02', revenue: 1500, order_count: 12 },
  { month: '2025-03', revenue: 1200, order_count: 8 }
]

function respondWith({ q = quarterly, m = monthly } = {}) {
  api.getQuarterlyReports.mockResolvedValue(q)
  api.getMonthlyTrends.mockResolvedValue(m)
}

async function mountView() {
  const wrapper = mount(Reports)
  await flushPromises()
  return wrapper
}

const statValue = (wrapper, label) =>
  wrapper.findAll('.stat-card').find(c => c.find('.stat-label').text() === label).find('.stat-value').text()

const tables = (wrapper) => wrapper.findAll('.reports-table')

// Views watch a module-level filter singleton; unmount so old instances don't react to later tests
enableAutoUnmount(afterEach)

let logSpy
beforeEach(() => {
  vi.resetAllMocks()
  useFilters().resetFilters()
  useI18n().setLocale('en')
  logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
  respondWith()
})

describe('Reports view', () => {
  it('shows loading, then content', async () => {
    const wrapper = mount(Reports)
    expect(wrapper.find('.loading').text()).toBe('Loading reports...')
    await flushPromises()
    expect(wrapper.find('.loading').exists()).toBe(false)
    expect(wrapper.find('h2').text()).toBe('Performance Reports')
  })

  it('fetches both report endpoints through the api client with the current filters', async () => {
    await mountView()
    const expected = useFilters().getCurrentFilters()
    expect(api.getQuarterlyReports).toHaveBeenCalledWith(expected)
    expect(api.getMonthlyTrends).toHaveBeenCalledWith(expected)
  })

  it('requests both endpoints in parallel', async () => {
    let releaseQuarterly
    api.getQuarterlyReports.mockReturnValue(new Promise(r => { releaseQuarterly = r }))
    mount(Reports)
    await flushPromises()
    // The monthly request must not wait for the quarterly one to finish
    expect(api.getMonthlyTrends).toHaveBeenCalledTimes(1)
    releaseQuarterly(quarterly)
  })

  it('shows an error message when a request fails', async () => {
    api.getQuarterlyReports.mockRejectedValue(new Error('offline'))
    const wrapper = await mountView()
    expect(wrapper.find('.error').text()).toBe('Failed to load reports: offline')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('does not call console.log', async () => {
    await mountView()
    expect(logSpy).not.toHaveBeenCalled()
  })

  describe('filters', () => {
    it('refetches with new filters when a filter changes', async () => {
      await mountView()
      const { selectedLocation, selectedCategory, getCurrentFilters } = useFilters()
      selectedLocation.value = 'London'
      selectedCategory.value = 'Electronics'
      await flushPromises()

      const filters = getCurrentFilters()
      expect(filters.warehouse).toBe('London')
      expect(api.getQuarterlyReports).toHaveBeenLastCalledWith(filters)
      expect(api.getMonthlyTrends).toHaveBeenLastCalledWith(filters)
      expect(api.getQuarterlyReports.mock.calls.length).toBeGreaterThan(1)
    })

    it('refetches when the status filter changes', async () => {
      await mountView()
      useFilters().selectedStatus.value = 'Delivered'
      await flushPromises()
      expect(api.getMonthlyTrends).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'Delivered' }))
    })

    it('ignores a stale response that resolves after a newer one', async () => {
      const staleQ = [{ ...quarterly[0], quarter: 'STALE' }]
      let resolveStale
      api.getQuarterlyReports.mockReturnValueOnce(new Promise(r => { resolveStale = r }))
      api.getMonthlyTrends.mockResolvedValueOnce(monthly)

      const wrapper = mount(Reports) // request 1 (hangs)
      await flushPromises()

      respondWith() // request 2 (fresh data)
      useFilters().selectedLocation.value = 'Tokyo'
      await flushPromises()
      expect(wrapper.text()).toContain('Q2 2025')

      resolveStale(staleQ)
      await flushPromises()
      expect(wrapper.text()).not.toContain('STALE')
      expect(wrapper.text()).toContain('Q2 2025')
    })
  })

  describe('error recovery', () => {
    it('clears the error after a later successful reload', async () => {
      api.getQuarterlyReports.mockRejectedValueOnce(new Error('offline'))
      const wrapper = await mountView()
      expect(wrapper.find('.error').exists()).toBe(true)

      useFilters().selectedLocation.value = 'London'
      await flushPromises()
      expect(wrapper.find('.error').exists()).toBe(false)
      expect(tables(wrapper)).toHaveLength(2)
    })
  })

  describe('empty state', () => {
    it('shows the no-data message instead of empty tables', async () => {
      respondWith({ q: [], m: [] })
      const wrapper = await mountView()
      expect(wrapper.find('.empty-state').text()).toBe('No report data for the selected filters.')
      expect(wrapper.find('table').exists()).toBe(false)
      expect(wrapper.text()).not.toMatch(/NaN|Infinity/)
    })
  })

  describe('summary stats', () => {
    it('totals revenue, averages it per month and totals orders', async () => {
      const wrapper = await mountView()
      expect(statValue(wrapper, 'Total Revenue')).toBe('$3,700')
      expect(statValue(wrapper, 'Avg Monthly Revenue')).toBe('$1,233')
      expect(statValue(wrapper, 'Total Orders')).toBe('30')
    })

    it('picks the quarter with the highest revenue', async () => {
      const wrapper = await mountView()
      expect(statValue(wrapper, 'Best Performing Quarter')).toBe('Q2 2025')
    })

    it('never produces NaN when values are missing', async () => {
      respondWith({
        q: [{ quarter: 'Q1 2025', total_orders: null, total_revenue: null, avg_order_value: undefined, fulfillment_rate: null }],
        m: [{ month: '2025-01', revenue: null, order_count: null }]
      })
      const wrapper = await mountView()
      expect(wrapper.text()).not.toMatch(/NaN|Infinity|undefined/)
      expect(statValue(wrapper, 'Best Performing Quarter')).toBe('N/A')
    })
  })

  describe('quarterly table', () => {
    it('renders a row per quarter with formatted money', async () => {
      const wrapper = await mountView()
      const rows = tables(wrapper)[0].findAll('tbody tr')
      expect(rows).toHaveLength(3)
      expect(rows[1].text()).toContain('Q2 2025')
      expect(rows[1].text()).toContain('$250,001') // rounded, not truncated
      expect(rows[1].text()).toContain('$5,000')
      expect(rows[1].text()).toContain('80%')
    })

    it('colors fulfillment rate by threshold', async () => {
      const wrapper = await mountView()
      const badge = (i) => tables(wrapper)[0].findAll('tbody tr')[i].find('.badge')
      expect(badge(0).classes()).toContain('success') // 95
      expect(badge(1).classes()).toContain('warning') // 80
      expect(badge(2).classes()).toContain('danger') // 60
    })
  })

  describe('month-over-month table', () => {
    const rows = (wrapper) => tables(wrapper)[1].findAll('tbody tr')

    it('shows dashes for the first month and changes afterwards', async () => {
      const wrapper = await mountView()
      const first = rows(wrapper)[0].findAll('td')
      expect(first[3].text()).toBe('-')
      expect(first[4].text()).toBe('-')

      const second = rows(wrapper)[1].findAll('td')
      expect(second[3].text()).toBe('+$500')
      expect(second[3].find('span').classes()).toContain('positive-change')
      expect(second[4].text()).toBe('+50.0%')
    })

    it('marks decreases as negative', async () => {
      const wrapper = await mountView()
      const third = rows(wrapper)[2].findAll('td')
      expect(third[3].text()).toBe('-$300')
      expect(third[3].find('span').classes()).toContain('negative-change')
      expect(third[4].text()).toBe('-20.0%')
    })

    it('shows N/A growth when the previous month had no revenue', async () => {
      respondWith({ m: [{ month: '2025-01', revenue: 0, order_count: 0 }, { month: '2025-02', revenue: 100, order_count: 1 }] })
      const wrapper = await mountView()
      const second = rows(wrapper)[1].findAll('td')
      expect(second[4].text()).toBe('N/A')
      expect(wrapper.text()).not.toMatch(/NaN|Infinity/)
    })

    it('shows no sign and no colour class when revenue is unchanged', async () => {
      respondWith({ m: [{ month: '2025-01', revenue: 100, order_count: 1 }, { month: '2025-02', revenue: 100, order_count: 1 }] })
      const wrapper = await mountView()
      const second = rows(wrapper)[1].findAll('td')
      expect(second[3].text()).toBe('$0')
      expect(second[3].find('span').classes()).toHaveLength(0)
    })

    it('formats months as "Mon YYYY"', async () => {
      const wrapper = await mountView()
      expect(rows(wrapper)[0].find('td').text()).toBe('Jan 2025')
    })

    it('does not crash on malformed month strings', async () => {
      respondWith({ m: [{ month: 'garbage', revenue: 1, order_count: 1 }, { month: null, revenue: 2, order_count: 1 }] })
      const wrapper = await mountView()
      expect(rows(wrapper)[0].find('td').text()).toBe('garbage')
      expect(rows(wrapper)).toHaveLength(2)
    })
  })

  describe('bar chart', () => {
    it('scales bars so the highest revenue is 200px', async () => {
      const wrapper = await mountView()
      const heights = wrapper.findAll('.bar').map(b => b.attributes('style'))
      expect(heights[1]).toContain('200px')
      expect(heights[0]).toContain('133.33')
    })

    it('renders zero-height bars when there is no revenue', async () => {
      respondWith({ m: [{ month: '2025-01', revenue: 0, order_count: 0 }] })
      const wrapper = await mountView()
      expect(wrapper.find('.bar').attributes('style')).toContain('height: 0px')
    })

    it('uses the formatted currency as tooltip', async () => {
      const wrapper = await mountView()
      expect(wrapper.findAll('.bar')[1].attributes('title')).toBe('$1,500')
    })
  })

  describe('Japanese locale', () => {
    it('renders translated headings, yen amounts and year-first months', async () => {
      useI18n().setLocale('ja')
      const wrapper = await mountView()
      expect(wrapper.find('h2').text()).toBe('パフォーマンスレポート')
      expect(wrapper.find('.card-title').text()).toBe(useI18n().t('reports.quarterly.title'))
      expect(wrapper.text()).toContain('¥')
      expect(wrapper.text()).not.toContain('$')
      expect(tables(wrapper)[1].find('tbody td').text()).toBe('2025年1月')
      expect(statValue(wrapper, useI18n().t('reports.summary.totalRevenue'))).toBe('¥555,000')
    })

    it('reacts to a language switch without refetching', async () => {
      const wrapper = await mountView()
      expect(wrapper.text()).toContain('Jan 2025')
      useI18n().setLocale('ja')
      await flushPromises()
      expect(wrapper.text()).toContain('2025年1月')
      expect(wrapper.text()).toContain('¥')
      expect(api.getMonthlyTrends).toHaveBeenCalledTimes(1)
    })
  })
})
