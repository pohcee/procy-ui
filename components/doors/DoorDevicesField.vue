<template>
	<!--
		The entry devices or the exit devices of a tunnel, in order. One device looks like a single field with an action
		that adds another; with more, each row can be moved or removed. The first row keeps the id of the single field.
	-->
	<div class="flex min-w-0 flex-col gap-1.5">
		<OpField
			v-if="ids.length < 2"
			:label="role === 'entry' ? t('Entry device') : t('Exit device')"
			:for-id="firstId"
			:help="help"
			:error="firstError"
		>
			<DevicePicker
				:id="firstId"
				:model-value="ids[0] ?? ''"
				:devices="devices"
				:loading="loading"
				:not="other"
				:not-label="otherLabel"
				:invalid="!!firstError"
				:aria-describedby="firstError ? `${firstId}-error` : `${firstId}-help`"
				@update:model-value="set(0, $event)"
			/>
		</OpField>
		<template v-else>
			<p
				:id="`${firstId}-label`"
				class="text-[13px] font-medium text-app-text-2"
			>
				{{ role === 'entry' ? t('Entry devices') : t('Exit devices, tried in this order') }}
			</p>
			<ol
				class="flex flex-col gap-2"
				:aria-labelledby="`${firstId}-label`"
			>
				<li
					v-for="(id, i) in ids"
					:key="i"
					class="flex min-w-0 items-center gap-2"
				>
					<span
						class="w-5 shrink-0 text-right text-[13px] font-medium text-app-text-3"
						aria-hidden="true"
					>{{ i + 1 }}.</span>
					<label
						:for="rowId(i)"
						class="sr-only"
					>{{ rowLabel(i) }}</label>
					<div class="min-w-0 flex-1">
						<DevicePicker
							:id="rowId(i)"
							:model-value="id"
							:devices="devices"
							:loading="loading"
							:not="other"
							:not-label="otherLabel"
							:taken="ids.filter((x, j) => j !== i && x)"
							:invalid="i === 0 ? !!firstError : !!listError && !id"
							:aria-describedby="errorText ? errorId : `${firstId}-help`"
							@update:model-value="set(i, $event)"
						/>
					</div>
					<button
						type="button"
						:class="ICON_BUTTON"
						:disabled="i === 0"
						:aria-label="actionLabel('up', i)"
						@click="emit('update:ids', moveDevice(ids, i, -1))"
					>
						<ArrowUp
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</button>
					<button
						type="button"
						:class="ICON_BUTTON"
						:disabled="i === ids.length - 1"
						:aria-label="actionLabel('down', i)"
						@click="emit('update:ids', moveDevice(ids, i, 1))"
					>
						<ArrowDown
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</button>
					<button
						type="button"
						:class="ICON_BUTTON"
						:aria-label="actionLabel('remove', i)"
						@click="emit('update:ids', removeDevice(ids, i))"
					>
						<X
							class="h-4 w-4"
							aria-hidden="true"
						/>
					</button>
				</li>
			</ol>
			<p
				v-if="errorText"
				:id="errorId"
				class="text-xs font-medium text-app-danger"
			>
				{{ errorText }}
			</p>
			<p
				v-else
				:id="`${firstId}-help`"
				class="text-xs text-app-text-3"
			>
				{{ help }}
			</p>
		</template>
		<div>
			<button
				v-if="canAdd && ids.length < DOOR_MAX_DEVICES"
				type="button"
				class="inline-flex min-h-[32px] items-center gap-1 rounded text-[13px] font-medium text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
				@click="add"
			>
				<Plus
					class="h-3.5 w-3.5"
					aria-hidden="true"
				/>
				{{ role === 'entry' ? t('Add another entry device') : t('Add another exit device') }}
			</button>
		</div>
	</div>
</template>

<script setup lang="ts">
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-vue-next';
import DevicePicker from '~/components/doors/DevicePicker.vue';
import OpField from '~/components/operate/OpField.vue';
import type { Client } from '~/types';
import { DOOR_MAX_DEVICES, moveDevice, removeDevice, type DoorRole } from '~/utils/doors';
import { t } from '~/utils/i18n';

/**
 * `ids`: all devices of the role, the first included ('' for a row without one). `other`: the devices of the other role.
 * `firstId`: the id of the first picker; the others are `${firstId}-2` and so on. `firstError`: about the first device;
 * `listError`: about the list. `canAdd`: the server takes several devices of a role (door_members).
 */
const props = defineProps<{
	role: DoorRole;
	ids: string[];
	devices: Client[];
	loading: boolean;
	other: string[];
	firstId: string;
	help: string;
	firstError?: string;
	listError?: string;
	canAdd: boolean;
}>();
const emit = defineEmits<{ (e: 'update:ids', ids: string[]): void }>();

const ICON_BUTTON = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-app-text-2 hover:bg-app-hover hover:text-app-text disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent';

const otherLabel = computed(() => (props.role === 'entry' ? t('exit device') : t('entry device')));
const errorText = computed(() => props.firstError || props.listError || '');
const errorId = computed(() => `${props.firstId}-list-error`);
const rowId = (i: number) => (i ? `${props.firstId}-${i + 1}` : props.firstId);
const nameOf = (i: number): string => {
	const d = props.devices.find(x => x.id === props.ids[i]);
	return d ? d.name || d.id : '';
};
const rowLabel = (i: number) => {
	const name = nameOf(i);
	const n = i + 1;
	if (props.role === 'entry') return name ? t('Entry device {n}, {name}', { n, name }) : t('Entry device {n}', { n });
	return name ? t('Exit device {n}, {name}', { n, name }) : t('Exit device {n}', { n });
};
/** The label of a row's button. The device's name is lower case, as the whole label was before. */
const actionLabel = (action: 'up' | 'down' | 'remove', i: number): string => {
	const name = nameOf(i).toLowerCase();
	const n = i + 1;
	const entry = props.role === 'entry';
	if (action === 'up') {
		if (entry) return name ? t('Move entry device {n}, {name} up', { n, name }) : t('Move entry device {n} up', { n });
		return name ? t('Move exit device {n}, {name} up', { n, name }) : t('Move exit device {n} up', { n });
	}
	if (action === 'down') {
		if (entry) return name ? t('Move entry device {n}, {name} down', { n, name }) : t('Move entry device {n} down', { n });
		return name ? t('Move exit device {n}, {name} down', { n, name }) : t('Move exit device {n} down', { n });
	}
	if (entry) return name ? t('Remove entry device {n}, {name}', { n, name }) : t('Remove entry device {n}', { n });
	return name ? t('Remove exit device {n}, {name}', { n, name }) : t('Remove exit device {n}', { n });
};

const set = (i: number, id: string) => {
	const next = [...props.ids];
	next[i] = id;
	emit('update:ids', next.length ? next : [id]);
};

const add = async () => {
	const next = [...(props.ids.length ? props.ids : ['']), ''];
	emit('update:ids', next);
	await nextTick();
	document.getElementById(rowId(next.length - 1))?.focus();
};
</script>
