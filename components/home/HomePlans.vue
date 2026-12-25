<!--
	The pricing of the home page: the free trial first, then the public plan catalog (GET /api/v1/plans, only with
	[billing] plans on the server, see utils/plans.ts). Without a catalog (billing off, as during the preview): the
	trial, the self-hosted option and a note that pricing is being finalized.
-->
<template>
	<div>
		<div :class="['grid gap-4', model.plans.length ? 'md:grid-cols-2 lg:grid-cols-3' : 'md:grid-cols-2']">
			<article
				class="relative flex flex-col overflow-hidden rounded-2xl bg-[#10161F] p-6 text-white ring-1 ring-white/10 sm:p-8"
				aria-labelledby="plan-trial"
			>
				<div
					class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_0%,rgba(37,99,235,0.38),transparent_60%)]"
					aria-hidden="true"
				/>
				<div class="relative flex flex-1 flex-col">
					<h3
						id="plan-trial"
						class="text-[15px] font-semibold text-[#93B8FF]"
					>
						{{ model.trial.title }}
					</h3>
					<p class="mt-3 text-[32px] font-bold leading-none tracking-tight">
						{{ model.trial.summary }}
					</p>
					<p class="mt-3 text-[15px] leading-relaxed text-[#C2CAD6]">
						{{ model.trial.detail }}
					</p>
					<ul class="mt-6 flex flex-col gap-2.5 text-[15px] text-[#E6EBF2]">
						<li
							v-for="f in trialFeatures"
							:key="f"
							class="flex gap-2.5"
						>
							<Check
								class="mt-1 h-4 w-4 shrink-0 text-[#93B8FF]"
								aria-hidden="true"
							/>{{ f }}
						</li>
					</ul>
					<div class="mt-8 pt-0 md:mt-auto md:pt-8">
						<AppButton
							to="/signup"
							class="w-full sm:w-auto"
						>
							{{ t('Start free trial') }}
						</AppButton>
					</div>
				</div>
			</article>

			<article
				v-for="p in model.plans"
				:key="p.id"
				class="flex flex-col rounded-2xl border border-app-border bg-app-surface p-6 sm:p-8"
				:aria-labelledby="`plan-${p.id}`"
			>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<h3
						:id="`plan-${p.id}`"
						class="text-[15px] font-semibold text-app-text"
					>
						{{ p.name }}
					</h3>
					<span
						v-if="p.trial"
						class="rounded-full bg-app-blue-bg px-2.5 py-0.5 text-xs font-medium text-app-blue"
					>{{ t('The trial runs on this plan') }}</span>
				</div>
				<p class="mt-3 flex items-baseline gap-1.5">
					<span class="text-[32px] font-bold leading-none tracking-tight text-app-text">{{ p.price }}</span>
					<span
						v-if="p.period"
						class="text-sm text-app-text-3"
					>{{ p.period }}</span>
				</p>
				<ul class="mt-6 flex flex-col gap-2.5 text-[15px] text-app-text-2">
					<li
						v-for="f in p.features"
						:key="f"
						class="flex gap-2.5"
					>
						<Check
							class="mt-1 h-4 w-4 shrink-0 text-app-ok"
							aria-hidden="true"
						/>{{ f }}
					</li>
				</ul>
			</article>

			<article
				v-if="!model.plans.length"
				class="flex flex-col rounded-2xl border border-app-border bg-app-surface p-6 sm:p-8"
				aria-labelledby="plan-self-hosted"
			>
				<h3
					id="plan-self-hosted"
					class="text-[15px] font-semibold text-app-text"
				>
					{{ t('Self-hosted') }}
				</h3>
				<p class="mt-3 text-[32px] font-bold leading-none tracking-tight text-app-text">
					{{ t('Free') }}
				</p>
				<p class="mt-3 text-[15px] leading-relaxed text-app-text-3">
					{{ t('Run the same server on your own machine under the AGPL-3.0. You operate it, and your data stays with you.') }}
				</p>
				<ul class="mt-6 flex flex-col gap-2.5 text-[15px] text-app-text-2">
					<li
						v-for="f in selfHostedFeatures"
						:key="f"
						class="flex gap-2.5"
					>
						<Check
							class="mt-1 h-4 w-4 shrink-0 text-app-ok"
							aria-hidden="true"
						/>{{ f }}
					</li>
				</ul>
				<div class="mt-8 md:mt-auto md:pt-8">
					<a
						:href="docsPath('/docs/self-hosting/quick-start/')"
						class="inline-flex h-11 w-full items-center justify-center rounded-[10px] border border-app-border-strong bg-app-surface px-4 text-sm font-medium text-app-text transition-colors hover:bg-app-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent sm:w-auto"
					>{{ t('Self-hosting quick start') }}</a>
				</div>
			</article>
		</div>

		<p class="mt-6 max-w-2xl text-[15px] leading-relaxed text-app-text-3">
			<AppRich :text="note">
				<template #mail>
					<a
						:href="`mailto:${LEGAL.supportContact}`"
						class="rounded font-medium text-app-link underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-accent"
						@click="$trackKeyEvent({ event: 'procy_generate_lead', lead_type: 'sales' })"
					>{{ LEGAL.supportContact }}</a>
				</template>
			</AppRich>
		</p>
	</div>
</template>

<script setup lang="ts">
import { Check } from 'lucide-vue-next';
import { docsPath } from '~/utils/docs';
import AppRich from '~/components/app/AppRich.vue';
import { language, t } from '~/utils/i18n';
import { LEGAL } from '~/utils/legal';
import type { HomePlans } from '~/utils/plans';

const props = withDefaults(defineProps<{ model: HomePlans; requireApproval?: boolean }>(), { requireApproval: false });

const trialFeatures = computed(() => [
	t('Every feature: devices, commands, tunnels, schedules, vault'),
	t('Invite your team from day one'),
	...(props.requireApproval ? [t('A person reviews each new organization before it opens')] : []),
]);

const selfHostedFeatures = computed(() => [
	t('The same features as procy.sh'),
	t('SQLite for one server, Postgres for a cluster'),
	t('Source on GitHub'),
]);

/** The note under the plans: two sentences (Japanese puts no space between them). */
const note = computed(() => [
	props.model.fallback
		? t('Paid plans are being finalized during the preview. Until then, every new organization starts with the free trial.')
		: t('Prices in US dollars, billed monthly through Stripe. Running Procy on your own server is free under the AGPL.'),
	t('Questions about a larger fleet? Write to {mail}.'),
].join(language() === 'ja' ? '' : ' '));
</script>
