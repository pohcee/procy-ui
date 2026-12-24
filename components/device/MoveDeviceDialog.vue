<template>
	<!--
		Confirms moving one device to another organization of the user (POST /clients/{id}/move). The server checks
		that the user is an administrator there and that the target takes the device; after the move the user can
		stay here or switch to the target organization.
	-->
	<OpDialog
		:model-value="modelValue"
		:title="moved ? t('Device moved') : t('Move {device} to another organization', { device: deviceName })"
		size="md"
		@update:model-value="close"
	>
		<div
			v-if="moved"
			class="flex flex-col gap-3 text-sm text-app-text-2"
		>
			<p>
				<AppRich
					:text="online
						? t('{device} is now in {organization}. It reconnects there by itself within about half a minute.', { device: deviceName })
						: t('{device} is now in {organization}.', { device: deviceName })"
				>
					<template #organization>
						<span class="font-medium text-app-text">{{ targetName }}</span>
					</template>
				</AppRich>
			</p>
			<p class="text-[13px] text-app-text-3">
				{{ t('To see it, switch to {organization}.', { organization: targetName }) }}
			</p>
		</div>
		<div
			v-else
			class="flex flex-col gap-4 text-sm text-app-text-2"
		>
			<fieldset class="flex max-h-56 flex-col gap-2 overflow-y-auto">
				<legend class="mb-2 text-[13px] font-medium text-app-text">
					{{ t('Move to') }}
				</legend>
				<label
					v-for="org in targets"
					:key="org.id"
					:class="[
						'flex min-h-12 cursor-pointer items-center gap-3 rounded-[10px] border px-3 py-2.5 transition-colors',
						picked === org.id ? 'border-app-accent bg-app-accent/10' : 'border-app-border-strong hover:bg-app-hover',
					]"
				>
					<input
						v-model="picked"
						type="radio"
						name="move-target"
						:value="org.id"
						:disabled="busy"
						class="h-4 w-4 shrink-0 accent-[rgb(var(--app-accent))]"
					>
					<span class="min-w-0">
						<span class="block truncate text-sm font-medium text-app-text">{{ org.name }}</span>
						<span
							v-if="org.name !== org.id"
							class="block truncate font-mono text-xs text-app-text-3"
						>{{ org.id }}</span>
					</span>
				</label>
			</fieldset>
			<p class="text-[13px] text-app-text-3">
				{{ t('You must be an administrator of the organization you pick. It must be active and have room under its device limit.') }}
			</p>
			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<h4 class="mb-1.5 text-[13px] font-semibold text-app-text">
						{{ t('Moves with the device') }}
					</h4>
					<ul class="list-disc space-y-1 pl-4 text-[13px]">
						<li
							v-for="item in movesWithDevice()"
							:key="item"
						>
							{{ item }}
						</li>
					</ul>
				</div>
				<div>
					<h4 class="mb-1.5 text-[13px] font-semibold text-app-text">
						{{ t('Stays here as history') }}
					</h4>
					<ul class="list-disc space-y-1 pl-4 text-[13px]">
						<li
							v-for="item in staysAsHistory()"
							:key="item"
						>
							{{ item }}
						</li>
					</ul>
				</div>
			</div>
			<ul class="space-y-1 rounded-lg bg-app-warn-bg px-3 py-2 text-[13px] text-app-warn">
				<li
					v-for="note in notes"
					:key="note"
				>
					{{ note }}
				</li>
			</ul>
			<div
				v-if="error"
				class="flex items-start gap-2.5 rounded-[10px] border border-app-border bg-app-danger-bg p-3 text-[13px] text-app-danger"
				role="alert"
			>
				<CircleAlert
					class="mt-px h-4 w-4 shrink-0"
					aria-hidden="true"
				/>
				<span class="block first-letter:uppercase">{{ error }}</span>
			</div>
		</div>
		<template #footer>
			<div class="ml-auto flex flex-wrap justify-end gap-2.5">
				<template v-if="moved">
					<AppButton
						variant="secondary"
						size="sm"
						:disabled="switching"
						@click="stay"
					>
						{{ t('Stay here') }}
					</AppButton>
					<AppButton
						size="sm"
						:disabled="switching"
						@click="goToTarget"
					>
						{{ switching ? t('Switching…') : t('Go to {organization}', { organization: targetName }) }}
					</AppButton>
				</template>
				<template v-else>
					<AppButton
						variant="secondary"
						size="sm"
						:disabled="busy"
						@click="close"
					>
						{{ t('Cancel') }}
					</AppButton>
					<AppButton
						size="sm"
						:disabled="busy || !picked"
						@click="run"
					>
						<ArrowRightLeft
							class="h-4 w-4"
							aria-hidden="true"
						/>
						{{ busy ? t('Moving…') : t('Move device') }}
					</AppButton>
				</template>
			</div>
		</template>
	</OpDialog>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import { ArrowRightLeft, CircleAlert } from 'lucide-vue-next';
import OpDialog from '~/components/operate/OpDialog.vue';
import { apiErrorMessage } from '~/utils/apiError';
import { isOnline } from '~/utils/deviceList';
import { moveNotes, moveTargets, movedMessage, movesWithDevice, parseMovedClient, staysAsHistory } from '~/utils/deviceMove';
import type { Client } from '~/types';

const props = defineProps<{
	modelValue: boolean;
	device: Partial<Client> & { id: string };
}>();
const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void;
	/** The device left this organization for `organization`. */
	(e: 'moved', organization: string): void;
	/** The user chose to stay in this organization after the move. */
	(e: 'stay'): void;
}>();

const { $api } = useNuxtApp();
const snackbar = useSnackbar();
const { orgs, switchTo, switching } = useMembership();

const targets = computed(() => moveTargets(orgs.value));
const picked = ref('');
const busy = ref(false);
const error = ref('');
const moved = ref('');

const deviceName = computed(() => props.device.name || props.device.id);
const online = computed(() => isOnline(props.device));
const notes = computed(() => moveNotes(online.value));
const target = computed(() => targets.value.find(o => o.id === moved.value));
const targetName = computed(() => target.value?.name || moved.value);

watch(() => props.modelValue, (open) => {
	if (!open) return;
	error.value = '';
	moved.value = '';
	picked.value = targets.value.length === 1 ? targets.value[0]!.id : '';
});

function close() {
	if (busy.value || switching.value) return;
	if (moved.value) {
		stay();
		return;
	}
	emit('update:modelValue', false);
}

async function run() {
	if (!picked.value) return;
	busy.value = true;
	error.value = '';
	try {
		const res = parseMovedClient(await $api.clients.move(props.device.id, picked.value));
		moved.value = res?.to || picked.value;
		snackbar.add({ type: 'success', text: movedMessage(deviceName.value, target.value, moved.value) });
		emit('moved', moved.value);
	}
	catch (e) {
		error.value = apiErrorMessage(e);
	}
	finally {
		busy.value = false;
	}
}

function stay() {
	emit('update:modelValue', false);
	emit('stay');
}

async function goToTarget() {
	try {
		await switchTo(moved.value, `/dashboard/${encodeURIComponent(props.device.id)}`);
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn’t switch to {organization}: {error}', { organization: targetName.value, error: apiErrorMessage(e) }) });
	}
}
</script>
