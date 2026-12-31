<template>
	<!-- Who has mapped what from this device, on which computer, and whether everything is saved. -->
	<section
		aria-labelledby="mapped-drives"
		class="overflow-hidden rounded-[14px] border border-app-border bg-app-surface"
	>
		<h2
			id="mapped-drives"
			class="px-[18px] py-3.5 text-[15px] font-semibold text-app-text"
		>
			<SectionToggle id="mapped-drives">
				{{ t('Mapped now') }} <span
					v-if="state === 'ready'"
					class="font-medium text-app-text-3"
				>{{ drives.length }}</span>
			</SectionToggle>
		</h2>
		<p
			v-if="state === 'loading'"
			class="border-t border-app-border px-[18px] py-6 text-[13px] text-app-text-3"
		>
			{{ t('Loading mapped drives…') }}
		</p>
		<div
			v-else-if="state === 'error'"
			class="flex flex-wrap items-center gap-3 border-t border-app-border px-[18px] py-4"
		>
			<p class="min-w-0 flex-1 basis-60 text-[13px] text-app-text-2 [overflow-wrap:anywhere]">
				{{ t('Couldn’t load the mapped drives: {error}', { error: errorText }) }}
			</p>
			<AppButton
				variant="secondary"
				@click="$emit('retry')"
			>
				{{ t('Try again') }}
			</AppButton>
		</div>
		<p
			v-else-if="!drives.length"
			class="border-t border-app-border px-[18px] py-6 text-[13px] text-app-text-3"
		>
			{{ t('Nobody has mapped a drive from this device.') }}
		</p>
		<ul
			v-else
			v-list-scroll
		>
			<li
				v-for="drive in drives"
				:key="drive.id"
				class="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-app-border px-[18px] py-3.5"
			>
				<span
					class="inline-flex h-11 min-w-11 max-w-[180px] shrink-0 items-center justify-center rounded-xl bg-app-teal-bg px-2 text-app-teal"
					:title="drive.mounted_as || undefined"
				>
					<span
						v-if="drive.mounted_as"
						class="truncate font-mono text-sm font-semibold"
					>{{ drive.mounted_as }}</span>
					<HardDrive
						v-else
						class="h-5 w-5"
						aria-hidden="true"
					/>
				</span>
				<div class="min-w-0 flex-1 basis-[220px]">
					<p class="font-mono text-[13px] font-medium text-app-text [overflow-wrap:anywhere]">
						{{ driveTitle(drive) }}
					</p>
					<p class="mt-0.5 text-xs leading-normal text-app-text-3 [overflow-wrap:anywhere]">
						{{ driveWhere(drive, now, intlLocale()) }}{{ drive.read_only ? `, ${t('read only')}` : '' }},
						<span :class="drive.encrypted ? '' : 'font-medium text-app-warn'">{{ drive.encrypted ? t('encrypted') : t('not encrypted') }}</span>
					</p>
				</div>
				<span
					:class="[
						'rounded-full px-2.5 py-[5px] text-xs font-semibold',
						savedState(drive).saved ? 'bg-app-ok-bg text-app-ok' : 'bg-app-warn-bg text-app-warn',
					]"
				>{{ savedState(drive).text }}</span>
				<AppButton
					v-if="isAdmin || drive.user === profile?.username"
					variant="secondary"
					@click="ask(drive)"
				>
					{{ t('Disconnect') }}<span class="sr-only"> {{ t('{folder} of {user}', { folder: drive.mounted_as, user: drive.user }) }}</span>
				</AppButton>
			</li>
		</ul>

		<Modal
			v-model="asking"
			:title="t('Disconnect this drive?')"
			:ok-text="t('Disconnect')"
			:cancel-text="t('Cancel')"
			:show-cancel="true"
			@ok="confirm"
		>
			<div
				v-if="pending"
				class="flex flex-col gap-3 text-sm text-app-text-2"
			>
				<p class="[overflow-wrap:anywhere]">
					<AppRich
						:text="disconnectText(pending)"
						:params="disconnectParams(pending)"
					>
						<template #drive>
							<span class="font-mono font-medium text-app-text">{{ driveTitle(pending) }}</span>
						</template>
					</AppRich>
				</p>
				<p class="[overflow-wrap:anywhere]">
					{{ unsavedNote(pending) }}
				</p>
			</div>
		</Modal>
	</section>
</template>

<script setup lang="ts">
import SectionToggle from '~/components/app/SectionToggle.vue';
import { intlLocale, t } from '~/utils/i18n';
import { HardDrive } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import type { Drive } from '~/types';
import { apiErrorMessage } from '~/utils/apiError';
import { driveTitle, driveWhere, savedState, unsavedNote } from '~/utils/drives';

const props = defineProps<{
	drives: Drive[];
	state: 'loading' | 'error' | 'ready';
	errorText: string;
	disconnect: (drive: Drive) => Promise<void>;
}>();
defineEmits<{ (e: 'retry'): void }>();

const snackbar = useSnackbar();
const { isAdmin } = useIsAdmin();
const { profile } = storeToRefs(useProfile());

/** As of the last answer. */
const now = computed(() => (props.drives, new Date()));

const asking = ref(false);
const picked = ref<Drive | null>(null);
/** With what is known by now, while the question is open. */
const pending = computed(() => props.drives.find(d => d.id === picked.value?.id) ?? picked.value);
const ask = (drive: Drive) => {
	picked.value = drive;
	asking.value = true;
};
/** What disconnecting changes; {drive} is a slot, the rest disconnectParams(). */
const disconnectText = (drive: Drive): string => {
	if (drive.mounted_as) {
		return drive.computer
			? t('{drive} will no longer be {folder} on {computer} of {user}.')
			: t('{drive} will no longer be {folder} on the computer of {user}.');
	}
	return drive.computer
		? t('{drive} will no longer be mapped on {computer} of {user}.')
		: t('{drive} will no longer be mapped on the computer of {user}.');
};
const disconnectParams = (drive: Drive) => ({ folder: drive.mounted_as, computer: drive.computer, user: drive.user });
let busy = false;
const confirm = async () => {
	if (!pending.value || busy) return;
	busy = true;
	try {
		await props.disconnect(pending.value);
		asking.value = false;
		snackbar.add({ type: 'success', text: t('Drive disconnected') });
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Could not disconnect the drive: {error}', { error: apiErrorMessage(e) }) });
	}
	finally {
		busy = false;
	}
};
</script>
