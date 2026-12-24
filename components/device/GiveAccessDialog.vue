<!--
	"Give access": choose the user groups on the device's own list (POST /clients/{id}/acl replaces it). Each group says
	if its people already reach the device through a device group. Administrators are always allowed and not listed.
-->
<template>
	<SettingsDialog
		:model-value="modelValue"
		:title="`Give access to ${deviceName}`"
		submit-text="Save"
		:submit-disabled="saving || !changed"
		@update:model-value="emit('update:modelValue', $event)"
		@submit="emit('save', [...chosen])"
	>
		<p class="text-[13px] text-app-text-2">
			People in the user groups you choose can reach this device. What they can do there is set by each group’s permissions.
			Administrators can always reach it.
		</p>
		<div
			v-if="choices.length > 8"
			class="st-field"
		>
			<label
				class="st-label"
				:for="`${uid}-search`"
			>Find a user group</label>
			<input
				:id="`${uid}-search`"
				v-model="query"
				class="st-ctl"
				type="search"
				autocomplete="off"
				placeholder="Name"
			>
		</div>
		<p
			v-if="loadError"
			role="alert"
			class="rounded-lg bg-app-warn-bg px-3 py-2 text-[13px] text-app-warn"
		>
			Couldn’t load the user groups: {{ loadError }}
		</p>
		<p
			v-else-if="loadingGroups"
			class="text-[13px] text-app-text-3"
		>
			Loading user groups…
		</p>
		<p
			v-else-if="!choices.length"
			class="text-[13px] text-app-text-2"
		>
			There are no user groups yet. Make one on the
			<NuxtLink
				:to="USER_GROUPS_PATH"
				class="text-app-link hover:underline"
			>User groups</NuxtLink> page, then give it access here.
		</p>
		<fieldset
			v-else
			class="flex flex-col"
		>
			<legend class="sr-only">
				User groups allowed on this device
			</legend>
			<label
				v-for="c in visible"
				:key="c.name"
				class="flex min-h-11 cursor-pointer items-start gap-3 border-t border-app-border-subtle py-2.5 first:border-t-0"
			>
				<input
					type="checkbox"
					class="mt-0.5 h-4 w-4 flex-none accent-[rgb(var(--app-accent))]"
					:checked="chosen.has(c.name)"
					@change="toggle(c.name)"
				>
				<span class="min-w-0 text-[13px]">
					<span class="font-medium text-app-text">{{ c.name }}</span>
					<span
						v-if="c.missing"
						class="text-app-text-3"
					> (no longer exists)</span>
					<span
						v-if="c.through.length"
						class="block text-xs text-app-text-3"
					>Already reaches it through device group {{ c.through.join(', ') }}</span>
				</span>
			</label>
			<p
				v-if="!visible.length"
				class="py-2 text-[13px] text-app-text-3"
			>
				No user group matches “{{ query }}”.
			</p>
		</fieldset>
	</SettingsDialog>
</template>

<script setup lang="ts">
import SettingsDialog from '~/components/settings/SettingsDialog.vue';
import { apiErrorMessage } from '~/utils/apiError';
import { otherPathsOf, ownListPayload, USER_GROUPS_PATH, type DeviceAccess } from '~/utils/deviceAccess';
import { ADMINISTRATORS } from '~/utils/userGroupAccess';

const props = defineProps<{
	modelValue: boolean;
	deviceName: string;
	ownList: string[];
	access: DeviceAccess | null;
	saving?: boolean;
}>();
const emit = defineEmits<{
	(e: 'update:modelValue', open: boolean): void;
	(e: 'save', names: string[]): void;
}>();

const { $api } = useNuxtApp();
const uid = useId();
const names = ref<string[]>([]);
const loadingGroups = ref(false);
const loadError = ref('');
const chosen = ref(new Set<string>());
const query = ref('');

watch(() => props.modelValue, async (open) => {
	if (!open) return;
	chosen.value = new Set(props.ownList);
	query.value = '';
	loadError.value = '';
	loadingGroups.value = true;
	try {
		names.value = (await $api.userGroups.all()).map(g => g.name);
	}
	catch (e) {
		loadError.value = apiErrorMessage(e);
	}
	finally {
		loadingGroups.value = false;
	}
}, { immediate: true });

const choices = computed(() => {
	const known = new Set(names.value);
	const all = [...new Set([...names.value, ...props.ownList])].filter(n => n !== ADMINISTRATORS);
	return all
		.map(name => ({ name, missing: !known.has(name) && !loadingGroups.value && !loadError.value, through: otherPathsOf(name, props.access) }))
		.sort((a, b) => a.name.localeCompare(b.name));
});
const visible = computed(() => {
	const q = query.value.trim().toLowerCase();
	return q ? choices.value.filter(c => c.name.toLowerCase().includes(q)) : choices.value;
});

const toggle = (name: string) => {
	const next = new Set(chosen.value);
	if (next.has(name)) next.delete(name);
	else next.add(name);
	chosen.value = next;
};

const changed = computed(() => {
	const before = ownListPayload(props.ownList).allowed_user_groups.join('\n');
	return ownListPayload([...chosen.value]).allowed_user_groups.join('\n') !== before;
});
</script>
