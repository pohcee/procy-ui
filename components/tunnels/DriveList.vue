<template>
	<!--
		The Drives choice of the Tunnels page: folders mapped on people's computers, cloud drives on devices, copies
		of devices' folders to cloud storage, and shared storage open on people's computers. A table where there is room for it, cards elsewhere; each row leads to the
		device's tab.
	-->
	<section
		:aria-label="t('Drives')"
		class="@container overflow-hidden rounded-xl border border-app-border bg-app-surface"
	>
		<div class="flex min-h-[60px] flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-app-border px-4 py-3">
			<h2 class="text-[15px] font-semibold text-app-text">
				<SectionToggle id="drives">
					{{ t('Drives') }}
					<span
						v-if="!loading || rows.length"
						class="font-medium text-app-text-3"
					>· {{ rows.length }}</span>
				</SectionToggle>
			</h2>
			<OpSegmented
				v-if="filters.length"
				:model-value="'drives'"
				size="sm"
				:label="t('Kind of tunnel')"
				:options="filters"
				@update:model-value="$emit('update:filter', $event)"
			/>
		</div>
		<p
			v-if="error"
			role="alert"
			class="border-b border-app-border bg-app-danger-bg px-4 py-2.5 text-[13px] text-app-danger [overflow-wrap:anywhere]"
		>
			{{ error }}
		</p>

		<OpEmpty
			v-if="!rows.length && loading"
			loading
			:title="t('Loading drives…')"
		/>
		<OpEmpty
			v-else-if="!rows.length"
			:icon="HardDrive"
			:title="t('No drives')"
			:description="t('Folders of devices mapped on computers, cloud drives on devices and copies to cloud storage show up here. Start one on a device’s Files tab.')"
		/>
		<template v-else>
			<!-- Table -->
			<div
				v-list-scroll
				class="hidden @[900px]:block"
			>
				<table class="w-full table-fixed border-collapse text-left">
					<caption class="sr-only">
						{{ t('Drives, by device') }}
					</caption>
					<thead>
						<tr class="bg-app-surface-2">
							<th
								v-for="col in columns"
								:key="col.label"
								scope="col"
								:class="['border-b border-app-border px-3 py-2.5 align-bottom text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4', col.width]"
							>
								<span :class="col.hidden ? 'sr-only' : ''">{{ col.label }}</span>
							</th>
						</tr>
					</thead>
					<tbody>
						<tr
							v-for="row in rows"
							:key="row.key"
							:class="needsAttention(row) ? 'bg-app-warn-row' : ''"
						>
							<td :class="[tdClass, 'pl-4']">
								<DriveKind :row="row" />
							</td>
							<td :class="tdClass">
								<span
									v-if="!row.device"
									class="font-mono font-medium text-app-text [overflow-wrap:anywhere]"
								>{{ row.deviceName }}</span>
								<NuxtLink
									v-else
									:to="`/dashboard/${encodeURIComponent(row.device)}`"
									class="rounded font-mono font-medium text-app-text [overflow-wrap:anywhere] hover:text-app-link hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
								>{{ row.deviceName }}</NuxtLink>
							</td>
							<td :class="tdClass">
								<DriveWhere :row="row" />
							</td>
							<td :class="[tdClass, 'text-app-text-2 [overflow-wrap:anywhere]']">
								{{ whoOf(row) }}
							</td>
							<td :class="tdClass">
								<DriveStatus :row="row" />
							</td>
							<td :class="[tdClass, 'whitespace-nowrap pr-4 text-right']">
								<AppButton
									v-if="row.kind === 'shared'"
									size="sm"
									variant="secondary"
									:disabled="!canDisconnect"
									:title="canDisconnect ? undefined : t('Only administrators can disconnect it.')"
									:aria-label="t('Disconnect {user} on {computer}', { user: row.session.username, computer: row.deviceName })"
									@click="$emit('disconnect', row.session.id)"
								>
									{{ t('Disconnect') }}
								</AppButton>
								<AppButton
									v-else
									size="sm"
									variant="secondary"
									:to="linkOf(row)"
									:aria-label="t('Open on {device}', { device: row.deviceName })"
								>
									{{ t('Open') }}
								</AppButton>
							</td>
						</tr>
					</tbody>
				</table>
			</div>

			<!-- Cards -->
			<ul
				v-list-scroll
				class="divide-y divide-app-border-subtle @[900px]:hidden"
			>
				<li
					v-for="row in rows"
					:key="row.key"
					:class="['flex flex-col gap-3 px-4 py-4', needsAttention(row) ? 'bg-app-warn-row' : '']"
				>
					<DriveKind :row="row" />
					<dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px] [&>dt]:text-app-text-3">
						<dt>{{ t('Device') }}</dt>
						<dd>
							<span
								v-if="!row.device"
								class="font-mono font-medium text-app-text [overflow-wrap:anywhere]"
							>{{ row.deviceName }}</span>
							<NuxtLink
								v-else
								:to="`/dashboard/${encodeURIComponent(row.device)}`"
								class="rounded font-mono font-medium text-app-text [overflow-wrap:anywhere] hover:text-app-link hover:underline"
							>{{ row.deviceName }}</NuxtLink>
						</dd>
						<dt>{{ t('Where') }}</dt>
						<dd class="min-w-0">
							<DriveWhere :row="row" />
						</dd>
						<dt>{{ t('Who') }}</dt>
						<dd class="min-w-0 text-app-text-2 [overflow-wrap:anywhere]">
							{{ whoOf(row) }}
						</dd>
						<dt>{{ t('Status') }}</dt>
						<dd class="min-w-0">
							<DriveStatus :row="row" />
						</dd>
					</dl>
					<div>
						<AppButton
							v-if="row.kind === 'shared'"
							size="sm"
							variant="secondary"
							:disabled="!canDisconnect"
							:aria-label="t('Disconnect {user} on {computer}', { user: row.session.username, computer: row.deviceName })"
							@click="$emit('disconnect', row.session.id)"
						>
							{{ t('Disconnect') }}
						</AppButton>
						<AppButton
							v-else
							size="sm"
							variant="secondary"
							:to="linkOf(row)"
							:aria-label="t('Open on {device}', { device: row.deviceName })"
						>
							{{ t('Open') }}
						</AppButton>
					</div>
				</li>
			</ul>
		</template>
	</section>
</template>

<script setup lang="ts">
import SectionToggle from '~/components/app/SectionToggle.vue';
import { HardDrive } from 'lucide-vue-next';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import DriveKind from '~/components/tunnels/DriveKind.vue';
import DriveStatus from '~/components/tunnels/DriveStatus.vue';
import DriveWhere from '~/components/tunnels/DriveWhere.vue';
import { t } from '~/utils/i18n';
import type { StorageListRow } from '~/utils/storage';
import { storageTab } from '~/utils/storage';
import type { TunnelFilter } from '~/utils/tunnelList';

defineProps<{
	rows: StorageListRow[];
	filters: { value: TunnelFilter; label: string }[];
	loading?: boolean;
	error?: string;
	/** Administrators disconnect open shared storage drives. */
	canDisconnect?: boolean;
}>();
defineEmits<{
	(e: 'update:filter', value: TunnelFilter): void;
	(e: 'disconnect', sessionId: string): void;
}>();

const columns = computed(() => [
	{ label: t('Drive'), width: 'w-[15%]' },
	{ label: t('Device'), width: 'w-[15%]' },
	{ label: t('Where'), width: 'w-[30%]' },
	{ label: t('Who'), width: 'w-[15%]' },
	{ label: t('Status'), width: '' },
	{ label: t('Actions'), width: 'w-[9.5rem]', hidden: true },
]);
const tdClass = 'border-b border-app-border-subtle px-3 py-3.5 align-top text-[13px]';

const linkOf = (row: StorageListRow) => (row.kind === 'mapped' ? `/dashboard/${encodeURIComponent(row.device)}?tab=drives` : storageTab(row.device));
const whoOf = (row: StorageListRow): string => {
	if (row.kind === 'shared') return row.session.username;
	if (row.kind === 'mapped') return row.drive.computer ? t('{user} on {computer}', { user: row.drive.user, computer: row.drive.computer }) : row.drive.user;
	if (row.kind === 'cloud_drive') return row.drive.all_users ? t('All users of the device') : t('The Procy client’s account');
	return t('The Procy client');
};
const needsAttention = (row: StorageListRow) => (row.kind === 'copy' || row.kind === 'cloud_drive') && (row.state.tone === 'danger' || row.state.held);
</script>
