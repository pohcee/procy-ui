<template>
	<!--
		The entry devices or the exit devices of a tunnel, in order. One device looks like a single field with an action
		that adds another; with more, each row can be moved or removed. The first row keeps the id of the single field.
	-->
	<div class="flex min-w-0 flex-col gap-1.5">
		<OpField
			v-if="ids.length < 2"
			:label="role === 'entry' ? 'Entry device' : 'Exit device'"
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
				{{ role === 'entry' ? 'Entry devices' : 'Exit devices, tried in this order' }}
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
						:aria-label="`Move ${rowLabel(i).toLowerCase()} up`"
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
						:aria-label="`Move ${rowLabel(i).toLowerCase()} down`"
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
						:aria-label="`Remove ${rowLabel(i).toLowerCase()}`"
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
				{{ role === 'entry' ? 'Add another entry device' : 'Add another exit device' }}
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

const otherLabel = computed(() => (props.role === 'entry' ? 'exit device' : 'entry device'));
const errorText = computed(() => props.firstError || props.listError || '');
const errorId = computed(() => `${props.firstId}-list-error`);
const rowId = (i: number) => (i ? `${props.firstId}-${i + 1}` : props.firstId);
const rowLabel = (i: number) => {
	const name = props.devices.find(d => d.id === props.ids[i]);
	const what = `${props.role === 'entry' ? 'Entry' : 'Exit'} device ${i + 1}`;
	return name ? `${what}, ${name.name || name.id}` : what;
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
