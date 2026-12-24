<!--
	The "Access requests" section of the client group editor (administrators): whether people who aren't administrators
	need an approved request to use the group's devices, who approves besides the administrators, the longest approval,
	and (on a server that has them) whether approvals allow recorded sessions only: a recorded terminal, a recorded remote
	desktop, or both (only a recorded terminal on a server of the last release).
-->
<template>
	<fieldset class="flex flex-col gap-3 border-t border-app-border pt-4">
		<legend class="st-group-title pb-1">
			{{ t('Access requests') }}
		</legend>
		<div class="flex items-start justify-between gap-4">
			<div class="min-w-0">
				<p
					:id="`${uid}-label`"
					class="text-sm font-medium text-app-text"
				>
					{{ t('People who aren’t administrators need an approved request to use these devices') }}
				</p>
				<p
					:id="`${uid}-help`"
					class="mt-0.5 text-[13px] text-app-text-3"
				>
					{{ t('They ask for a time, and an approver allows it. Open sessions end when the approval ends.') }}
					{{ t('Administrators keep their access.') }}
				</p>
			</div>
			<button
				type="button"
				role="switch"
				:aria-checked="on"
				:aria-labelledby="`${uid}-label`"
				:aria-describedby="`${uid}-help`"
				:disabled="disabled"
				:class="[
					'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent disabled:cursor-not-allowed disabled:opacity-50',
					on ? 'bg-app-accent' : 'bg-app-border-strong',
				]"
				@click="on = !on"
			>
				<span
					:class="['inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform', on ? 'translate-x-[22px]' : 'translate-x-0.5']"
					aria-hidden="true"
				/>
			</button>
		</div>

		<template v-if="on">
			<div class="st-field">
				<label
					class="st-label"
					:for="`${uid}-approvers`"
				>{{ t('Who approves') }}</label>
				<select
					:id="`${uid}-approvers`"
					v-model="approverGroup"
					class="st-ctl"
					:disabled="disabled"
				>
					<option value="">
						{{ t('Administrators only') }}
					</option>
					<option
						v-for="g in groupNames"
						:key="g"
						:value="g"
					>
						{{ t('Administrators and {group}', { group: g }) }}
					</option>
				</select>
				<span class="st-help">{{ t('Nobody approves their own request.') }}</span>
			</div>
			<div class="st-field">
				<span
					:id="`${uid}-max-label`"
					class="st-label"
				>{{ t('Longest approval') }}</span>
				<div
					class="flex items-center gap-2"
					role="group"
					:aria-labelledby="`${uid}-max-label`"
				>
					<input
						:id="`${uid}-hours`"
						:value="hours"
						class="st-ctl w-24"
						type="number"
						min="0"
						:max="MAX_POLICY_MINUTES / 60"
						inputmode="numeric"
						:aria-label="t('Hours')"
						:disabled="disabled"
						@input="setHours(($event.target as HTMLInputElement).value)"
					>
					<span class="text-sm text-app-text-3">{{ tc('hours, after a number', 'h') }}</span>
					<input
						:id="`${uid}-minutes`"
						:value="minutes"
						class="st-ctl w-24"
						type="number"
						min="0"
						max="59"
						inputmode="numeric"
						:aria-label="t('Minutes')"
						:disabled="disabled"
						@input="setMinutes(($event.target as HTMLInputElement).value)"
					>
					<span class="text-sm text-app-text-3">{{ tc('minutes, after a number', 'min') }}</span>
				</div>
				<span
					:class="['st-help', maxProblem ? 'text-app-danger' : '']"
					:role="maxProblem ? 'alert' : undefined"
				>{{ maxProblem || t('From {n} minutes to a week. People ask for this long or less.', { n: MIN_MINUTES }) }}</span>
			</div>
			<div
				v-if="recordedAvailable"
				class="flex items-start gap-2"
			>
				<input
					:id="`${uid}-recorded`"
					v-model="recordedOnly"
					type="checkbox"
					class="mt-1"
					:aria-describedby="`${uid}-recorded-help`"
					:disabled="disabled"
				>
				<div class="min-w-0">
					<label
						:for="`${uid}-recorded`"
						class="text-sm font-medium text-app-text"
					>{{ desktopAvailable ? t('Recorded sessions only') : t('Recorded terminal only') }}</label>
					<p
						:id="`${uid}-recorded-help`"
						class="mt-0.5 text-[13px] text-app-text-3"
					>
						<template v-if="desktopAvailable">
							{{ t('Approvals allow only what you choose below, on this website, always recorded, and nothing else.') }}
							{{ recordedSessionLimits() }}
						</template>
						<template v-else>
							{{ t('Approvals allow a terminal in the browser and nothing else, always recorded.') }} {{ recordedTerminalLimits() }}
						</template>
						{{ t('Administrators keep their access.') }}
					</p>
					<div
						v-if="desktopAvailable && recordedOnly"
						role="radiogroup"
						:aria-label="t('Which recorded sessions')"
						class="mt-2 flex flex-col gap-1"
					>
						<label
							v-for="k in RECORDED_KINDS"
							:key="k"
							:class="['flex min-h-[44px] items-start gap-3 py-1', unavailable(k) ? 'cursor-not-allowed' : 'cursor-pointer']"
						>
							<input
								v-model="recordedKind"
								type="radio"
								:name="`${uid}-kind`"
								:value="k"
								class="mt-0.5 h-4 w-4 shrink-0 accent-app-accent"
								:disabled="disabled || !!unavailable(k)"
								:aria-describedby="unavailable(k) ? `${uid}-kind-${k}` : undefined"
							>
							<span class="min-w-0">
								<span :class="['block text-sm', unavailable(k) ? 'text-app-text-3' : 'text-app-text']">{{ policyKindLabel(k) }}</span>
								<span
									v-if="unavailable(k)"
									:id="`${uid}-kind-${k}`"
									class="block text-[13px] text-app-text-3"
								>{{ unavailable(k) }}</span>
							</span>
						</label>
					</div>
				</div>
			</div>
		</template>
	</fieldset>
</template>

<script setup lang="ts">
import {
	MAX_POLICY_MINUTES, MIN_MINUTES, RECORDED_KINDS, durationProblem, joinMinutes, kindUnavailable, recordedSessionLimits, recordedTerminalLimits,
	splitMinutes, type KindChoice, type RecordedKind,
} from '~/utils/accessRequests';
import { t, tc } from '~/utils/i18n';

/**
 * recordedAvailable: the server takes recorded_terminal_only (its capability); desktopAvailable: also recorded_kind.
 * kindChoices: which kinds can be chosen now (null: unknown, the server decides).
 */
const props = defineProps<{ groupNames: string[]; disabled?: boolean; recordedAvailable?: boolean; desktopAvailable?: boolean; kindChoices?: KindChoice[] | null }>();
const on = defineModel<boolean>('on', { required: true });
const approverGroup = defineModel<string>('approverGroup', { required: true });
const maxMinutes = defineModel<number>('maxMinutes', { required: true });
const recordedOnly = defineModel<boolean>('recordedOnly', { default: false });
const recordedKind = defineModel<RecordedKind>('recordedKind', { default: 'recorded_terminal' });

const policyKindLabel = (k: RecordedKind): string => ({
	recorded_terminal: () => t('A recorded terminal in the browser'),
	recorded_desktop: () => t('A recorded remote desktop on the website'),
	recorded_session: () => tc('a recorded terminal and a recorded remote desktop', 'Both'),
}[k])();
/** Why a kind can't be chosen now; the kind the group has stays shown as chosen. */
const unavailable = (k: RecordedKind) => (k === recordedKind.value ? '' : kindUnavailable(props.kindChoices ?? null, k));

const uid = useId();
const hours = computed(() => splitMinutes(maxMinutes.value).hours);
const minutes = computed(() => splitMinutes(maxMinutes.value).minutes);
const setHours = (v: string) => {
	maxMinutes.value = joinMinutes(v, minutes.value);
};
const setMinutes = (v: string) => {
	maxMinutes.value = joinMinutes(hours.value, v);
};
const maxProblem = computed(() => durationProblem(maxMinutes.value, MAX_POLICY_MINUTES));
</script>
