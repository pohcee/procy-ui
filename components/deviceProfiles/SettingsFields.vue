<!--
	The settings of a device profile or of one device. Each has a checkbox: only what is ticked is set here, the rest is
	left to the next profile and the device's rport.conf. `cards`: the device's network cards, for one device.
-->
<template>
	<div class="flex flex-col divide-y divide-app-border-subtle">
		<div
			v-for="row in rows"
			:key="row.setting"
			class="flex flex-col gap-3 py-4 first:pt-0 last:pb-0"
		>
			<label class="flex cursor-pointer items-start gap-3">
				<input
					v-model="form[row.key].on"
					type="checkbox"
					class="st-check mt-0.5"
					:disabled="disabled"
				>
				<span class="min-w-0">
					<span class="block text-sm font-medium text-app-text">{{ row.label }}</span>
					<span class="mt-0.5 block text-[13px] text-app-text-3">{{ row.help }}</span>
				</span>
			</label>
			<div
				v-if="form[row.key].on"
				class="flex flex-col gap-2 pl-[30px]"
			>
				<div
					v-if="row.key === 'enabled'"
					role="radiogroup"
					:aria-label="row.label"
					class="flex flex-wrap gap-x-5 gap-y-2"
				>
					<label
						v-for="choice in onOff"
						:key="String(choice.value)"
						class="inline-flex min-h-8 cursor-pointer items-center gap-2 text-sm text-app-text"
					>
						<input
							v-model="form.enabled.value"
							type="radio"
							:name="`${uid}-enabled`"
							:value="choice.value"
							:disabled="disabled"
							class="h-4 w-4 accent-[rgb(var(--app-accent))]"
						>
						{{ choice.label }}
					</label>
				</div>
				<div
					v-else-if="row.key === 'interval'"
					class="flex items-center gap-2"
				>
					<input
						v-model="form.interval.value"
						type="text"
						inputmode="numeric"
						autocomplete="off"
						:class="['st-ctl !w-28', shown(row.setting) ? 'st-invalid' : '']"
						:aria-label="t('Seconds between measurements')"
						:aria-invalid="!!shown(row.setting)"
						:aria-describedby="shown(row.setting) ? `${uid}-${row.key}` : undefined"
						:disabled="disabled"
					>
					<span class="text-sm text-app-text-2">{{ t('seconds') }}</span>
				</div>
				<ChipInput
					v-else-if="row.key === 'fsTypes'"
					v-model="form.fsTypes.value"
					:suggestions="DEFAULT_FS_TYPES"
					:aria-label="row.label"
					:describedby="shown(row.setting) ? `${uid}-${row.key}` : undefined"
					:invalid="!!shown(row.setting)"
					:disabled="disabled"
				/>
				<ChipInput
					v-else-if="row.key === 'fsPaths'"
					v-model="form.fsPaths.value"
					:placeholder="t('e.g. {example}', { example: '/mnt/*, h:' })"
					:aria-label="row.label"
					:describedby="shown(row.setting) ? `${uid}-${row.key}` : undefined"
					:invalid="!!shown(row.setting)"
					:disabled="disabled"
				/>
				<template v-else>
					<div
						role="radiogroup"
						:aria-label="row.label"
						class="flex flex-col gap-2"
					>
						<label
							v-for="choice in networkModes"
							:key="choice.value"
							class="inline-flex cursor-pointer items-start gap-2 text-sm text-app-text"
						>
							<input
								v-model="form.network.mode"
								type="radio"
								:name="`${uid}-network`"
								:value="choice.value"
								:disabled="disabled"
								class="mt-0.5 h-4 w-4 flex-none accent-[rgb(var(--app-accent))]"
							>
							<span>{{ choice.label }}</span>
						</label>
					</div>
					<div
						v-if="form.network.mode === 'cards'"
						class="flex flex-col gap-3"
					>
						<div
							v-for="card in cardFields"
							:key="card.key"
							class="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_11rem]"
						>
							<div class="st-field">
								<label
									class="st-label"
									:for="`${uid}-${card.key}`"
								>{{ card.label }}</label>
								<input
									:id="`${uid}-${card.key}`"
									v-model="form.network[card.key].name"
									type="text"
									class="st-ctl font-mono text-[13px]"
									autocomplete="off"
									:list="cards.length ? `${uid}-cards` : undefined"
									:placeholder="t('Not measured')"
									:aria-invalid="!!shown(row.setting)"
									:aria-describedby="shown(row.setting) ? `${uid}-${row.key}` : undefined"
									:disabled="disabled"
								>
							</div>
							<div class="st-field">
								<label
									class="st-label"
									:for="`${uid}-${card.key}-mbps`"
								>{{ t('Speed in Mbit/s') }}</label>
								<input
									:id="`${uid}-${card.key}-mbps`"
									v-model="form.network[card.key].mbps"
									type="text"
									inputmode="numeric"
									class="st-ctl"
									autocomplete="off"
									:placeholder="t('Automatic')"
									:aria-invalid="!!shown(row.setting)"
									:aria-describedby="shown(row.setting) ? `${uid}-${row.key}` : undefined"
									:disabled="disabled"
								>
							</div>
						</div>
						<datalist
							v-if="cards.length"
							:id="`${uid}-cards`"
						>
							<option
								v-for="c in cards"
								:key="c.name"
								:value="c.name"
							>
								{{ cardLine(c) }}
							</option>
						</datalist>
						<div
							v-if="cards.length"
							class="text-xs text-app-text-3"
						>
							<p>{{ t('Network cards of this device:') }}</p>
							<ul class="mt-1 flex flex-col gap-0.5">
								<li
									v-for="c in cards"
									:key="c.name"
									class="break-words font-mono"
								>
									{{ cardLine(c) }}
								</li>
							</ul>
						</div>
						<p
							v-else
							class="text-xs text-app-text-3"
						>
							{{ t('The names must be the same on every device. A device without such a card keeps what its rport.conf sets and shows a problem.') }}
						</p>
					</div>
				</template>
				<p
					v-if="shown(row.setting)"
					:id="`${uid}-${row.key}`"
					class="st-error"
				>
					{{ shown(row.setting) }}
				</p>
			</div>
		</div>
	</div>
</template>

<script setup lang="ts">
import ChipInput from '~/components/deviceGroups/ChipInput.vue';
import {
	cardLine, DEFAULT_FS_TYPES, formProblems, MAX_INTERVAL_S, MIN_INTERVAL_S, settingName,
	type NetworkCard, type NetworkMode, type SettingName, type SettingsForm,
} from '~/utils/deviceProfiles';
import { t } from '~/utils/i18n';

withDefaults(defineProps<{ cards?: NetworkCard[]; disabled?: boolean }>(), { cards: () => [], disabled: false });
const form = defineModel<SettingsForm>({ required: true });

const uid = useId();
const problems = computed(() => formProblems(form.value));
const shown = (s: SettingName) => problems.value[s] ?? '';

const rows = computed<{ key: keyof SettingsForm; setting: SettingName; label: string; help: string }[]>(() => [
	{ key: 'enabled', setting: 'monitoring.enabled', label: settingName('monitoring.enabled'), help: t('Whether the device measures its CPU, memory, disks and network cards.') },
	{ key: 'interval', setting: 'monitoring.interval_s', label: settingName('monitoring.interval_s'), help: t('From {min} to {max} seconds.', { min: MIN_INTERVAL_S, max: MAX_INTERVAL_S }) },
	{ key: 'fsTypes', setting: 'monitoring.fs_type_include', label: settingName('monitoring.fs_type_include'), help: t('Only drives and mount points with these file systems are measured.') },
	{ key: 'fsPaths', setting: 'monitoring.fs_path_exclude', label: settingName('monitoring.fs_path_exclude'), help: t('Not measured, even with one of the file systems above. * stands for any characters.') },
	{ key: 'network', setting: 'monitoring.network', label: settingName('monitoring.network'), help: t('The cards whose traffic is measured: at most one as LAN and one as WAN.') },
]);
const onOff = computed(() => [{ value: true, label: t('On') }, { value: false, label: t('Off') }]);
const networkModes = computed<{ value: NetworkMode; label: string }[]>(() => [
	{ value: 'auto', label: t('The card with the default route, whatever its name is on the device') },
	{ value: 'cards', label: t('These cards') },
	{ value: 'off', label: t('No card') },
]);
const cardFields = computed<{ key: 'lan' | 'wan'; label: string }[]>(() => [
	{ key: 'lan', label: t('LAN card') },
	{ key: 'wan', label: t('WAN card') },
]);
</script>
