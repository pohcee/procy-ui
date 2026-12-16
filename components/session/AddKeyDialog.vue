<!-- Asks before a running session puts the user's public key on the device. -->
<template>
	<SessionDialog
		:title="`Add my key to ${deviceName}?`"
		@cancel="emit('cancel')"
	>
		<p v-if="!keys">
			Loading your SSH keys…
		</p>
		<p
			v-else-if="failed"
			role="alert"
		>
			Your SSH keys couldn’t be loaded. Try again in a moment.
		</p>
		<p v-else-if="!key">
			You have no SSH key yet. Add one in your profile, then come back here.
		</p>
		<template v-else>
			<p>
				This adds the public half of your key to <span class="font-mono text-[13px] text-app-text">~/.ssh/authorized_keys</span>
				of <span class="font-mono text-[13px] text-app-text">{{ username }}</span>, so that you can sign in with it next time.
			</p>
			<ThemedSelect
				v-if="keys.length > 1"
				id="add-key"
				v-model="chosen"
				label="SSH key"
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
			>Open my profile</a>
			<AppButton
				v-else
				:disabled="!key"
				@click="key && emit('add', key.id)"
			>
				Add key
			</AppButton>
		</template>
	</SessionDialog>
</template>

<script setup lang="ts">
import ThemedSelect from '~/components/custom/ThemedSelect.vue';
import SessionDialog from '~/components/session/SessionDialog.vue';
import type { SshKey } from '~/types';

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
