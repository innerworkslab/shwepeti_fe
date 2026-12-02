<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { object, number, string } from 'yup'
import { t } from '@/i18n'
import { posBookingService } from '@/services/pos-booking.service'
import { posRoomService } from '@/services/pos-room.service'
import { toApiError } from '@/services/api/api-error'
import type { PosRoom } from '@/types/pos-room'
import type { PosBookingDetail } from '@/types/pos-booking'
const props = defineProps<{ bookingId: number; mode: 'balance' | 'room' }>()
const emit = defineEmits<{
  close: []
  saved: [booking: PosBookingDetail]
  busy: [value: boolean]
}>()
const dialog = ref<HTMLDialogElement | null>(null)
const booking = ref<PosBookingDetail | null>(null),
  rooms = ref<PosRoom[]>([])
const loading = ref(true),
  saving = ref(false),
  error = ref('')
const balance = ref(''),
  roomId = ref(''),
  reason = ref('')
const controller = new AbortController()
let previousFocus: HTMLElement | null = null
async function load() {
  loading.value = true
  error.value = ''
  booking.value = null
  try {
    const [detail, available] = await Promise.all([
      posBookingService.get(props.bookingId, controller.signal),
      props.mode === 'room' ? posRoomService.available(controller.signal) : Promise.resolve([]),
    ])
    if (controller.signal.aborted) return
    booking.value = detail
    balance.value = detail.balance_amount
    rooms.value = available.filter((room) => room.id !== detail.room_id)
  } catch (cause) {
    if (!controller.signal.aborted) error.value = toApiError(cause).message
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}
function close() {
  if (!saving.value) emit('close')
}
async function save() {
  if (saving.value || loading.value || !booking.value) return
  saving.value = true
  emit('busy', true)
  error.value = ''
  try {
    let result: PosBookingDetail
    if (props.mode === 'balance') {
      await object({ amount: number().typeError('Enter an amount.').min(0).required() }).validate({
        amount: balance.value,
      })
      if (!Number.isFinite(Number(balance.value))) throw new Error('Enter an amount.')
      result = await posBookingService.update({
        id: props.bookingId,
        balance_amount: Number(balance.value).toFixed(2),
      })
    } else {
      await object({
        room: number().integer().positive().required(),
        reason: string().trim().required(),
      }).validate({ room: roomId.value, reason: reason.value })
      if (!rooms.value.some((room) => room.id === Number(roomId.value)))
        throw new Error('Choose a room.')
      result = await posBookingService.update({
        id: props.bookingId,
        room_id: Number(roomId.value),
        reason: reason.value.trim(),
      })
    }
    emit('saved', result)
  } catch (cause) {
    error.value = toApiError(cause).message
  } finally {
    saving.value = false
    emit('busy', false)
  }
}
onMounted(() => {
  previousFocus = document.activeElement as HTMLElement
  dialog.value?.showModal()
  void load()
})
onBeforeUnmount(() => {
  controller.abort()
  dialog.value?.close()
  previousFocus?.focus()
})
</script>
<template>
  <dialog
    ref="dialog"
    :aria-label="t(mode === 'balance' ? 'Change booking balance' : 'Change room')"
    @cancel.prevent="close"
  >
    <h2>{{ t(mode === 'balance' ? 'Change booking balance' : 'Change room') }}</h2>
    <p>{{ booking?.booking_no || t('Booking #{0}', [bookingId]) }}</p>
    <p v-if="loading">{{ t('Loading…') }}</p>
    <p v-if="error" role="alert">{{ t(error) }}</p>
    <button v-if="!booking && !loading" type="button" @click="load">{{ t('Retry') }}</button>
    <form @submit.prevent="save">
      <fieldset :disabled="loading || saving || !booking">
        <label v-if="mode === 'balance'"
          >{{ t('Balance amount')
          }}<input
            v-model="balance"
            name="balance_amount"
            type="number"
            min="0"
            step="0.01"
            required
        /></label>
        <template v-else>
          <p>{{ t('Current room') }}: {{ booking?.room?.name || booking?.room_id }}</p>
          <label
            >{{ t('New room')
            }}<select v-model="roomId" name="room_id" required>
              <option value="" disabled>{{ t('Choose a room.') }}</option>
              <option v-for="room in rooms" :key="room.id" :value="room.id">
                {{ room.name }} · {{ room.room_category?.name }} · {{ room.price }}
              </option>
            </select></label
          >
          <p v-if="!loading && !rooms.length">{{ t('No available rooms.') }}</p>
          <label>{{ t('Reason') }}<textarea v-model="reason" name="reason" required /></label>
        </template>
      </fieldset>
      <footer>
        <button type="button" :disabled="saving" @click="close">{{ t('Cancel') }}</button
        ><button
          class="primary"
          :disabled="saving || loading || !booking || (mode === 'room' && !rooms.length)"
        >
          {{ t(saving ? 'Saving…' : 'Save') }}
        </button>
      </footer>
    </form>
  </dialog>
</template>
<style scoped>
dialog {
  width: min(480px, 92vw);
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 24px;
  color: #263b51;
}
dialog::backdrop {
  background: #172d4780;
}
fieldset {
  border: 0;
  padding: 0;
}
label {
  display: grid;
  gap: 8px;
  margin-bottom: 16px;
}
input,
select,
textarea,
button {
  font: inherit;
  padding: 10px 12px;
  border: 1px solid #cbd5e1;
  border-radius: 7px;
}
footer {
  display: flex;
  justify-content: end;
  gap: 12px;
  margin-top: 20px;
}
button {
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.primary {
  background: #183249;
  color: white;
}
[role='alert'] {
  color: #b91c1c;
}
</style>
