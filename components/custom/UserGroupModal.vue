<template>
	<SettingsDialog
		v-model="isOpen"
		:title="isEditing ? t('Edit user group') : t('New user group')"
		:submit-text="isEditing ? t('Update') : t('Create')"
		:submit-disabled="!name || isSaving"
		@submit="save"
	>
		<div class="st-field">
			<label
				class="st-label"
				for="userGroupName"
			>{{ t('Group name') }}</label>
			<input
				id="userGroupName"
				v-model="name"
				class="st-ctl"
				type="text"
				:disabled="isEditing"
				autocomplete="off"
				required
			>
		</div>
		<fieldset class="flex flex-col gap-2">
			<legend class="st-label mb-2">
				{{ t('Permissions') }}
			</legend>
			<div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
				<label
					v-for="permission in permissionKeys"
					:key="permission"
					:class="[
						'flex min-h-[44px] cursor-pointer select-none items-center gap-2.5 rounded-[10px] border px-3 text-sm first-letter:uppercase transition-colors',
						permissions[permission]
							? 'border-app-accent bg-app-blue-bg/60 text-app-text'
							: 'border-app-border-strong bg-app-surface-2 text-app-text-2 hover:bg-app-hover',
					]"
				>
					<input
						v-model="permissions[permission]"
						type="checkbox"
						class="st-check"
					>
					{{ permissionLabel(permission) }}
				</label>
			</div>
			<p class="st-help">
				{{ t('On conflicting permissions, authorization wins over the denial.') }}
			</p>
		</fieldset>
	</SettingsDialog>
</template>

<script setup lang="ts">
import type { Permissions, UserGroup } from '~/types';
import { t, tc } from '~/utils/i18n';

const emit = defineEmits(['saved']);

const { $api } = useNuxtApp();
const snackbar = useSnackbar();

const { sessionRecording } = useCapabilities();
// `recordings` only where the server records terminals: an older server doesn't know it.
const permissionKeys = computed<(keyof Permissions)[]>(() => [
	'commands', 'monitoring', 'scheduler', 'tunnels', 'uploads', 'vault', 'auditlog',
	...(sessionRecording.value ? ['recordings' as const] : []),
]);

/** The checkbox of a permission; the others show their name (the first letter capitalized by CSS). */
const permissionLabel = (key: keyof Permissions): string => ({
	commands: t('Run commands and scripts'),
	recordings: t('View recordings'),
	monitoring: tc('permission', 'monitoring'),
	scheduler: tc('permission', 'scheduler'),
	tunnels: tc('permission', 'tunnels'),
	uploads: tc('permission', 'uploads'),
	vault: tc('permission', 'vault'),
	auditlog: tc('permission', 'auditlog'),
} as Partial<Record<keyof Permissions, string>>)[key] ?? key;

const isOpen = ref(false);
const isSaving = ref(false);
const isEditing = ref(false);

const name = ref('');
const permissions = reactive<Permissions>({
	commands: false,
	monitoring: false,
	scheduler: false,
	tunnels: false,
	uploads: false,
	vault: false,
	auditlog: false,
	recordings: false,
});

const reset = () => {
	name.value = '';
	permissionKeys.value.forEach((key) => {
		permissions[key] = false;
	});
};

const openForCreate = () => {
	reset();
	isEditing.value = false;
	isOpen.value = true;
};

const openForEdit = (group: UserGroup) => {
	reset();
	isEditing.value = true;
	name.value = group.name;
	permissionKeys.value.forEach((key) => {
		permissions[key] = !!group.permissions?.[key];
	});
	isOpen.value = true;
};

const close = () => {
	isOpen.value = false;
};

const save = async () => {
	if (!name.value) return;
	isSaving.value = true;
	try {
		const chosen = Object.fromEntries(permissionKeys.value.map(key => [key, !!permissions[key]])) as unknown as Permissions;
		await $api.userGroups.save(name.value, { permissions: chosen });
		snackbar.add({ type: 'success', text: isEditing.value ? t('User group updated') : t('User group created') });
		emit('saved');
		close();
	}
	catch {
		snackbar.add({ type: 'error', text: t('Failed to save user group') });
	}
	finally {
		isSaving.value = false;
	}
};

defineExpose({ openForCreate, openForEdit });
</script>
