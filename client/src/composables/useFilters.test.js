import { describe, it, expect, beforeEach } from 'vitest'
import { useFilters } from './useFilters'

describe('useFilters', () => {
  beforeEach(() => {
    // State is a module-level singleton, so reset between tests
    useFilters().resetFilters()
  })

  it('starts with no active filters', () => {
    const { hasActiveFilters, getCurrentFilters } = useFilters()
    expect(hasActiveFilters.value).toBe(false)
    expect(getCurrentFilters()).toEqual({
      warehouse: 'all',
      category: 'all',
      status: 'all'
    })
  })

  it('detects an active filter', () => {
    const { selectedCategory, hasActiveFilters } = useFilters()
    selectedCategory.value = 'Power Supplies'
    expect(hasActiveFilters.value).toBe(true)
  })

  it('maps selected values into API filters and adds month only when a period is set', () => {
    const { selectedLocation, selectedStatus, selectedPeriod, getCurrentFilters } = useFilters()
    selectedLocation.value = 'Tokyo'
    selectedStatus.value = 'Pending'
    expect(getCurrentFilters()).not.toHaveProperty('month')

    selectedPeriod.value = '2025-01'
    expect(getCurrentFilters()).toEqual({
      warehouse: 'Tokyo',
      category: 'all',
      status: 'Pending',
      month: '2025-01'
    })
  })

  it('shares state across callers', () => {
    useFilters().selectedLocation.value = 'London'
    expect(useFilters().getCurrentFilters().warehouse).toBe('London')
  })

  it('resetFilters restores defaults', () => {
    const f = useFilters()
    f.selectedPeriod.value = 'Q1-2025'
    f.selectedLocation.value = 'Tokyo'
    f.selectedCategory.value = 'x'
    f.selectedStatus.value = 'y'
    f.resetFilters()
    expect(f.hasActiveFilters.value).toBe(false)
  })
})
