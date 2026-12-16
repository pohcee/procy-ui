<template>
	<SessionCard
		alert
		:title="`The identity of ${deviceName} has changed`"
		:text="desktop
			? 'No password was sent. Windows renews the certificate of its remote desktop from time to time, and a reinstalled machine has a new one. Otherwise something else may be answering in its place.'
			: 'No password was sent. This is expected after the machine was reinstalled or its SSH keys were replaced. Otherwise something else may be answering in its place.'"
	>
		<dl class="mt-4 flex flex-col gap-3 text-[13px]">
			<div>
				<dt class="font-medium text-app-text-3">
					Before
				</dt>
				<dd class="mt-0.5 break-all font-mono text-app-text">
					{{ oldFingerprint }}
				</dd>
			</div>
			<div>
				<dt class="font-medium text-app-text-3">
					Now
				</dt>
				<dd class="mt-0.5 break-all font-mono text-app-text">
					{{ newFingerprint }}
				</dd>
			</div>
		</dl>
		<p
			v-if="!canAccept"
			class="mt-4 text-sm text-app-text-2"
		>
			Ask someone with the Vault permission to connect and accept the new identity.
		</p>
		<div class="mt-5 flex flex-wrap gap-2.5">
			<AppButton
				:variant="canAccept ? 'secondary' : 'primary'"
				@click="emit('cancel')"
			>
				{{ canAccept ? 'Don’t connect' : 'Close' }}
			</AppButton>
			<AppButton
				v-if="canAccept"
				class="flex-1"
				@click="emit('accept')"
			>
				Accept the new identity
			</AppButton>
		</div>
	</SessionCard>
</template>

<script setup lang="ts">
import SessionCard from '~/components/session/SessionCard.vue';

defineProps<{ deviceName: string; oldFingerprint: string; newFingerprint: string; canAccept: boolean; desktop?: boolean }>();
const emit = defineEmits<{ (e: 'accept' | 'cancel'): void }>();
</script>
