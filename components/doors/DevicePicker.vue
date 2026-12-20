<template>
	<!-- A device of the organization. The system's own list: it works with the keyboard and on phones, also with many devices. -->
	<select
		v-model="model"
		:class="[
			'h-11 w-full min-w-0 rounded-[10px] border bg-app-surface-2 px-3 text-sm text-app-text',
			'focus:border-app-accent focus:outline-hidden focus:ring-2 focus:ring-app-accent/25',
			invalid ? 'border-app-danger' : 'border-app-border-strong',
		]"
		:aria-invalid="invalid || undefined"
	>
		<option
			value=""
			disabled
		>
			{{ loading ? 'Loading devices…' : devices.length ? 'Choose a device' : 'No devices' }}
		</option>
		<option
			v-if="model && !devices.some(d => d.id === model)"
			:value="model"
		>
			{{ model }}
		</option>
		<option
			v-for="d in devices"
			:key="d.id"
			:value="d.id"
			:disabled="d.id === not"
		>
			{{ d.name || d.id }}{{ d.id === not ? ` (${notLabel})` : isClientOnline(d) ? '' : ' (offline)' }}
		</option>
	</select>
</template>

<script setup lang="ts">
import { isClientOnline } from '~/components/device/deviceHelpers';
import type { Client } from '~/types';

/** `not`: a device that can't be picked here, as it is the `notLabel` already. */
defineProps<{ devices: Client[]; loading?: boolean; not?: string; notLabel?: string; invalid?: boolean }>();
const model = defineModel<string>({ required: true });
</script>
