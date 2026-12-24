<template>
	<SessionCard
		alert
		:title="t('The identity of {name} has changed', { name: deviceName })"
		:text="desktop
			? t('No password was sent. Windows renews the certificate of its remote desktop from time to time, and a reinstalled machine has a new one. Otherwise something else may be answering in its place.')
			: t('No password was sent. This is expected after the machine was reinstalled or its SSH keys were replaced. Otherwise something else may be answering in its place.')"
	>
		<dl class="mt-4 flex flex-col gap-3 text-[13px]">
			<div>
				<dt class="font-medium text-app-text-3">
					{{ t('Before') }}
				</dt>
				<dd class="mt-0.5 break-all font-mono text-app-text">
					{{ oldFingerprint }}
				</dd>
			</div>
			<div>
				<dt class="font-medium text-app-text-3">
					{{ t('Now') }}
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
			{{ t('Ask someone with the Vault permission to connect and accept the new identity.') }}
		</p>
		<div class="mt-5 flex flex-wrap gap-2.5">
			<AppButton
				:variant="canAccept ? 'secondary' : 'primary'"
				@click="emit('cancel')"
			>
				{{ canAccept ? t('Don’t connect') : t('Close') }}
			</AppButton>
			<AppButton
				v-if="canAccept"
				class="flex-1"
				@click="emit('accept')"
			>
				{{ t('Accept the new identity') }}
			</AppButton>
		</div>
	</SessionCard>
</template>

<script setup lang="ts">
import SessionCard from '~/components/session/SessionCard.vue';
import { t } from '~/utils/i18n';

defineProps<{ deviceName: string; oldFingerprint: string; newFingerprint: string; canAccept: boolean; desktop?: boolean }>();
const emit = defineEmits<{ (e: 'accept' | 'cancel'): void }>();
</script>
