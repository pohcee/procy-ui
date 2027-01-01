<template>
	<!-- Expanded row of the device list: the details that don't earn a column. -->
	<dl class="grid gap-x-8 gap-y-3 py-1 text-[13px] sm:grid-cols-2 xl:grid-cols-4">
		<div class="min-w-0">
			<dt class="text-xs font-medium text-app-text-3">
				{{ t('Device ID') }}
			</dt>
			<dd class="mt-0.5 flex min-w-0 items-center gap-1">
				<span class="truncate font-mono text-app-text-2">{{ client.id }}</span>
				<button
					type="button"
					class="inline-flex h-7 w-7 flex-none items-center justify-center rounded-md text-app-text-3 hover:bg-app-hover hover:text-app-text"
					:aria-label="t('Copy the ID of {device}', { device: client.name || client.id })"
					:title="t('Copy ID')"
					@click="emit('copy-id')"
				>
					<Copy
						class="h-3.5 w-3.5"
						aria-hidden="true"
					/>
				</button>
			</dd>
		</div>
		<div
			v-for="item in facts"
			:key="item.label"
			class="min-w-0"
		>
			<dt class="text-xs font-medium text-app-text-3">
				{{ item.label }}
			</dt>
			<dd
				:class="['mt-0.5 truncate', item.mono ? 'font-mono' : '', item.tone ?? 'text-app-text-2']"
				:title="item.title"
			>
				{{ item.value }}
			</dd>
		</div>
		<div class="min-w-0 sm:col-span-2">
			<dt class="text-xs font-medium text-app-text-3">
				{{ t('Groups') }}
			</dt>
			<dd class="mt-1 flex flex-wrap gap-1.5">
				<button
					v-for="g in client.groups ?? []"
					:key="g"
					type="button"
					:aria-label="t('Show group {group}', { group: g })"
					class="max-w-full truncate rounded-md bg-app-chip px-2 py-[3px] font-mono text-xs font-medium text-app-text-2 hover:text-app-link"
					@click="emit('group', g)"
				>
					{{ g }}
				</button>
				<span
					v-if="!client.groups?.length"
					class="text-app-text-4"
				>{{ t('None') }}</span>
			</dd>
		</div>
		<div class="min-w-0 sm:col-span-2">
			<dt class="text-xs font-medium text-app-text-3">
				{{ t('Tags and labels') }}
			</dt>
			<dd class="mt-1 flex flex-wrap gap-1.5">
				<button
					v-for="tag in client.tags ?? []"
					:key="tag"
					type="button"
					:aria-label="t('Show devices tagged {tag}', { tag })"
					class="max-w-full truncate rounded border border-app-border-strong px-1.5 text-xs text-app-text-2 hover:text-app-link"
					@click="emit('tag', tag)"
				>
					{{ tag }}
				</button>
				<span
					v-for="(value, key) in client.labels ?? {}"
					:key="key"
					class="max-w-full truncate rounded bg-app-muted px-1.5 font-mono text-xs text-app-text-2"
				>{{ key }}={{ value }}</span>
				<span
					v-if="!client.tags?.length && !Object.keys(client.labels ?? {}).length"
					class="text-app-text-4"
				>{{ t('None') }}</span>
			</dd>
		</div>
	</dl>
</template>

<script setup lang="ts">
import { intlLocale, t, tn } from '~/utils/i18n';
import { Copy } from 'lucide-vue-next';
import { relativeTime } from '~/components/device/deviceHelpers';
import { isOutdated } from '~/utils/deviceList';
import { outlookDetails, stateLabel, type DirectOutlook } from '~/utils/direct';
import type { Client } from '~/types';

const props = defineProps<{
	client: Client;
	/** Newest client version: the fleet's or the published one. */
	newest: string;
	/** What to expect of its direct connections, where it uses them. */
	direct?: DirectOutlook;
}>();
const emit = defineEmits<{
	(e: 'copy-id'): void;
	(e: 'group' | 'tag', value: string): void;
}>();

interface Fact { label: string; value: string; mono?: boolean; tone?: string; title?: string }

function formatMemory(bytes?: number): string {
	if (!bytes) return '';
	const gib = bytes / 1024 ** 3;
	// i18n-ignore -- units
	return gib >= 1 ? `${gib.toFixed(gib >= 10 ? 0 : 1)} GiB` : `${Math.round(bytes / 1024 ** 2)} MiB`;
}

const facts = computed<Fact[]>(() => {
	const c = props.client;
	const outdated = isOutdated(c.version, props.newest);
	const hardware = [
		c.os_arch,
		c.num_cpus ? tn('{n} CPU', '{n} CPUs', c.num_cpus) : '',
		formatMemory(c.mem_total),
	].filter(Boolean).join(' · ');
	const updates = c.updates_status;
	const list: Fact[] = [
		{
			label: t('Client version'),
			value: c.version ? (outdated ? t('{version} (newest is {newest})', { version: c.version, newest: props.newest }) : c.version) : t('Unknown'),
			mono: !!c.version,
			tone: outdated ? 'font-medium text-app-warn' : undefined,
		},
		{ label: t('Hostname'), value: c.hostname || '—', mono: !!c.hostname },
		{ label: t('Operating system'), value: c.os_full_name || c.os || '—' },
		{ label: t('Architecture / hardware'), value: hardware || '—' },
		{ label: t('IP addresses'), value: c.ipv4?.length ? c.ipv4.join(', ') : '—', mono: !!c.ipv4?.length },
		{ label: t('Connected from'), value: c.address || '—', mono: !!c.address, title: t('Public address of the client connection') },
		{
			label: t('Updates'),
			value: updates
				? (updates.reboot_pending
						? t('{pending} pending, {security} security, reboot pending', { pending: updates.updates_available ?? 0, security: updates.security_updates_available ?? 0 })
						: t('{pending} pending, {security} security', { pending: updates.updates_available ?? 0, security: updates.security_updates_available ?? 0 }))
				: t('Not reported'),
			tone: updates?.security_updates_available ? 'font-medium text-app-warn' : undefined,
		},
	];
	if (c.last_heartbeat_at) list.push({ label: t('Last heartbeat'), value: relativeTime(c.last_heartbeat_at), title: new Date(c.last_heartbeat_at).toLocaleString(intlLocale()) });
	if (props.direct) list.push({ label: t('Direct connections'), value: stateLabel(props.direct.state), title: outlookDetails(props.direct, relativeTime).join(' ') || undefined });
	if (c.timezone) list.push({ label: t('Timezone'), value: c.timezone });
	return list;
});
</script>
