<template>
	<SettingsLayout
		:heading="t('Server info')"
		:description="t('How this Procy server is configured, and which versions are running.')"
	>
		<template #actions>
			<AppButton
				variant="secondary"
				:disabled="pending"
				@click="() => refresh()"
			>
				<RotateCw
					:class="['h-4 w-4', { 'animate-spin': pending }]"
					aria-hidden="true"
				/>
				{{ t('Reload') }}
			</AppButton>
		</template>

		<AppCard
			flush
			:title="t('Server API')"
		>
			<dl class="divide-y divide-app-border-subtle">
				<div
					v-for="row in serverRows"
					:key="row.label"
					class="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[minmax(0,240px)_minmax(0,1fr)] sm:gap-4"
				>
					<dt class="text-[13px] font-medium text-app-text-3 sm:text-sm">
						{{ row.label }}
					</dt>
					<dd class="min-w-0 text-sm text-app-text">
						<span
							v-if="row.kind === 'status'"
							:class="['inline-flex items-center gap-2', row.on ? 'text-app-ok' : 'text-app-text-2']"
						>
							<span
								aria-hidden="true"
								:class="['h-2 w-2 rounded-full', row.on ? 'bg-[#22C55E]' : 'bg-app-text-4']"
							/>
							{{ row.value }}
						</span>
						<span
							v-else-if="row.kind === 'chip'"
							class="st-chip"
						>{{ row.value }}</span>
						<span
							v-else
							:class="[row.kind === 'mono' ? 'break-all font-mono text-[13px]' : '']"
						>{{ row.value }}</span>
					</dd>
				</div>
			</dl>
		</AppCard>

		<AppCard
			flush
			:title="t('Frontend')"
		>
			<dl class="divide-y divide-app-border-subtle">
				<div class="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[minmax(0,240px)_minmax(0,1fr)] sm:gap-4">
					<dt class="text-[13px] font-medium text-app-text-3 sm:text-sm">
						{{ t('Version') }}
					</dt>
					<dd class="break-all font-mono text-[13px] text-app-text">
						procy-ui-{{ appVersion }}
					</dd>
				</div>
				<div class="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[minmax(0,240px)_minmax(0,1fr)] sm:gap-4">
					<dt class="text-[13px] font-medium text-app-text-3 sm:text-sm">
						VNC® Viewer
					</dt>
					<dd class="text-sm">
						<a
							href="https://www.realvnc.com/en/connect/download/viewer/"
							rel="noopener noreferrer"
							target="_blank"
							class="inline-flex items-center gap-1 text-app-link underline-offset-2 hover:underline"
						>
							{{ t('Download the latest version') }}
							<ExternalLink
								class="h-3.5 w-3.5"
								aria-hidden="true"
							/>
							<span class="sr-only">{{ t('(opens in a new tab)') }}</span>
						</a>
					</dd>
				</div>
			</dl>
		</AppCard>
	</SettingsLayout>
</template>

<script setup lang="ts">
import { ExternalLink, RotateCw } from 'lucide-vue-next';
import type { Status } from '~/types';
import { language, t, tc } from '~/utils/i18n';

const { $api } = useNuxtApp();
const config = useRuntimeConfig();
const appVersion = config.public.appVersion;

const serverStatus = ref<Status | null>(null);
const { data: status, pending, refresh } = await $api.status.show();

serverStatus.value = status.value?.data as Status;

watch(status, (value) => {
	serverStatus.value = value?.data as Status;
});

type InfoRow = { label: string; value: string | number; kind?: 'text' | 'mono' | 'chip' | 'status'; on?: boolean };
const serverRows = computed<InfoRow[]>(() => {
	const s = serverStatus.value;
	const show = (value: unknown) => (value === undefined || value === null || value === '' ? '—' : String(value));
	// The server's own names for them
	const named = (value?: string) => (language() === 'en' ? undefined : { 'Read Only': t('Read only'), 'Read Write': t('Read and write'), 'Static Credentials': t('Static credentials') }[value ?? '']) ?? show(value);
	return [
		{ label: t('Clients auth mode'), value: named(s?.clients_auth_mode), kind: 'chip' },
		{ label: t('Clients auth source'), value: named(s?.clients_auth_source) },
		{ label: t('Clients connected'), value: show(s?.clients_connected) },
		{ label: t('Clients disconnected'), value: show(s?.clients_disconnected) },
		{ label: t('Users auth source'), value: named(s?.users_auth_source), kind: 'chip' },
		{ label: t('Two-factor authentication'), value: s?.two_fa_enabled ? tc('two-factor', 'Enabled') : tc('two-factor', 'Disabled'), kind: 'status', on: !!s?.two_fa_enabled },
		{ label: t('Two-factor delivery method'), value: show(s?.two_fa_delivery_method) },
		{ label: t('Fingerprint'), value: show(s?.fingerprint), kind: 'mono' },
		{ label: t('Version'), value: show(s?.version), kind: 'mono' },
	];
});
</script>
