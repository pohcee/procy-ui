<!-- Asks before a running session puts the user's public key on the device. -->
<template>
	<SessionDialog
		:title="t('Add my key to {name}?', { name: deviceName })"
		@cancel="emit('cancel')"
	>
		<p v-if="!keys">
			{{ t('Loading your SSH keys…') }}
		</p>
		<p
			v-else-if="failed"
			role="alert"
		>
			{{ t('Your SSH keys couldn’t be loaded. Try again in a moment.') }}
		</p>
		<p v-else-if="!key">
			{{ t('You have no SSH key yet. Add one in your profile, then come back here.') }}
		</p>
		<template v-else>
			<p>
				<AppRich :text="t('This adds the public half of your key to {file} of {user}, so that you can sign in with it next time.')">
					<template #file>
						<span class="font-mono text-[13px] text-app-text">~/.ssh/authorized_keys</span>
					</template>
					<template #user>
						<span class="font-mono text-[13px] text-app-text">{{ username }}</span>
					</template>
				</AppRich>
			</p>
			<ThemedSelect
				v-if="keys.length > 1"
				id="add-key"
				v-model="chosen"
				:label="t('SSH key')"
				:options="keys.map(k => ({ value: k.id, label: k.name }))"
			/>
			<p class="break-all">
				<template v-if="keys.length === 1">
					<span class="font-medium text-app-text">{{ key.name }}</span> ·
				</template>
				<span class="font-mono text-[13px]">{{ key.fingerprint }}</span>
			</p>
		</template>
		<template #ok>
			<a
				v-if="keys && !key && !failed"
				href="/profile#ssh-keys"
				target="_blank"
				rel="noopener"
				class="inline-flex h-11 items-center justify-center rounded-[10px] bg-app-accent px-4 text-sm font-semibold text-white hover:bg-app-accent-hover"
				@click="emit('cancel')"
			>{{ t('Open my profile') }}</a>
			<AppButton
				v-else
				:disabled="!key"
				@click="key && emit('add', key.id)"
			>
				{{ t('Add key') }}
			</AppButton>
		</template>
	</SessionDialog>
</template>

<script setup lang="ts">
import AppRich from '~/components/app/AppRich.vue';
import ThemedSelect from '~/components/custom/ThemedSelect.vue';
import SessionDialog from '~/components/session/SessionDialog.vue';
import type { SshKey } from '~/types';
import { t } from '~/utils/i18n';

/** `keys`: null while they load, the default first. */
const props = defineProps<{ deviceName: string; username: string; keys: SshKey[] | null; failed: boolean }>();
const emit = defineEmits<{
	(e: 'add', keyId: number): void;
	(e: 'cancel'): void;
}>();

const chosen = ref<number>();
watch(() => props.keys, (keys) => {
	if (!keys?.some(k => k.id === chosen.value)) chosen.value = keys?.[0]?.id;
}, { immediate: true });
const key = computed(() => props.keys?.find(k => k.id === chosen.value));
</script>
