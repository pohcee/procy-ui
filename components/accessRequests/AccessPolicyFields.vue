<!--
	The "Access requests" section of the client group editor (administrators): whether people who aren't administrators
	need an approved request to use the group's devices, who approves besides the administrators, the longest approval,
	and (on a server that has them) whether approvals allow a recorded terminal only.
-->
<template>
	<fieldset class="flex flex-col gap-3 border-t border-app-border pt-4">
		<legend class="st-group-title pb-1">
			Access requests
		</legend>
		<div class="flex items-start justify-between gap-4">
			<div class="min-w-0">
				<p
					:id="`${uid}-label`"
					class="text-sm font-medium text-app-text"
				>
					People who aren’t administrators need an approved request to use these devices
				</p>
				<p
					:id="`${uid}-help`"
					class="mt-0.5 text-[13px] text-app-text-3"
				>
					They ask for a time, and an approver allows it. Open sessions end when the approval ends.
					Administrators keep their access.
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
				>Who approves</label>
				<select
					:id="`${uid}-approvers`"
					v-model="approverGroup"
					class="st-ctl"
					:disabled="disabled"
				>
					<option value="">
						Administrators only
					</option>
					<option
						v-for="g in groupNames"
						:key="g"
						:value="g"
					>
						Administrators and {{ g }}
					</option>
				</select>
				<span class="st-help">Nobody approves their own request.</span>
			</div>
			<div class="st-field">
				<span
					:id="`${uid}-max-label`"
					class="st-label"
				>Longest approval</span>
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
						aria-label="Hours"
						:disabled="disabled"
						@input="setHours(($event.target as HTMLInputElement).value)"
					>
					<span class="text-sm text-app-text-3">h</span>
					<input
						:id="`${uid}-minutes`"
						:value="minutes"
						class="st-ctl w-24"
						type="number"
						min="0"
						max="59"
						inputmode="numeric"
						aria-label="Minutes"
						:disabled="disabled"
						@input="setMinutes(($event.target as HTMLInputElement).value)"
					>
					<span class="text-sm text-app-text-3">min</span>
				</div>
				<span
					:class="['st-help', maxProblem ? 'text-app-danger' : '']"
					:role="maxProblem ? 'alert' : undefined"
				>{{ maxProblem || `From ${MIN_MINUTES} minutes to a week. People ask for this long or less.` }}</span>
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
					>Recorded terminal only</label>
					<p
						:id="`${uid}-recorded-help`"
						class="mt-0.5 text-[13px] text-app-text-3"
					>
						Approvals allow a terminal in the browser and nothing else, always recorded. {{ RECORDED_TERMINAL_LIMITS }}
						Administrators keep their access.
					</p>
				</div>
			</div>
		</template>
	</fieldset>
</template>

<script setup lang="ts">
import { MAX_POLICY_MINUTES, MIN_MINUTES, RECORDED_TERMINAL_LIMITS, durationProblem, joinMinutes, splitMinutes } from '~/utils/accessRequests';

/** recordedAvailable: the server takes recorded_terminal_only (its capability). */
defineProps<{ groupNames: string[]; disabled?: boolean; recordedAvailable?: boolean }>();
const on = defineModel<boolean>('on', { required: true });
const approverGroup = defineModel<string>('approverGroup', { required: true });
const maxMinutes = defineModel<number>('maxMinutes', { required: true });
const recordedOnly = defineModel<boolean>('recordedOnly', { default: false });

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
