<!--
	Choosing user groups (existing ones) for a device group. Nothing chosen: administrators only. Names that are no
	user group (any more) stay listed so they can be removed.
-->
<template>
	<fieldset class="flex flex-col gap-2">
		<legend class="st-label mb-2">
			{{ legend ?? t('Who can reach these devices') }}
		</legend>
		<p
			v-if="loading && !names.length"
			class="text-[13px] text-app-text-3"
		>
			{{ t('Loading user groups…') }}
		</p>
		<div
			v-else
			class="flex flex-wrap gap-2"
		>
			<label
				v-for="name in all"
				:key="name"
				:class="[
					'inline-flex min-h-10 cursor-pointer select-none items-center gap-2 rounded-[10px] border px-3 text-sm transition-colors',
					chosen.has(name) ? 'border-app-accent bg-app-blue-bg/60 text-app-text' : 'border-app-border-strong bg-app-surface-2 text-app-text-2 hover:bg-app-hover',
					disabled ? 'pointer-events-none opacity-60' : '',
				]"
			>
				<input
					type="checkbox"
					class="st-check"
					:checked="chosen.has(name)"
					:disabled="disabled"
					@change="toggle(name)"
				>
				{{ name }}
				<span
					v-if="!names.includes(name)"
					class="text-xs text-app-text-4"
				>{{ t('(no such user group)') }}</span>
			</label>
			<p
				v-if="!all.length"
				class="text-[13px] text-app-text-3"
			>
				{{ t('No user groups yet.') }}
				<AppRich :text="t('{create}.')">
					<template #create>
						<NuxtLink
							to="/user-groups/edit"
							class="text-app-link hover:underline"
						>{{ t('Create one') }}</NuxtLink>
					</template>
				</AppRich>
			</p>
		</div>
		<p
			class="st-help"
			aria-live="polite"
		>
			<template v-if="!modelValue.length">
				<strong class="font-medium text-app-text-2">{{ t('Administrators only.') }}</strong> {{ t('Choose user groups to let their members reach these devices.') }}
			</template>
			<template v-else>
				{{ tn('Members of this group can reach the devices; their permissions say what they can do there. Administrators always can.', 'Members of these groups can reach the devices; their permissions say what they can do there. Administrators always can.', modelValue.length) }}
			</template>
		</p>
	</fieldset>
</template>

<script setup lang="ts">
import AppRich from '~/components/app/AppRich.vue';
import { t, tn } from '~/utils/i18n';

const props = withDefaults(defineProps<{
	modelValue: string[];
	/** Existing user groups (without Administrators). */
	names: string[];
	loading?: boolean;
	disabled?: boolean;
	legend?: string;
}>(), { loading: false, disabled: false, legend: undefined });
const emit = defineEmits<{ (e: 'update:modelValue', value: string[]): void }>();

const chosen = computed(() => new Set(props.modelValue));
const all = computed(() => [...props.names, ...props.modelValue.filter(n => !props.names.includes(n))]);
const toggle = (name: string) => {
	emit('update:modelValue', chosen.value.has(name) ? props.modelValue.filter(n => n !== name) : [...props.modelValue, name]);
};
</script>
