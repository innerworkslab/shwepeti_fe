import { it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import Modal from '@/components/pos/BookingUpdateModal.vue'
import { posBookingService as service } from '@/services/pos-booking.service'
vi.mock('@/services/pos-booking.service', () => ({ posBookingService: { get: vi.fn(), update: vi.fn() } }))
vi.mock('@/services/pos-room.service', () => ({ posRoomService: { available: async () => [{ id: 1, name: 'Current' }, { id: 2, name: 'Room 102' }] } }))
beforeEach(() => {
  vi.clearAllMocks()
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() {} })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() {} })
  vi.mocked(service.get).mockResolvedValue({ id: 4, room_id: 1, balance_amount: '45000.00' } as Awaited<ReturnType<typeof service.get>>)
  vi.mocked(service.update).mockResolvedValue({ id: 4, room_id: 2, balance_amount: '40000.00' } as Awaited<ReturnType<typeof service.get>>)
})
it('uses fresh balance, submits the selected booking, and emits saved', async () => {
  const w = mount(Modal, { props: { bookingId: 4, mode: 'balance' } })
  try {
    await flushPromises()
    expect((w.get('input').element as HTMLInputElement).value).toBe('45000.00')
    await w.get('input').setValue('40000')
    await w.get('form').trigger('submit'); await flushPromises()
    expect(service.update).toHaveBeenCalledWith({ id: 4, balance_amount: '40000.00' })
    expect(w.emitted('saved')?.[0]?.[0]).toMatchObject({ id: 4 })
  } finally { w.unmount() }
})
it('excludes current room and preserves input on server rejection', async () => {
  const w = mount(Modal, { props: { bookingId: 4, mode: 'room' } })
  try {
    await flushPromises()
    expect(w.find('option[value="1"]').exists()).toBe(false)
    await w.get('select').setValue('2'); await w.get('textarea').setValue(' room change ')
    vi.mocked(service.update).mockRejectedValueOnce(new Error('Room unavailable'))
    await w.get('form').trigger('submit'); await flushPromises()
    expect(service.update).toHaveBeenCalledWith({ id: 4, room_id: 2, reason: 'room change' })
    expect(w.get('[role=alert]').text()).toContain('Room unavailable')
    expect(w.emitted('saved')).toBeUndefined()
    expect((w.get('select').element as HTMLSelectElement).value).toBe('2')
  } finally { w.unmount() }
})
