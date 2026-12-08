import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import LanguageSwitcher from './LanguageSwitcher.vue'
import { useI18n } from '../composables/useI18n'

describe('LanguageSwitcher', () => {
  beforeEach(() => {
    useI18n().setLocale('en')
  })

  it('shows the current language and a closed menu', () => {
    const wrapper = mount(LanguageSwitcher)
    expect(wrapper.find('.language-label').text()).toBe('English')
    expect(wrapper.find('.dropdown-menu').exists()).toBe(false)
  })

  it('opens the menu listing all languages', async () => {
    const wrapper = mount(LanguageSwitcher)
    await wrapper.find('.language-button').trigger('click')
    const items = wrapper.findAll('.dropdown-item')
    expect(items.map(i => i.text())).toEqual(['English', '日本語'])
    expect(wrapper.find('.dropdown-item.active').text()).toBe('English')
  })

  it('switches language and closes the menu on selection', async () => {
    const wrapper = mount(LanguageSwitcher)
    await wrapper.find('.language-button').trigger('click')
    await wrapper.findAll('.dropdown-item')[1].trigger('mousedown')

    expect(useI18n().currentLocale.value).toBe('ja')
    expect(wrapper.find('.language-label').text()).toBe('日本語')
    expect(wrapper.find('.dropdown-menu').exists()).toBe(false)
  })
})
