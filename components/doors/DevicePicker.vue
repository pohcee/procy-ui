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
			{{ loading ? t('Loading devices…') : devices.length ? t('Choose a device') : t('No devices') }}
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
			:disabled="d.id !== model && (blocked.includes(d.id) || !!taken?.includes(d.id))"
		>
			{{ optionText(d) }}
		</option>
	</select>
</template>

<script setup lang="ts">
import { isClientOnline } from '~/components/device/deviceHelpers';
import type { Client } from '~/types';
import { t } from '~/utils/i18n';

/**
 * `not`: devices that can't be picked here, as they are the `notLabel` already. `taken`: devices already chosen in
 * another row of the same list.
 */
const props = defineProps<{ devices: Client[]; loading?: boolean; not?: string | string[]; notLabel?: string; taken?: string[]; invalid?: boolean }>();
const model = defineModel<string>({ required: true });
const blocked = computed(() => (Array.isArray(props.not) ? props.not : props.not ? [props.not] : []).filter(Boolean));

/** The device's name, and why it can't be picked or that it is offline. */
const optionText = (d: Client): string => {
	const name = d.name || d.id;
	const offline = !isClientOnline(d);
	if (d.id === model.value) return offline ? t('{name} (offline)', { name }) : name;
	if (blocked.value.includes(d.id)) return t('{name} ({what})', { name, what: props.notLabel ?? '' });
	if (props.taken?.includes(d.id)) return t('{name} (already chosen)', { name });
	return offline ? t('{name} (offline)', { name }) : name;
};
</script>
