<template>
	<!-- Closed billing periods (calendar months, UTC), newest first. Operators can approve a held period. -->
	<AppCard
		flush
		:title="title ?? t('Past periods')"
		:description="description"
	>
		<template
			v-if="$slots.actions"
			#actions
		>
			<slot name="actions" />
		</template>
		<OpEmpty
			v-if="loading || error || !periods.length"
			:icon="CalendarRange"
			:loading="loading"
			:title="error ? t('Couldn’t load the periods') : loading ? t('Loading periods…') : (emptyTitle ?? t('No closed periods yet'))"
			:description="error || (loading ? undefined : (emptyText ?? t('A month is closed two hours after it ends (UTC).')))"
		/>
		<template v-else>
			<div
				v-list-scroll
				class="hidden overflow-x-auto md:block"
			>
				<table class="w-full min-w-[820px] border-collapse">
					<thead>
						<tr class="bg-app-surface-2">
							<th
								v-for="col in columns"
								:key="col.label"
								scope="col"
								:class="['whitespace-nowrap border-b border-app-border px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3 first:pl-4 last:pr-4', col.right ? 'text-right' : 'text-left']"
							>
								{{ col.label }}
							</th>
						</tr>
					</thead>
					<tbody>
						<tr
							v-for="p in periods"
							:key="`${p.organization}-${p.start}`"
							:class="['hover:bg-app-hover [&:last-child>td]:border-b-0', p.state === 'held' ? 'bg-app-warn-row' : '']"
						>
							<td
								v-if="showOrg"
								class="border-b border-app-border-subtle py-3 pl-4 pr-3 text-[13px]"
							>
								<NuxtLink
									:to="orgLink(p.organization ?? '')"
									class="font-medium text-app-text hover:text-app-link hover:underline"
								>
									{{ orgNames?.[p.organization ?? ''] || p.organization }}
								</NuxtLink>
							</td>
							<td :class="['whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-[13px] font-medium text-app-text', showOrg ? '' : 'pl-4']">
								{{ monthLabel(periodMonth(p.start)) }}
								<span
									v-if="p.proration !== undefined && p.proration < 1 && p.proration > 0"
									class="block text-xs font-normal text-app-text-3"
								>{{ t('from {date}', { date: formatDay(p.billed_from) }) }}</span>
							</td>
							<td class="border-b border-app-border-subtle px-3 py-3 text-[13px] text-app-text-2">
								{{ p.plan }}
								<span class="block text-xs text-app-text-3">{{ p.status }}</span>
							</td>
							<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2">
								{{ formatCount(p.billable_devices) }}
								<span
									v-if="p.extra_devices"
									class="block text-xs text-app-text-3"
								>{{ t('{count} extra', { count: formatCount(p.extra_devices) }) }}</span>
							</td>
							<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2">
								{{ periodTransferLabel(p) }}
								<span
									v-if="p.overage_gib"
									class="block text-xs text-app-warn"
								>{{ t('{count} GiB over', { count: formatCount(p.overage_gib) }) }}</span>
							</td>
							<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] text-app-text-2">
								{{ formatCents(p.overage_cents) }}
							</td>
							<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-right text-[13px] font-semibold text-app-text">
								{{ formatCents(p.total_cents) }}
							</td>
							<td class="whitespace-nowrap border-b border-app-border-subtle px-3 py-3 text-[13px]">
								<BillingPill v-bind="periodStateInfo(p.state)" />
								<span
									v-if="p.approved_by"
									class="mt-1 block text-xs text-app-text-3"
								>{{ t('approved by {name}', { name: p.approved_by }) }}</span>
							</td>
							<td
								v-if="approvable"
								class="whitespace-nowrap border-b border-app-border-subtle py-3 pl-3 pr-4 text-right"
							>
								<AppButton
									v-if="p.state === 'held'"
									size="sm"
									:disabled="approving === key(p)"
									@click="emit('approve', p)"
								>
									{{ approving === key(p) ? t('Approving…') : t('Approve') }}
								</AppButton>
							</td>
						</tr>
					</tbody>
				</table>
			</div>
			<ul
				v-list-scroll
				class="divide-y divide-app-border-subtle md:hidden"
			>
				<li
					v-for="p in periods"
					:key="`${p.organization}-${p.start}`"
					:class="['flex flex-col gap-1.5 px-4 py-3', p.state === 'held' ? 'bg-app-warn-row' : '']"
				>
					<div class="flex items-center justify-between gap-3">
						<span class="min-w-0 truncate text-[15px] font-medium text-app-text">
							<template v-if="showOrg">{{ orgNames?.[p.organization ?? ''] || p.organization }} · </template>{{ monthLabel(periodMonth(p.start)) }}
						</span>
						<span class="shrink-0 text-sm font-semibold text-app-text">{{ formatCents(p.total_cents) }}</span>
					</div>
					<div class="flex flex-wrap items-center gap-2 text-xs text-app-text-3">
						<BillingPill v-bind="periodStateInfo(p.state)" />
						<span>{{ t('{plan} · {count} devices · {transfer}', { plan: p.plan ?? '', count: formatCount(p.billable_devices), transfer: periodTransferLabel(p) }) }}</span>
					</div>
					<AppButton
						v-if="approvable && p.state === 'held'"
						size="sm"
						class="self-start"
						:disabled="approving === key(p)"
						@click="emit('approve', p)"
					>
						{{ approving === key(p) ? t('Approving…') : t('Approve {amount}', { amount: formatCents(p.total_cents) }) }}
					</AppButton>
				</li>
			</ul>
		</template>
	</AppCard>
</template>

<script setup lang="ts">
import { CalendarRange } from 'lucide-vue-next';
import OpEmpty from '~/components/operate/OpEmpty.vue';
import BillingPill from '~/components/billing/BillingPill.vue';
import { formatCents, formatDay, periodMonth, periodStateInfo, periodTransferLabel, type BillingPeriod } from '~/utils/billing';
import { t } from '~/utils/i18n';
import { formatCount, monthLabel, orgLink } from '~/utils/usage';

const props = withDefaults(defineProps<{
	periods: BillingPeriod[];
	loading?: boolean;
	error?: string | null;
	title?: string;
	description?: string;
	emptyTitle?: string;
	emptyText?: string;
	/** Show the organization column (the operator's list of every organization). */
	showOrg?: boolean;
	orgNames?: Record<string, string>;
	/** Show Approve on held periods. */
	approvable?: boolean;
	/** The period being approved (`org/YYYY-MM`). */
	approving?: string | null;
}>(), {
	// The texts below by default: Past periods, No closed periods yet, A month is closed two hours after it ends (UTC).
	title: undefined,
	description: undefined,
	emptyTitle: undefined,
	emptyText: undefined,
	error: null,
	orgNames: undefined,
	approving: null,
});
const emit = defineEmits<{ (e: 'approve', p: BillingPeriod): void }>();

const key = (p: BillingPeriod) => `${p.organization}/${periodMonth(p.start)}`;

const columns = computed(() => [
	...(props.showOrg ? [{ label: t('Organization') }] : []),
	{ label: t('Month') },
	{ label: t('Plan') },
	{ label: t('Billable devices'), right: true },
	{ label: t('Transfer'), right: true },
	{ label: t('Overage'), right: true },
	{ label: t('Total'), right: true },
	{ label: t('State') },
	...(props.approvable ? [{ label: '', right: true }] : []),
]);
</script>
