<!-- The public home page for signed-out visitors (signed-in users go on to /dashboard, see middleware/auth.global.ts). -->
<template>
	<div>
		<div class="mx-auto w-full max-w-6xl px-4 sm:px-6">
			<PreviewNotice class="mb-4" />

			<!-- Hero: the night scene of the sign-in page, as the front door. -->
			<section
				class="relative overflow-hidden rounded-[28px] bg-[#10161F] text-white"
				aria-labelledby="home-title"
			>
				<div
					class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_78%_40%,rgba(37,99,235,0.42),transparent_62%)]"
					aria-hidden="true"
				/>
				<div class="relative grid items-center gap-8 px-5 pb-6 pt-10 sm:px-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-4 lg:py-12 lg:pl-14 lg:pr-6">
					<div class="max-w-xl">
						<h1
							id="home-title"
							class="text-balance text-[38px] font-bold leading-[1.04] tracking-[-0.025em] sm:text-[54px]"
						>
							{{ t('Every device, one secure tunnel away.') }}
						</h1>
						<p class="mt-5 max-w-[34rem] text-pretty text-[17px] leading-relaxed text-[#C2CAD6]">
							{{ t('Procy is remote access and management for your servers, routers and workstations. Run commands, connect through your sign-in and watch the whole fleet from your browser or terminal, even when the devices sit behind NAT.') }}
						</p>
						<div class="mt-8 flex flex-wrap items-center gap-3">
							<AppButton to="/signup">
								{{ t('Start free trial') }}
							</AppButton>
							<NuxtLink
								to="/auth"
								:class="darkButton"
							>
								{{ t('Sign in') }}
							</NuxtLink>
						</div>
						<p class="mt-5 text-sm text-[#8E99A8]">
							{{ t('No card needed. Open source under the AGPL, so you can also run it yourself.') }}
						</p>
					</div>
					<img
						src="/img/procy-night.svg"
						:alt="t('The Procy raccoon runs secure tunnels under a firewall to a router, a server and a workstation.')"
						width="760"
						height="640"
						class="mx-auto block h-auto w-full max-w-[560px] lg:max-w-none"
					>
				</div>
			</section>
		</div>

		<!-- What it is -->
		<section
			class="mx-auto w-full max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pb-24 sm:pt-20"
			aria-labelledby="home-overview"
		>
			<h2
				id="home-overview"
				class="sr-only"
			>
				{{ t('What Procy does') }}
			</h2>
			<ul class="grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
				<li
					v-for="(v, i) in values"
					:key="i"
					class="border-t-2 border-app-accent pt-5"
				>
					<component
						:is="v.icon"
						class="h-5 w-5 text-app-accent"
						aria-hidden="true"
					/>
					<h3 class="mt-3 text-[17px] font-semibold leading-snug text-app-text">
						{{ v.title }}
					</h3>
					<p class="mt-2 text-[15px] leading-relaxed text-app-text-3">
						{{ v.text }}
					</p>
				</li>
			</ul>
		</section>

		<HomeHowItWorks />
		<HomeFeatures />
		<HomeSecurity />

		<HomeSection
			id="pricing"
			:title="t('Start free, decide later')"
		>
			<template #lead>
				{{ t('Every new organization starts with a free trial and every feature. No payment method needed to start.') }}
			</template>
			<HomePlans
				:model="plans"
				:require-approval="requireApproval"
			/>
		</HomeSection>

		<HomeFaq :trial-days="plans.trialDays" />
		<HomeCta />
	</div>
</template>

<script setup lang="ts">
import { Cable, MonitorSmartphone, SquareTerminal, Users } from 'lucide-vue-next';
import HomeCta from '~/components/home/HomeCta.vue';
import HomeFaq from '~/components/home/HomeFaq.vue';
import HomeFeatures from '~/components/home/HomeFeatures.vue';
import HomeHowItWorks from '~/components/home/HomeHowItWorks.vue';
import HomePlans from '~/components/home/HomePlans.vue';
import HomeSection from '~/components/home/HomeSection.vue';
import HomeSecurity from '~/components/home/HomeSecurity.vue';
import PreviewNotice from '~/components/PreviewNotice.vue';
import { homeAddress, homeLanguage, OG_LOCALES } from '~/utils/homePath';
import { language, LANGUAGES, t } from '~/utils/i18n';
import { homePlans, type PublicPlan } from '~/utils/plans';

// One address per language (utils/homePath.ts).
definePageMeta({ layout: 'public', alias: ['/de', '/fr', '/es', '/pt-br', '/ja', '/it'] });
const route = useRoute();
const origin = import.meta.client ? window.location.origin : '';
const here = () => `${origin}${homeAddress(homeLanguage(route.path) ?? language())}`;
const title = () => t('Remote access and management for your devices');
const description = () => t('Procy: remote access and management for your servers, routers and workstations. Run commands, connect to devices through your sign-in and monitor them behind NAT, from your browser or terminal. Hosted or self-hosted, open source (AGPL).');
// scripts/public-pages.ts writes this into the static page of each language, for search engines and link previews.
useHead({
	title,
	meta: [
		{ name: 'description', content: description },
		{ property: 'og:type', content: 'website' },
		{ property: 'og:site_name', content: 'Procy' },
		{ property: 'og:title', content: title },
		{ property: 'og:description', content: description },
		{ property: 'og:url', content: here },
		{ property: 'og:image', content: `${origin}/icon-512.png` },
		{ property: 'og:locale', content: () => OG_LOCALES[language()] },
		{ name: 'twitter:card', content: 'summary' },
	],
	// The same page in each language; this address is the canonical one of its language.
	link: [
		{ rel: 'canonical', href: here },
		...LANGUAGES.map(l => ({ rel: 'alternate' as const, hreflang: l.code, href: `${origin}${homeAddress(l.code)}` })),
		{ rel: 'alternate', hreflang: 'x-default', href: `${origin}${homeAddress('en')}` },
	],
});

const { $api } = useNuxtApp();

// The catalog (404 without [billing] plans) and the signup settings (trial length, review); any failure is the
// static fallback: the trial card and a note.
const catalog = ref<PublicPlan[] | null>(null);
const signupTrialDays = ref(0);
const requireApproval = ref(false);
const plans = computed(() => homePlans(catalog.value, signupTrialDays.value));
onMounted(async () => {
	const [c, s] = await Promise.allSettled([$api.signup.plans(), $api.signup.config()]);
	if (c.status === 'fulfilled') catalog.value = c.value;
	if (s.status === 'fulfilled') {
		signupTrialDays.value = s.value?.trialDays ?? 0;
		requireApproval.value = s.value?.requireApproval ?? false;
	}
});

const values = computed(() => [
	{
		icon: Cable,
		title: t('No open ports, no VPN'),
		text: t('Devices connect out to Procy, and people reach them through their sign-in. Nothing to open on the device’s network, and no port on the internet.'),
	},
	{
		icon: MonitorSmartphone,
		title: t('The whole fleet in one view'),
		text: t('Each device reports its operating system, addresses, uptime, pending updates and load. Tag and group devices your way.'),
	},
	{
		icon: SquareTerminal,
		title: t('One device or a hundred'),
		text: t('Run a command or a saved script on many devices at once and read each result side by side, or put it on a schedule.'),
	},
	{
		icon: Users,
		title: t('Made for teams'),
		text: t('Invite your team, give each person only the permissions and devices they need, and sign in with Google or Microsoft.'),
	},
]);

const darkButton = 'inline-flex h-11 items-center justify-center rounded-[10px] border border-white/25 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93B8FF]';
</script>
