import { describe, it, expect, beforeEach } from 'vitest'
import { useI18n } from './useI18n'

describe('useI18n', () => {
  beforeEach(() => {
    useI18n().setLocale('en')
    localStorage.clear()
  })

  it('translates nested keys', () => {
    const { t } = useI18n()
    expect(t('nav.overview')).toBe('Overview')
  })

  it('returns the key when no translation exists', () => {
    const { t } = useI18n()
    expect(t('does.not.exist')).toBe('does.not.exist')
  })

  it('switches locale, currency and persists the choice', () => {
    const { t, setLocale, currentLocale, currentCurrency, localeName } = useI18n()
    expect(currentCurrency.value).toBe('USD')

    setLocale('ja')
    expect(currentLocale.value).toBe('ja')
    expect(currentCurrency.value).toBe('JPY')
    expect(localeName.value).toBe('日本語')
    expect(t('nav.overview')).not.toBe('Overview')
    expect(localStorage.getItem('app-locale')).toBe('ja')
  })

  it('ignores unsupported locales', () => {
    const { setLocale, currentLocale } = useI18n()
    setLocale('xx')
    expect(currentLocale.value).toBe('en')
  })

  it('lists available locales', () => {
    expect(useI18n().availableLocales.value).toEqual(['en', 'ja'])
  })

  it('translates warehouse names only in Japanese', () => {
    const { setLocale, translateWarehouse } = useI18n()
    expect(translateWarehouse('Tokyo')).toBe('Tokyo')
    expect(translateWarehouse('Warehouse A-01')).toBe('Warehouse A-01')

    setLocale('ja')
    expect(translateWarehouse('Tokyo')).toBe('東京')
    expect(translateWarehouse('Warehouse A-01')).toBe('倉庫A-01')
    expect(translateWarehouse('Unknown')).toBe('Unknown')
  })

  it('has matching top-level sections in en and ja', async () => {
    const en = (await import('../locales/en')).default
    const ja = (await import('../locales/ja')).default
    expect(Object.keys(ja)).toEqual(expect.arrayContaining(Object.keys(en)))
  })
})
