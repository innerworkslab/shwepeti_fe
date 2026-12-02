import { it, expect, vi } from 'vitest'
import { posApiClient } from './api/pos-client'
import { posBookingService } from './pos-booking.service'
import { mutationPermission } from './api/authorization'
vi.mock('./api/pos-client', () => ({ posApiClient: { post: vi.fn() } }))
it.each([
  { id: 4, balance_amount: '40000.00' },
  { id: 4, room_id: 2, reason: 'room change' },
])('updates exactly the supplied booking fields', async (payload) => {
  vi.mocked(posApiClient.post).mockResolvedValue({
    data: { success: true, data: { id: 4, balance_amount: '40000.00' } },
  })
  await expect(posBookingService.update(payload)).resolves.toMatchObject({ id: 4 })
  expect(posApiClient.post).toHaveBeenLastCalledWith('/bookings', payload)
  expect(mutationPermission('/bookings', payload)).toBeNull()
  expect(mutationPermission('/api/v1/admin/bookings', payload)).toBe('bookings.update')
})
it('rejects failure or a mismatched booking response', async () => {
  vi.mocked(posApiClient.post).mockResolvedValue({
    data: { success: false, message: 'Room unavailable' },
  })
  await expect(posBookingService.update({ id: 4, room_id: 2, reason: 'test' })).rejects.toThrow(
    'Room unavailable',
  )
  vi.mocked(posApiClient.post).mockResolvedValue({ data: { success: true, data: { id: 5 } } })
  await expect(posBookingService.update({ id: 4, balance_amount: '0.00' })).rejects.toThrow(
    'different booking',
  )
  expect(mutationPermission('/bookings', { id: 4, guest_name: 'Guest' })).toBe('bookings.update')
})
