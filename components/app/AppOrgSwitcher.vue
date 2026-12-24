<template>
	<!--
		Organization switcher at the top of the sidebar, under the brand (the "workspace" switcher of most apps), for
		users of several organizations (hidden otherwise, and on servers without the API). The platform operators'
		organization is listed apart: it is the operator console, not a customer organization.
	-->
	<DropdownMenu v-if="visible">
		<DropdownMenuTrigger as-child>
			<button
				type="button"
				:disabled="switching"
				class="flex h-11 w-full items-center gap-2.5 rounded-lg border border-[#2A3442] bg-white/[0.03] px-2.5 text-left text-[13px] text-[#C9D1DC] hover:bg-app-nav-hover hover:text-white disabled:cursor-wait disabled:opacity-60"
				:aria-label="current ? t('Organization: {name}. Switch organization', { name: current.name }) : t('Organization: unknown. Switch organization')"
			>
				<span
					aria-hidden="true"
					:class="['inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md', onPlatform ? 'bg-amber-500/15 text-amber-400' : 'bg-[#2A3442] text-[#C9D1DC]']"
				>
					<ShieldCheck
						v-if="onPlatform"
						class="h-4 w-4"
					/>
					<Building2
						v-else
						class="h-4 w-4"
					/>
				</span>
				<span class="min-w-0 flex-1">
					<span class="block truncate font-semibold text-white">{{ current?.name ?? t('Choose…') }}</span>
					<span class="block truncate text-[11px] text-[#8C96A5]">{{ onPlatform ? t('Platform') : t('Organization') }}</span>
				</span>
				<LoaderCircle
					v-if="switching"
					class="h-4 w-4 shrink-0 animate-spin"
					aria-hidden="true"
				/>
				<ChevronsUpDown
					v-else
					class="h-4 w-4 shrink-0 text-[#8C96A5]"
					aria-hidden="true"
				/>
			</button>
		</DropdownMenuTrigger>
		<DropdownMenuContent
			side="bottom"
			align="start"
			:side-offset="4"
			class="z-50 max-h-[min(24rem,var(--reka-dropdown-menu-content-available-height))] w-[var(--reka-dropdown-menu-trigger-width)] min-w-56 overflow-y-auto rounded-xl border border-app-border bg-app-surface p-1.5 text-app-text shadow-lg"
		>
			<div class="px-2.5 pb-1 pt-1.5 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3">
				{{ t('Organizations') }}
			</div>
			<DropdownMenuItem
				v-for="org in groups.orgs"
				:key="org.id"
				role="menuitemradio"
				:aria-checked="org.id === current?.id"
				class="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm text-app-text focus:bg-app-hover focus:text-app-text data-[highlighted]:bg-app-hover"
				@select="pick(org.id)"
			>
				<Check
					:class="['h-4 w-4 shrink-0', org.id === current?.id ? 'text-app-accent' : 'invisible']"
					aria-hidden="true"
				/>
				<span class="min-w-0">
					<span class="block truncate">{{ org.name }}</span>
					<span
						v-if="org.name !== org.id"
						class="block truncate font-mono text-xs text-app-text-3"
					>{{ org.id }}</span>
				</span>
			</DropdownMenuItem>
			<template v-if="groups.platform">
				<DropdownMenuSeparator class="-mx-1.5 my-1.5 h-px bg-app-border" />
				<div class="px-2.5 pb-1 pt-0.5 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3">
					{{ t('Platform') }}
				</div>
				<DropdownMenuItem
					role="menuitemradio"
					:aria-checked="onPlatform"
					class="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm text-app-text focus:bg-app-hover focus:text-app-text data-[highlighted]:bg-app-hover"
					@select="pick(groups.platform.id)"
				>
					<Check
						v-if="onPlatform"
						class="h-4 w-4 shrink-0 text-app-accent"
						aria-hidden="true"
					/>
					<ShieldCheck
						v-else
						class="h-4 w-4 shrink-0 text-amber-400"
						aria-hidden="true"
					/>
					<span class="min-w-0">
						<span class="block truncate">{{ groups.platform.name }}</span>
						<span class="block truncate text-xs text-app-text-3">{{ t('Operator console') }}</span>
					</span>
				</DropdownMenuItem>
			</template>
		</DropdownMenuContent>
	</DropdownMenu>
</template>

<script setup lang="ts">
import { Building2, Check, ChevronsUpDown, LoaderCircle, ShieldCheck } from 'lucide-vue-next';
import { t } from '~/utils/i18n';
import { groupOrgs, OPERATORS_ORG } from '~/utils/membership';

const { orgs, visible, current, switching, switchTo } = useMembership();
const snackbar = useSnackbar();

const groups = computed(() => groupOrgs(orgs.value));
const onPlatform = computed(() => current.value?.id === OPERATORS_ORG);

const pick = async (id: string) => {
	try {
		await switchTo(id);
	}
	catch (e) {
		snackbar.add({ type: 'error', text: t('Couldn\'t switch the organization: {error}', { error: apiErrorMessage(e) }) });
	}
};
</script>
